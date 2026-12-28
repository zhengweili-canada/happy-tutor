import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { config, modelRoutes } from "@/lib/config";
import { claude } from "@/lib/llm/client";
import { checkInput } from "@/lib/llm/guardrail";
import { HttpError } from "@/lib/http";
import type { User } from "@/lib/repo/users";
import {
  appendMessages,
  newConversation,
  getConversation,
  listMessages,
  saveConversation,
  type Attachment,
  type Conversation,
  type PersonaSnapshot,
  type Source,
  type StoredMessage,
} from "@/lib/repo/conversations";
import { bindToChat, getDocument, listDocuments, usableIn, type DocumentMeta } from "@/lib/repo/documents";
import { getGuide } from "@/lib/repo/guide";
import { blobs } from "@/lib/storage/blob";
import { retrieve } from "@/lib/rag/retrieve";
import type { ChatEvent, UiConversation, UiMessage } from "@/lib/chat-types";
import { buildPersonaUpdate, buildSystemPrompt, buildUserTurn, citedNumbers, type Excerpt } from "./prompt";
import { mockReply, mockTokens } from "./mock";
import { adaptMessagesForModel, isNovaModel, usesInvokeModel } from "./models";
import { streamNova } from "@/lib/llm/nova";
import { chatModelFor } from "./routing";
import { CARE_REPLY, soundsLikeTrouble } from "./care";
import { hintReminder, hintStage } from "./hints";
import { memoryForNewChat } from "./memory";
import { getMemory } from "@/lib/repo/memory";

const MAX_TOKENS = 32000;
/** Covers Nova's short reasoning plus a tutoring-length answer. */
const NOVA_MAX_TOKENS = 4096;
// Longer reasoning counts towards the limit too, and a reply that runs out while reasoning is blank.
const NOVA_MAX_TOKENS_WORKED = 12000;
const MAX_HISTORY_MESSAGES = 200;

export const REFUSAL_REPLY =
  "Hmm, that's something I can't help with. Let's try a different question - what are you learning about today? 😊";

export function toUiMessage(m: StoredMessage): UiMessage | null {
  if (m.role === "system") return null;
  return {
    id: m.id,
    role: m.role,
    text: m.text,
    attachments: m.role === "user" ? m.attachments : undefined,
    sources: m.role === "assistant" ? m.sources : undefined,
    createdAt: m.createdAt,
  };
}

export function toUiConversation(c: Conversation): UiConversation {
  return { id: c.id, title: c.title, updatedAt: c.updatedAt };
}

const samePersona = (a: PersonaSnapshot, b: PersonaSnapshot) =>
  a.age === b.age &&
  a.gender === b.gender &&
  a.style === b.style &&
  a.displayName === b.displayName &&
  (a.guide ?? "") === (b.guide ?? "");

function titleFrom(text: string, attachments: Attachment[]): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t) return t.length > 48 ? `${t.slice(0, 45).trimEnd()}...` : t;
  return attachments[0] ? `About ${attachments[0].name}` : "New chat";
}

/** Rebuilds the exact API messages from stored history (images re-read from storage). */
async function toApiMessages(userId: string, history: StoredMessage[]): Promise<Anthropic.MessageParam[]> {
  const out: Anthropic.MessageParam[] = [];
  for (const m of history) {
    if (m.role === "assistant") {
      out.push({ role: "assistant", content: m.api });
    } else if (m.role === "system") {
      out.push({ role: "system", content: m.api.text });
    } else {
      const content: Anthropic.ContentBlockParam[] = [];
      for (const docId of m.api.imageDocIds) {
        const doc = await getDocument(userId, docId);
        if (doc?.kind === "image") {
          const bytes = await blobs().get(doc.blobKey);
          content.push({
            type: "image",
            source: {
              type: "base64",
              media_type: doc.mime as "image/png" | "image/jpeg" | "image/gif" | "image/webp",
              data: bytes.toString("base64"),
            },
          });
        } else {
          content.push({ type: "text", text: "[This picture was removed from the library.]" });
        }
      }
      content.push({ type: "text", text: m.api.text });
      out.push({ role: "user", content });
    }
  }
  return out;
}

function stripThinking(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  return messages.map((m) =>
    m.role === "assistant" && Array.isArray(m.content)
      ? { ...m, content: m.content.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking") }
      : m,
  );
}

interface ModelResult {
  text: string;
  content: Anthropic.ContentBlockParam[];
  model: string;
  refused: boolean;
}

/**
 * Streams one reply from Claude. Yields text deltas; returns the final message.
 * Thinking is adaptive (always on for Claude Opus 5.5) and is not shown to the
 * student, but it is stored and replayed so the tutor keeps its reasoning.
 */
async function* streamClaude(
  model: string,
  system: string,
  messages: Anthropic.MessageParam[],
): AsyncGenerator<ChatEvent, ModelResult> {
  if (isNovaModel(model)) return yield* streamNovaReply(model, system, messages);
  const client = claude(model)!;
  const invoke = usesInvokeModel(model);
  const stream = client.messages.stream({
    model,
    max_tokens: MAX_TOKENS,
    // On InvokeModel, mark the system prompt for caching explicitly; elsewhere
    // automatic caching covers the system prompt and history between turns.
    system: invoke ? [{ type: "text", text: system, cache_control: { type: "ephemeral" } }] : system,
    messages: adaptMessagesForModel(messages, model),
    thinking: { type: "adaptive" },
    output_config: { effort: config().TUTOR_EFFORT },
    ...(invoke ? {} : { cache_control: { type: "ephemeral" as const } }),
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield { type: "delta", text: event.delta.text };
    }
  }
  const final = await stream.finalMessage();
  const text = final.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  return {
    text,
    content: final.content as Anthropic.ContentBlockParam[],
    model: final.model,
    refused: final.stop_reason === "refusal",
  };
}

/**
 * Streams one reply from an Amazon Nova model (Bedrock Converse API).
 * Settings changes go in as tagged notes and Claude's thinking blocks from
 * earlier turns are dropped, so a conversation can move between Claude and Nova.
 */
async function* streamNovaReply(
  model: string,
  system: string,
  messages: Anthropic.MessageParam[],
): AsyncGenerator<ChatEvent, ModelResult> {
  // A worked example or solution has to be right all the way through, so think longer about those.
  const stage = hintStage(messages);
  const worked = stage === "example" || stage === "solve";
  const stream = streamNova({
    model,
    system,
    // Consecutive user turns are merged, so this lands right after the student's message.
    messages: [...adaptMessagesForModel(messages, model), { role: "user", content: hintReminder(messages) }],
    maxTokens: worked ? NOVA_MAX_TOKENS_WORKED : NOVA_MAX_TOKENS,
    // Without reasoning Nova misjudges students' answers and sometimes gives hints with wrong maths.
    reasoning: worked ? "medium" : "low",
  });
  let next = await stream.next();
  while (!next.done) {
    yield { type: "delta", text: next.value };
    next = await stream.next();
  }
  const { text, refused } = next.value;
  return { text, content: [{ type: "text", text }], model, refused };
}

/**
 * Tries the primary model, then (only if it declined) the fallback model once.
 * Also recovers from a history whose old thinking the API no longer accepts
 * (for example after a picture it referred to was deleted) by dropping the
 * thinking blocks once and retrying.
 */
async function* generate(
  system: string,
  pending: Anthropic.MessageParam[],
  primary: string,
): AsyncGenerator<ChatEvent, ModelResult> {
  const { fallback } = modelRoutes();
  const models = fallback && fallback !== primary ? [primary, fallback] : [primary];
  let messages = pending;
  let result: ModelResult | null = null;
  for (const [i, model] of models.entries()) {
    if (i > 0) yield { type: "reset" };
    try {
      result = yield* streamClaude(model, system, messages);
    } catch (err) {
      if (!(err instanceof Anthropic.BadRequestError && /thinking/i.test(err.message))) throw err;
      messages = stripThinking(messages);
      yield { type: "reset" };
      result = yield* streamClaude(model, system, messages);
    }
    if (!result.refused) return result;
  }
  return result!;
}

/**
 * Runs one student turn end to end and streams events for the UI:
 * guardrail -> retrieval from the files this chat may use -> Claude -> save.
 */
export async function* runTurn(input: {
  user: User;
  conversationId?: string;
  message: string;
  attachmentIds: string[];
}): AsyncGenerator<ChatEvent> {
  const { user } = input;
  const persona: PersonaSnapshot = {
    displayName: user.displayName,
    age: user.age,
    gender: user.gender,
    style: user.style,
    guide: (await getGuide(user.id)) || undefined,
  };

  // --- Attachments must be finished files from the student's library or their own for this chat.
  const docs: DocumentMeta[] = [];
  for (const id of input.attachmentIds) {
    const doc = await getDocument(user.id, id);
    if (!doc || doc.answers) throw new HttpError(400, "One of the attached files was not found.");
    if (doc.chatId && doc.chatId !== input.conversationId) {
      throw new HttpError(400, `"${doc.name}" belongs to another chat. Add it here again with the 📎 button.`);
    }
    if (doc.status !== "ready") throw new HttpError(400, `"${doc.name}" isn't ready yet.`);
    docs.push(doc);
  }
  const attachments: Attachment[] = docs.map((d) => ({ docId: d.id, name: d.name, kind: d.kind }));
  if (!input.message.trim() && attachments.length === 0) throw new HttpError(400, "Type a message first.");

  // --- Conversation
  let conv: Conversation | null = input.conversationId
    ? await getConversation(user.id, input.conversationId)
    : null;
  if (input.conversationId && !conv) throw new HttpError(404, "Chat not found.");
  const isNew = !conv;
  conv ??= newConversation(persona);
  if (isNew || conv.title === "New chat") conv.title = titleFrom(input.message, attachments);

  const provisionalUser: UiMessage = {
    id: "pending",
    role: "user",
    text: input.message,
    attachments,
    createdAt: new Date().toISOString(),
  };
  yield { type: "start", conversation: toUiConversation(conv), userMessage: provisionalUser };

  // --- Safety filter (Amazon Bedrock Guardrails, optional)
  if (input.message.trim()) {
    const verdict = await checkInput(input.message);
    if (verdict.blocked) {
      const reply = soundsLikeTrouble(input.message) ? CARE_REPLY : verdict.reply;
      for (const t of mockTokens(reply)) yield { type: "delta", text: t };
      await bindToChat(user.id, docs, conv.id);
      const saved = await appendMessages(user.id, conv, [
        {
          role: "user",
          text: input.message,
          attachments,
          api: { text: "[This message was blocked by the safety filter.]", imageDocIds: [] },
        },
        { role: "assistant", text: reply, sources: [], model: "guardrail", api: [{ type: "text", text: reply }] },
      ]);
      yield { type: "done", message: toUiMessage(saved[1])!, conversation: toUiConversation(conv) };
      return;
    }
  }

  // --- What Happy remembers from earlier chats
  const remembered = isNew ? await memoryForNewChat(user) : await getMemory(user.id);
  if (isNew && remembered.enabled && remembered.text) conv.memory = remembered.text;
  // Chats started before the note was edited, cleared or switched off stop using their copy.
  const note = remembered.enabled && conv.createdAt > remembered.resetAt ? conv.memory : undefined;

  // --- Retrieval from the student's library, answer keys and the files sent in this chat
  const history = (await listMessages(conv.id)).slice(-MAX_HISTORY_MESSAGES);
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  // Short follow-ups ("and the next one?") need the previous question for context.
  const query =
    input.message.trim().length < 40 && lastUser
      ? `${lastUser.text}\n${input.message}`
      : input.message || attachments.map((a) => a.name).join(", ");
  const usable = usableIn(await listDocuments(user.id), conv.id);
  const focusDocIds = attachments.map((a) => a.docId);
  // Answer keys go in without a number, so they are never cited or linked for the student.
  const keys = new Set(usable.filter((d) => d.answers).map((d) => d.id));
  const found = await retrieve(user.id, query, {
    docIds: [...usable.map((d) => d.id), ...focusDocIds],
    focusDocIds,
    keyDocIds: [...keys],
  });
  const hits = found.filter((h) => !keys.has(h.docId));
  const answerKey = found.filter((h) => keys.has(h.docId)).map((h) => ({ page: h.page, text: h.text }));
  const excerpts: Excerpt[] = hits.map((h, i) => ({ n: i + 1, docName: h.docName, page: h.page, text: h.text }));
  const sources: Source[] = hits.map((h, i) => ({ n: i + 1, docId: h.docId, name: h.docName, page: h.page }));

  const userApi = {
    text: buildUserTurn({ message: input.message, excerpts, answerKey, attachedNames: attachments.map((a) => a.name) }),
    imageDocIds: docs.filter((d) => d.kind === "image").map((d) => d.id),
  };
  const newMessages: Array<Parameters<typeof appendMessages>[2][number]> = [
    { role: "user", text: input.message, attachments, api: userApi },
  ];
  // Settings changed since the chat started: append, never rewrite, the instructions.
  if (!samePersona(conv.currentPersona, persona)) {
    const text = buildPersonaUpdate(persona);
    newMessages.push({ role: "system", text: "Tutor settings updated", api: { text } });
  }

  // --- Generate
  let reply: ModelResult;
  // Cheaper model for younger students, stronger one for older (tutor/routing.ts).
  const model = chatModelFor(persona.age, modelRoutes());
  if (!claude(model)) {
    const text = mockReply(persona, input.message, excerpts, model);
    for (const t of mockTokens(text)) {
      await new Promise((r) => setTimeout(r, 12));
      yield { type: "delta", text: t };
    }
    reply = { text, content: [{ type: "text", text }], model: "mock", refused: false };
  } else {
    const system = buildSystemPrompt(conv.persona, note);
    const pending = await toApiMessages(user.id, [
      ...history,
      ...(newMessages.map((m, i) => ({ ...m, id: `new${i}`, seq: 0, createdAt: "" })) as StoredMessage[]),
    ]);
    reply = yield* generate(system, pending, model);
  }

  if (reply.refused) {
    reply = { text: REFUSAL_REPLY, content: [{ type: "text", text: REFUSAL_REPLY }], model: reply.model, refused: true };
    yield { type: "reset" };
    yield { type: "delta", text: REFUSAL_REPLY };
  }

  // --- Save the turn (only now, so a failed request leaves no half-turn behind)
  const cited = citedNumbers(reply.text);
  conv.currentPersona = persona;
  await bindToChat(user.id, docs, conv.id);
  const saved = await appendMessages(user.id, conv, [
    ...newMessages,
    {
      role: "assistant",
      text: reply.text,
      sources: sources.filter((s) => cited.has(s.n)),
      model: reply.model,
      api: reply.content,
    },
  ]);
  await saveConversation(user.id, conv);
  yield {
    type: "done",
    message: toUiMessage(saved[saved.length - 1])!,
    conversation: toUiConversation(conv),
  };
}
