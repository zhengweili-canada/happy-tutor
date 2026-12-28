import "server-only";
import { listChunks, type Chunk } from "@/lib/repo/documents";
import { embed } from "./embed";
import { rankChunks, type ScoredChunk } from "./rank";

export type { ScoredChunk };

/**
 * Finds the most relevant passages for a question in the files a chat may use.
 * Every lookup is scoped to the user's partition, so one child's documents
 * can never show up in another child's answers.
 */
export async function retrieve(
  userId: string,
  query: string,
  opts: { docIds: string[]; focusDocIds?: string[]; keyDocIds?: string[]; k?: number },
): Promise<ScoredChunk[]> {
  if (opts.docIds.length === 0) return [];
  const allowed = new Set(opts.docIds);
  const chunks: Chunk[] = (await listChunks(userId)).filter((c) => allowed.has(c.docId));
  if (chunks.length === 0) return [];
  const q = await embed(query);
  return rankChunks(q, chunks, { k: opts.k ?? 6, question: query, focusDocIds: opts.focusDocIds ?? [], keyDocIds: opts.keyDocIds });
}
