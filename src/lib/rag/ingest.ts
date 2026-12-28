import "server-only";
import { nanoid } from "nanoid";
import { blobs } from "@/lib/storage/blob";
import {
  deleteDocumentRecords,
  getDocument,
  listDocuments,
  saveChunks,
  saveDocument,
  type DocumentMeta,
} from "@/lib/repo/documents";
import { HttpError } from "@/lib/http";
import { chunkPages } from "./chunk";
import { embedMany } from "./embed";
import { classify, extractPages, MAX_UPLOAD_BYTES } from "./extract";
import { encodeVector } from "./vector";

const MAX_CHUNKS_PER_DOC = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Stores an uploaded file for one child and indexes it:
 *   original file -> S3 (or ./.data/blobs)
 *   text -> chunks -> embeddings -> DynamoDB (or ./.data/db.json)
 * Runs inline in the request; see README for moving this to a queue for big files.
 */
export async function ingestUpload(
  userId: string,
  file: File,
  use: Pick<DocumentMeta, "chatOnly" | "answers">,
): Promise<DocumentMeta> {
  if (file.size === 0) throw new HttpError(400, "That file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Files must be smaller than 15 MB.");
  const type = classify(file.name, file.type);
  if (!type) {
    throw new HttpError(415, "I can read PDF, Word (.docx), text and picture files (PNG, JPG, GIF, WebP).");
  }

  const id = nanoid(12);
  const name = file.name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "document";
  const doc: DocumentMeta = {
    id,
    name,
    mime: type.mime,
    kind: type.kind,
    size: file.size,
    blobKey: `users/${userId}/documents/${id}/${encodeURIComponent(name)}`,
    status: "processing",
    chunkCount: 0,
    createdAt: new Date().toISOString(),
    ...use,
  };

  const bytes = Buffer.from(await file.arrayBuffer());
  await blobs().put(doc.blobKey, bytes, type.mime);
  await saveDocument(userId, doc);

  try {
    const { pages, totalPages, unread } = await extractPages(type.kind, type.mime, bytes);
    const chunks = chunkPages(pages).slice(0, MAX_CHUNKS_PER_DOC);
    if (chunks.length === 0) throw new Error("I couldn't find any words in this file.");

    // Prefix the file name so a chunk is findable by what the document is called.
    const vectors = await embedMany(chunks.map((c) => `${name}\n${c.text}`));
    await saveChunks(
      userId,
      chunks.map((c, index) => ({
        docId: id,
        docName: name,
        index,
        text: c.text,
        page: c.page,
        embedding: encodeVector(vectors[index]),
      })),
    );
    doc.status = "ready";
    doc.pages = totalPages;
    if (unread?.length) doc.unread = unread;
    doc.chunkCount = chunks.length;
  } catch (err) {
    console.error(`Failed to index document ${id}`, err);
    doc.status = "error";
    doc.error = err instanceof Error ? err.message : "Could not read this file.";
  }
  await saveDocument(userId, doc);
  return doc;
}

/** Removes files the child picked but never sent. They show up nowhere, so nobody else would. */
export async function deleteUnsent(userId: string, now = Date.now()): Promise<void> {
  for (const d of await listDocuments(userId)) {
    if (d.chatOnly && !d.chatId && now - Date.parse(d.createdAt) > DAY_MS) await deleteDocument(userId, d.id);
  }
}

/** Removes the files that were sent in one chat. */
export async function deleteChatFiles(userId: string, chatId: string): Promise<void> {
  for (const d of await listDocuments(userId)) if (d.chatId === chatId) await deleteDocument(userId, d.id);
}

export async function deleteDocument(userId: string, docId: string): Promise<void> {
  const doc = await getDocument(userId, docId);
  if (!doc) throw new HttpError(404, "Document not found.");
  await deleteDocumentRecords(userId, docId);
  await blobs().delete(doc.blobKey);
}
