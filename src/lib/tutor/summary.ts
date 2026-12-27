import "server-only";
import { HttpError } from "@/lib/http";
import { askOnce } from "@/lib/llm/ask";
import { getConversation, listConversations, listMessages } from "@/lib/repo/conversations";
import { listDocuments, toUiDocument } from "@/lib/repo/documents";
import { getGuide } from "@/lib/repo/guide";
import { listSummaries, saveSummary } from "@/lib/repo/summaries";
import { listUsers } from "@/lib/repo/users";
import type { ChatSummary, ChildReport } from "@/lib/summary-types";
import { helpUsed, parseSummary, summaryMessages, summaryPrompt } from "./summary-note";

/** Leaves room for the reasoning, which counts too. */
const NOVA_MAX_TOKENS = 8000;

const toUi = ({ topic, points, next, help }: ChatSummary): ChatSummary => ({ topic, points, next, help });

/**
 * Everything the parent page shows at first. The chats themselves are opened one
 * at a time. Titles are left out on purpose: a title is the child's first message,
 * and a worry shouldn't be on the screen before the parent chooses to read it.
 */
export async function familyReport(): Promise<ChildReport[]> {
  return Promise.all(
    (await listUsers()).map(async (user) => {
      const [chats, summaries, docs, guide] = await Promise.all([
        listConversations(user.id, { hidden: true }),
        listSummaries(user.id),
        listDocuments(user.id),
        getGuide(user.id),
      ]);
      const byChat = new Map(summaries.map((s) => [s.chatId, s]));
      return {
        id: user.id,
        name: user.displayName,
        age: user.age,
        guide,
        files: docs.filter((d) => !d.chatOnly).map(toUiDocument),
        chats: chats.map((c) => {
          const s = byChat.get(c.id);
          return { id: c.id, updatedAt: c.updatedAt, summary: s ? toUi(s) : null, stale: s?.upTo !== c.nextSeq, deleted: Boolean(c.hiddenAt) };
        }),
      };
    }),
  );
}

const running = new Map<string, Promise<ChatSummary>>();

/** Writes the summary of one chat and saves it. */
export function summarizeChat(userId: string, chatId: string): Promise<ChatSummary> {
  const key = `${userId}/${chatId}`;
  const current = running.get(key);
  if (current) return current;
  const job = summarize(userId, chatId).finally(() => running.delete(key));
  running.set(key, job);
  return job;
}

async function summarize(userId: string, chatId: string): Promise<ChatSummary> {
  // Looked up under this child, so a chat ID alone opens nothing.
  const conv = await getConversation(userId, chatId, { hidden: true });
  if (!conv) throw new HttpError(404, "That chat isn't there any more.");
  const messages = summaryMessages(await listMessages(conv.id));
  const help = helpUsed(messages);

  let written: Omit<ChatSummary, "help"> | null = { topic: "", points: [], next: "" };
  if (messages.some((m) => m.role === "user")) {
    const prompt = summaryPrompt({ age: conv.currentPersona.age, messages });
    const reply = await askOnce(prompt, { novaMaxTokens: NOVA_MAX_TOKENS, reasoning: "low" });
    if (reply === null) throw new HttpError(503, "Summaries need the real tutor. This is the demo version.");
    written = parseSummary(reply, messages);
  }
  if (!written) throw new HttpError(502, "The summary didn't come out right. Please try again.");

  const summary: ChatSummary = { ...written, help };
  // It may have been deleted for good in the meantime.
  if (await getConversation(userId, chatId, { hidden: true })) await saveSummary(userId, { ...summary, chatId, upTo: conv.nextSeq });
  return summary;
}
