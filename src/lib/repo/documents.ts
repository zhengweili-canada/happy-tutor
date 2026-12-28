import "server-only";
import { kv, type Item } from "@/lib/storage/kv";
import type { UiDocument } from "@/lib/chat-types";

export type DocKind = "pdf" | "docx" | "text" | "image";

export interface DocumentMeta {
  id: string;
  name: string;
  mime: string;
  kind: DocKind;
  size: number;
  blobKey: string;
  status: "processing" | "ready" | "error";
  error?: string;
  pages?: number;
  /** Scanned pages that couldn't be read. Happy doesn't know what is on them. */
  unread?: number[];
  chunkCount: number;
  createdAt: string;
  /** Added by the child: used only in the chat it was sent in, never in others. Files without this are the child's library, which the parent fills. */
  chatOnly?: boolean;
  /** The chat a `chatOnly` file was sent in. Missing until its message is saved. */
  chatId?: string;
  /** An answer key from the parent: Happy checks work against it, and the child can't see it. */
  answers?: boolean;
}

export interface Chunk {
  docId: string;
  docName: string;
  index: number;
  text: string;
  page?: number;
  /** Float32 vector, base64-encoded. */
  embedding: string;
}

type DocItem = Item & DocumentMeta;
type ChunkItem = Item & Chunk;

const docKey = (userId: string, docId: string) => ({ pk: `USER#${userId}`, sk: `DOC#${docId}` });
const chunkPk = (userId: string) => `CHUNKS#${userId}`;
const chunkSk = (docId: string, index: number) => `${docId}#${String(index).padStart(5, "0")}`;

function strip<T>(item: Item): T {
  const { pk: _pk, sk: _sk, ...rest } = item;
  return rest as unknown as T;
}

export async function listDocuments(userId: string): Promise<DocumentMeta[]> {
  const db = await kv();
  const items = await db.query<DocItem>(`USER#${userId}`, { prefix: "DOC#" });
  return items
    .map((i) => strip<DocumentMeta>(i))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What the child sees as their library. */
export async function listLibrary(userId: string): Promise<DocumentMeta[]> {
  return (await listDocuments(userId)).filter((d) => !d.chatOnly && !d.answers);
}

/** The files a chat may draw on: the child's library and answer keys, and the files sent in that chat. */
export const usableIn = (docs: DocumentMeta[], chatId: string) =>
  docs.filter((d) => d.status === "ready" && (!d.chatOnly || d.chatId === chatId));

/** Ties files the child just sent to their chat, for good. */
export async function bindToChat(userId: string, docs: DocumentMeta[], chatId: string): Promise<void> {
  for (const d of docs) if (d.chatOnly && !d.chatId) await saveDocument(userId, { ...d, chatId });
}

export async function getDocument(userId: string, docId: string): Promise<DocumentMeta | null> {
  const db = await kv();
  const k = docKey(userId, docId);
  const item = await db.get<DocItem>(k.pk, k.sk);
  return item ? (strip<DocumentMeta>(item)) : null;
}

export async function saveDocument(userId: string, doc: DocumentMeta): Promise<void> {
  const db = await kv();
  await db.put({ ...docKey(userId, doc.id), ...doc });
}

export async function deleteDocumentRecords(userId: string, docId: string): Promise<void> {
  const db = await kv();
  const chunks = await db.query<ChunkItem>(chunkPk(userId), { prefix: `${docId}#` });
  await db.deleteMany(chunks.map((c) => ({ pk: c.pk, sk: c.sk })));
  const k = docKey(userId, docId);
  await db.delete(k.pk, k.sk);
}

export async function saveChunks(userId: string, chunks: Chunk[]): Promise<void> {
  const db = await kv();
  for (const c of chunks) {
    await db.put({ pk: chunkPk(userId), sk: chunkSk(c.docId, c.index), ...c });
  }
}

/** All chunks in the user's library. Fine for a personal library of a few thousand chunks. */
export async function listChunks(userId: string): Promise<Chunk[]> {
  const db = await kv();
  const items = await db.query<ChunkItem>(chunkPk(userId));
  return items.map((i) => strip<Chunk>(i));
}

export async function listDocChunks(userId: string, docId: string): Promise<Chunk[]> {
  const db = await kv();
  const items = await db.query<ChunkItem>(chunkPk(userId), { prefix: `${docId}#` });
  return items.map((i) => strip<Chunk>(i));
}

export function toUiDocument(d: DocumentMeta): UiDocument {
  const { id, name, kind, size, status, error, pages, unread, chunkCount, createdAt, answers } = d;
  return { id, name, kind, size, status, error, pages, unread, chunkCount, createdAt, answers };
}
