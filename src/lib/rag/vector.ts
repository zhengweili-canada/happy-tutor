/** Pure vector helpers (no I/O) so they are easy to unit test. */

export function encodeVector(v: Float32Array): string {
  return Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString("base64");
}

export function decodeVector(s: string): Float32Array {
  const buf = Buffer.from(s, "base64");
  // Copy into an aligned buffer; Buffer slices may not be 4-byte aligned.
  const aligned = new ArrayBuffer(buf.byteLength);
  new Uint8Array(aligned).set(buf);
  return new Float32Array(aligned);
}

/** Cosine similarity. Both inputs are expected to be unit vectors, so this is a dot product. */
export function cosine(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot;
}

const STOPWORDS = new Set(
  "a an and are as at be but by for from has have he her his i if in into is it its me my of on or our she so that the their them then there these they this to was we were what when where which who why will with you your".split(
    " ",
  ),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Offline fallback embedding: hashed bag of words + bigrams, L2-normalised.
 * Captures keyword overlap only - use Titan embeddings for real semantic search.
 */
export function hashEmbedding(text: string, dims = 512): Float32Array {
  const v = new Float32Array(dims);
  const tokens = tokenize(text);
  const add = (term: string, weight: number) => {
    const h = fnv1a(term);
    v[h % dims] += h & 0x80000000 ? -weight : weight;
  };
  for (let i = 0; i < tokens.length; i++) {
    add(tokens[i], 1);
    // crude stemming: also count the first 5 letters so "plants" ~ "plant"
    if (tokens[i].length > 5) add(tokens[i].slice(0, 5), 0.5);
    if (i > 0) add(`${tokens[i - 1]} ${tokens[i]}`, 0.5);
  }
  let norm = 0;
  for (let i = 0; i < dims; i++) norm += v[i] * v[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dims; i++) v[i] /= norm;
  return v;
}
