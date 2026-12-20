import type { Chunk } from "@/lib/repo/documents";
import { cosine, decodeVector } from "./vector";

export interface ScoredChunk extends Omit<Chunk, "embedding"> {
  score: number;
}

export interface RankOptions {
  k: number;
  /** Documents the student just attached: always represented in the results. */
  focusDocIds: string[];
  /** Results below this similarity are dropped (unless from a focus doc). */
  minScore?: number;
  /** At most this many chunks from one document, so one long file can't crowd out the rest. */
  maxPerDoc?: number;
}

export function rankChunks(query: Float32Array, chunks: Chunk[], opts: RankOptions): ScoredChunk[] {
  const minScore = opts.minScore ?? 0.15;
  const maxPerDoc = opts.maxPerDoc ?? 4;
  const focus = new Set(opts.focusDocIds);

  const scored = chunks
    .map(({ embedding, ...rest }) => ({ ...rest, score: cosine(query, decodeVector(embedding)) }))
    .sort((a, b) => b.score - a.score);

  const picked: ScoredChunk[] = [];
  const perDoc = new Map<string, number>();
  const take = (c: ScoredChunk) => {
    picked.push(c);
    perDoc.set(c.docId, (perDoc.get(c.docId) ?? 0) + 1);
  };

  // 1. Make sure each freshly attached document contributes its best passages,
  //    even for vague requests like "what is this about?". The opening chunk
  //    is included because it usually says what the document is.
  for (const docId of focus) {
    const fromDoc = scored.filter((c) => c.docId === docId);
    const opening = fromDoc.find((c) => c.index === 0);
    const best = fromDoc.filter((c) => c !== opening).slice(0, 2);
    for (const c of [opening, ...best]) if (c) take(c);
  }

  // 2. Fill the rest by similarity across the whole library.
  for (const c of scored) {
    if (picked.length >= opts.k + focus.size * 3) break;
    if (picked.includes(c)) continue;
    if (c.score < minScore) break;
    if ((perDoc.get(c.docId) ?? 0) >= maxPerDoc) continue;
    take(c);
  }

  // Present passages in document order, which reads more naturally.
  return picked.sort((a, b) =>
    a.docName === b.docName ? a.index - b.index : a.docName.localeCompare(b.docName),
  );
}
