import "server-only";
import { modelRoutes } from "@/lib/config";
import { claude } from "@/lib/llm/client";
import { askNova } from "@/lib/llm/nova";
import { listConversations, listMessages } from "@/lib/repo/conversations";
import { getMemory, saveMemory, type StudentMemory } from "@/lib/repo/memory";
import type { User } from "@/lib/repo/users";
import { cleanNote, learnableLines, notePrompt, parseNote } from "./memory-note";
import { isNovaModel } from "./models";

const MAX_CHATS = 6;

async function writeNote(prompt: string): Promise<string | null> {
  const model = modelRoutes().chat;
  const client = claude(model);
  if (!client) return null; // mock mode
  if (isNovaModel(model)) return askNova(model, prompt, 1500);
  const res = await client.messages.create({
    model,
    max_tokens: 4000,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: prompt }],
  });
  if (res.stop_reason === "refusal") return null;
  return res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
}

const running = new Map<string, Promise<StudentMemory>>();

/**
 * Brings the student's note up to date with chats since it was last written, and
 * returns it. The browser asks for this when the student opens the app or a new
 * chat, and Settings when it opens. It costs one small model call, or nothing if
 * there is nothing new. If it fails, the old note is returned.
 */
export function refreshMemory(user: User): Promise<StudentMemory> {
  const current = running.get(user.id);
  if (current) return current;
  const job = refresh(user).finally(() => running.delete(user.id));
  running.set(user.id, job);
  return job;
}

/** The note for a new chat. Waits only briefly for an update, so the first reply is never held up. */
export async function memoryForNewChat(user: User, waitMs = 1500): Promise<StudentMemory> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), waitMs)));
  const memory = await Promise.race([refreshMemory(user), late]);
  clearTimeout(timer);
  return memory ?? getMemory(user.id);
}

async function refresh(user: User): Promise<StudentMemory> {
  const memory = await getMemory(user.id);
  if (!memory.enabled) return memory;
  try {
    const recent = (await listConversations(user.id)).filter((c) => c.updatedAt > memory.seenAt).slice(0, MAX_CHATS);
    const chats: string[] = [];
    let seenAt = memory.seenAt;
    for (const c of recent.reverse()) {
      const messages = await listMessages(c.id);
      for (const m of messages) if (m.createdAt > seenAt) seenAt = m.createdAt;
      const lines = learnableLines(messages, memory.seenAt);
      if (lines.length) chats.push(lines.join("\n"));
    }
    if (seenAt === memory.seenAt) return memory;
    const written = chats.length ? await writeNote(notePrompt({ age: user.age, current: memory.text, chats })) : memory.text;
    const text = written === null ? null : chats.length ? parseNote(written) : written;
    if (text === null) return memory;
    // Someone may have edited, cleared or switched off the note in the meantime: theirs wins.
    const latest = await getMemory(user.id);
    if (latest.resetAt !== memory.resetAt) return latest;
    const next = { ...memory, text: text || memory.text, seenAt };
    await saveMemory(user.id, next);
    return next;
  } catch (err) {
    console.error("learning note update failed", err);
    return memory;
  }
}

/** A change made by hand in Settings. */
export async function editMemory(userId: string, patch: { text?: string; enabled?: boolean }): Promise<StudentMemory> {
  const memory = await getMemory(userId);
  const now = new Date().toISOString();
  const next: StudentMemory = {
    text: patch.text === undefined ? memory.text : cleanNote(patch.text),
    enabled: patch.enabled ?? memory.enabled,
    // Don't relearn removed facts from old chats, or learn from chats held while it was off.
    seenAt: now,
    resetAt: now,
  };
  await saveMemory(userId, next);
  return next;
}
