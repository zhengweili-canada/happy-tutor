import type { Chunk } from "@/lib/repo/documents";
import { cosine, decodeVector } from "./vector";
import { askedPages, namesPage, overlap, printedShift, terms } from "./words";

export interface ScoredChunk extends Omit<Chunk, "embedding"> {
  score: number;
}

export interface RankOptions {
  k: number;
  /** The question itself, to look for its exact words, numbers and pages too. */
  question?: string;
  /** Answer keys: "page 12" means a page of the book, not of these. */
  keyDocIds?: string[];
  /** Documents the student just attached: always represented in the results. */
  focusDocIds: string[];
  /** Results below this similarity are dropped (unless from a focus doc). */
  minScore?: number;
  /** At most this many chunks from one document, so one long file can't crowd out the rest. */
  maxPerDoc?: number;
}

/** Counts pages as printed in the book where that is known, because that is what a student reads out. */
function withPrintedPages(chunks: Chunk[]): Chunk[] {
  const books = new Map<string, Map<number, string>>();
  for (const c of [...chunks].sort((a, b) => a.index - b.index)) {
    if (c.page === undefined) continue;
    const pages = books.get(c.docId) ?? new Map<number, string>();
    pages.set(c.page, pages.has(c.page) ? `${pages.get(c.page)}\n${c.text}` : c.text);
    books.set(c.docId, pages);
  }
  const shifts = new Map([...books].map(([id, pages]) => [id, printedShift([...pages].map(([page, text]) => ({ page, text })))]));
  // Pages before the book's page 1 (cover, contents) keep no number.
  return chunks.map((c) => {
    const shift = shifts.get(c.docId);
    return c.page === undefined || !shift ? c : { ...c, page: c.page + shift > 0 ? c.page + shift : undefined };
  });
}

/** Words in a file name that don't tell which book is meant. */
const GENERIC = new Set(["page", "book", "workbook", "textbook", "pdf", "docx", "question", "answer", "on", "in", "my", "the", "of", "and"]);

/** How well each passage matches the question's words. A long question can be split over two passages, so its whole page counts too. */
function exactness(question: string, chunks: Chunk[]): number[] {
  const pageOf = (c: Chunk) => (c.page === undefined ? `${c.docId}/${c.index}` : `${c.docId} page ${c.page}`);
  const pages = new Map<string, string>();
  for (const c of chunks) pages.set(pageOf(c), `${pages.get(pageOf(c)) ?? ""}\n${c.text}`);
  const pageScores = overlap(question, [...pages.values()]);
  const byPage = new Map([...pages.keys()].map((key, i) => [key, pageScores[i]]));
  return overlap(question, chunks.map((c) => c.text)).map((score, i) => (score + (byPage.get(pageOf(chunks[i])) ?? 0)) / 2);
}

export function rankChunks(query: Float32Array, chunks: Chunk[], opts: RankOptions): ScoredChunk[] {
  const minScore = opts.minScore ?? 0.15;
  const maxPerDoc = opts.maxPerDoc ?? 4;
  const focus = new Set(opts.focusDocIds);

  const question = opts.question ?? "";
  const exact = exactness(question, chunks);
  const scored = withPrintedPages(chunks)
    .map(({ embedding, ...rest }, i) => {
      const meaning = cosine(query, decodeVector(embedding));
      return { ...rest, meaning, score: meaning + exact[i] };
    })
    .sort((a, b) => b.score - a.score);

  type Scored = (typeof scored)[number];
  const picked: Scored[] = [];
  const perDoc = new Map<string, number>();
  const take = (c: Scored) => {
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

  // 2. A page the student names, from the book they name or else from each book that has it.
  const wanted = askedPages(question);
  if (wanted.length) {
    // An answer key names the book's pages in its text: "Page 12: 1) 45".
    const answers = scored.find((c) => opts.keyDocIds?.includes(c.docId) && namesPage(c.text, wanted));
    if (answers && !picked.includes(answers)) take(answers);
    const onPage = scored.filter((c) => c.page !== undefined && wanted.includes(c.page) && !opts.keyDocIds?.includes(c.docId));
    const words = new Set(terms(question).filter((w) => w.length > 1 && !GENERIC.has(w)));
    const named = onPage.filter((c) => terms(c.docName).some((w) => words.has(w)));
    for (const c of named.length ? named : onPage) {
      if (picked.length >= opts.k + focus.size * 3) break;
      if (!picked.includes(c) && (perDoc.get(c.docId) ?? 0) < maxPerDoc) take(c);
    }
  }

  // 3. Fill the rest by similarity across the whole library.
  for (const c of scored) {
    if (picked.length >= opts.k + focus.size * 3) break;
    if (picked.includes(c)) continue;
    // Common words alone ("what is this") don't make a passage relevant.
    if (c.meaning < minScore) continue;
    if ((perDoc.get(c.docId) ?? 0) >= maxPerDoc) continue;
    take(c);
  }

  // Present passages in document order, which reads more naturally.
  return picked
    .sort((a, b) => (a.docName === b.docName ? a.index - b.index : a.docName.localeCompare(b.docName)))
    .map(({ meaning: _meaning, ...c }) => c);
}
