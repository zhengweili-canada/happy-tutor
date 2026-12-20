import "server-only";
import { listChunks, type Chunk } from "@/lib/repo/documents";
import { embed } from "./embed";
import { rankChunks, type ScoredChunk } from "./rank";

export type { ScoredChunk };

/**
 * Finds the most relevant passages in the user's own library for a question.
 * Every lookup is scoped to the user's partition, so one child's documents
 * can never show up in another child's answers.
 */
export async function retrieve(
  userId: string,
  query: string,
  opts: { focusDocIds?: string[]; k?: number } = {},
): Promise<ScoredChunk[]> {
  const chunks: Chunk[] = await listChunks(userId);
  if (chunks.length === 0) return [];
  const q = await embed(query);
  return rankChunks(q, chunks, { k: opts.k ?? 6, focusDocIds: opts.focusDocIds ?? [] });
}
