import "server-only";
import { nanoid } from "nanoid";
import type Anthropic from "@anthropic-ai/sdk";
import { kv, type Item } from "@/lib/storage/kv";
import type { Gender, TutorStyle } from "@/lib/persona";

/** The tutor settings a conversation's system prompt was built from. */
export interface PersonaSnapshot {
  displayName: string;
  age: number;
  gender?: Gender;
  style: TutorStyle;
  /** The parent's note on how to teach this child (repo/guide.ts). */
  guide?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** Frozen at creation so the system prompt never changes mid-conversation. */
  persona: PersonaSnapshot;
  /** The settings most recently announced to the model (may differ from `persona`). */
  currentPersona: PersonaSnapshot;
  /** The learning note as it was when the chat started, frozen for the same reason. */
  memory?: string;
  nextSeq: number;
  /** Set on chats a child deleted while the app still let them. Only the parent page shows these. */
  hiddenAt?: string;
}

export interface Attachment {
  docId: string;
  name: string;
  kind: string;
}

export interface Source {
  n: number;
  docId: string;
  name: string;
  page?: number;
}

/**
 * One turn of the conversation as stored. `api` is exactly what was sent to
 * (user/system) or received from (assistant) the model, so the history can be
 * replayed byte-for-byte: that keeps the prompt cache warm and keeps the
 * model's earlier thinking valid. `text` is what the UI shows.
 */
export type StoredMessage =
  | {
      id: string;
      seq: number;
      role: "user";
      text: string;
      attachments: Attachment[];
      api: { text: string; imageDocIds: string[] };
      createdAt: string;
    }
  | {
      id: string;
      seq: number;
      role: "assistant";
      text: string;
      sources: Source[];
      model: string;
      api: Anthropic.ContentBlockParam[];
      createdAt: string;
    }
  | {
      id: string;
      seq: number;
      role: "system";
      text: string;
      api: { text: string };
      createdAt: string;
    };

type ConvItem = Item & Conversation;
type MsgItem = Item & StoredMessage;

const convKey = (userId: string, convId: string) => ({ pk: `USER#${userId}`, sk: `CONV#${convId}` });
const msgPk = (convId: string) => `CONV#${convId}`;
const seqKey = (seq: number) => `MSG#${String(seq).padStart(6, "0")}`;

function strip<T>(item: Item): T {
  const { pk: _pk, sk: _sk, ...rest } = item;
  return rest as unknown as T;
}

/** Newest first. Chats the child deleted are left out unless asked for, which only the parent page does. */
export async function listConversations(userId: string, opts: { hidden?: boolean } = {}): Promise<Conversation[]> {
  const db = await kv();
  const items = await db.query<ConvItem>(`USER#${userId}`, { prefix: "CONV#" });
  return items
    .map((i) => strip<Conversation>(i))
    .filter((c) => opts.hidden || !c.hiddenAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getConversation(
  userId: string,
  convId: string,
  opts: { hidden?: boolean } = {},
): Promise<Conversation | null> {
  const db = await kv();
  const k = convKey(userId, convId);
  const item = await db.get<ConvItem>(k.pk, k.sk);
  return item && (opts.hidden || !item.hiddenAt) ? strip<Conversation>(item) : null;
}

/** A new, not-yet-saved conversation. It is stored with its first finished turn. */
export function newConversation(persona: PersonaSnapshot): Conversation {
  const now = new Date().toISOString();
  const conv: Conversation = {
    id: nanoid(12),
    title: "New chat",
    createdAt: now,
    updatedAt: now,
    persona,
    currentPersona: persona,
    nextSeq: 1,
  };
  return conv;
}

export async function saveConversation(userId: string, conv: Conversation): Promise<void> {
  const db = await kv();
  await db.put({ ...convKey(userId, conv.id), ...conv });
}

export async function deleteConversation(userId: string, convId: string): Promise<void> {
  const db = await kv();
  const msgs = await db.query<MsgItem>(msgPk(convId));
  await db.deleteMany(msgs.map((m) => ({ pk: m.pk, sk: m.sk })));
  const k = convKey(userId, convId);
  await db.delete(k.pk, k.sk);
  await db.delete(k.pk, `SUMMARY#${convId}`);
}

export async function listMessages(convId: string): Promise<StoredMessage[]> {
  const db = await kv();
  const items = await db.query<MsgItem>(msgPk(convId), { prefix: "MSG#" });
  return items.map((i) => strip<StoredMessage>(i));
}

/** Appends messages, assigning sequence numbers from the conversation counter. */
export async function appendMessages(
  userId: string,
  conv: Conversation,
  messages: Array<DistributiveOmit<StoredMessage, "seq" | "id" | "createdAt">>,
): Promise<StoredMessage[]> {
  const db = await kv();
  const saved: StoredMessage[] = [];
  for (const m of messages) {
    const seq = conv.nextSeq++;
    const full = { ...m, id: nanoid(10), seq, createdAt: new Date().toISOString() } as StoredMessage;
    await db.put({ pk: msgPk(conv.id), sk: seqKey(seq), ...full });
    saved.push(full);
  }
  conv.updatedAt = new Date().toISOString();
  await saveConversation(userId, conv);
  return saved;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
