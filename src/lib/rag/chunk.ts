/** Splits extracted text into overlapping, paragraph-aware chunks for retrieval. */

export interface PageText {
  page?: number;
  text: string;
}

export interface TextChunk {
  text: string;
  page?: number;
}

export interface ChunkOptions {
  /** Target chunk size in characters (~4 chars per token). */
  size?: number;
  /** Characters carried over from the end of the previous chunk. */
  overlap?: number;
}

function normalise(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Breaks a long paragraph at sentence boundaries, then hard-wraps if needed. */
function splitLong(paragraph: string, size: number): string[] {
  if (paragraph.length <= size) return [paragraph];
  const sentences = paragraph.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [paragraph];
  const out: string[] = [];
  let buf = "";
  for (const s of sentences) {
    if (buf && buf.length + s.length > size) {
      out.push(buf.trim());
      buf = "";
    }
    if (s.length > size) {
      for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size).trim());
    } else {
      buf += s;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

export function chunkPages(pages: PageText[], opts: ChunkOptions = {}): TextChunk[] {
  const size = opts.size ?? 1200;
  const overlap = Math.min(opts.overlap ?? 200, Math.floor(size / 2));
  const chunks: TextChunk[] = [];

  for (const { page, text } of pages) {
    const paragraphs = normalise(text)
      .split(/\n\s*\n/)
      .flatMap((p) => splitLong(p.trim(), size))
      .filter(Boolean);

    let buf = "";
    const emit = () => {
      if (!buf.trim()) return;
      chunks.push({ text: buf.trim(), page });
      // Start the next chunk with the tail of this one, cut at a word boundary.
      const tail = buf.slice(-overlap);
      const cut = tail.indexOf(" ");
      buf = cut >= 0 ? tail.slice(cut + 1) : "";
    };

    for (const p of paragraphs) {
      if (buf.length + p.length + 2 > size && buf.length > overlap) emit();
      buf = buf ? `${buf}\n\n${p}` : p;
    }
    if (buf.trim()) {
      // Avoid a final chunk that is only the overlap of the previous one.
      const last = chunks[chunks.length - 1];
      if (!last || last.page !== page || !last.text.endsWith(buf.trim())) {
        chunks.push({ text: buf.trim(), page });
      }
    }
  }
  return chunks;
}
