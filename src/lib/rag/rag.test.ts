import { describe, expect, it } from "vitest";
import { chunkPages } from "./chunk";
import { rankChunks } from "./rank";
import { cosine, decodeVector, encodeVector, hashEmbedding } from "./vector";
import type { Chunk } from "@/lib/repo/documents";

describe("chunkPages", () => {
  it("keeps short pages as one chunk with their page number", () => {
    const chunks = chunkPages([
      { page: 1, text: "Fractions are parts of a whole." },
      { page: 2, text: "A half is one of two equal parts." },
    ]);
    expect(chunks).toEqual([
      { page: 1, text: "Fractions are parts of a whole." },
      { page: 2, text: "A half is one of two equal parts." },
    ]);
  });

  it("splits long text into overlapping chunks under the size limit", () => {
    const para = (i: number) => `Paragraph ${i}. ` + "The water cycle moves water around Earth. ".repeat(8);
    const text = Array.from({ length: 12 }, (_, i) => para(i)).join("\n\n");
    const chunks = chunkPages([{ text }], { size: 800, overlap: 150 });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(800 + 150 + 2);
    // Every paragraph marker survives somewhere.
    for (let i = 0; i < 12; i++) expect(chunks.some((c) => c.text.includes(`Paragraph ${i}.`))).toBe(true);
  });

  it("hard-wraps a single enormous sentence", () => {
    const chunks = chunkPages([{ text: "a".repeat(5000) }], { size: 1000, overlap: 0 });
    expect(chunks.every((c) => c.text.length <= 1000)).toBe(true);
  });

  it("drops empty pages", () => {
    expect(chunkPages([{ page: 1, text: "   \n\n " }])).toEqual([]);
  });
});

describe("vectors", () => {
  it("round-trips through base64", () => {
    const v = Float32Array.from([0.1, -0.5, 3.25]);
    expect(Array.from(decodeVector(encodeVector(v)))).toEqual(Array.from(v));
  });

  it("hash embeddings rank related text higher", () => {
    const q = hashEmbedding("how do plants make food from sunlight");
    const related = hashEmbedding("Photosynthesis: plants use sunlight to make food from water and air.");
    const unrelated = hashEmbedding("The Roman Empire built roads and aqueducts.");
    expect(cosine(q, related)).toBeGreaterThan(cosine(q, unrelated));
  });
});

describe("rankChunks", () => {
  const mk = (docId: string, docName: string, index: number, text: string): Chunk => ({
    docId,
    docName,
    index,
    text,
    embedding: encodeVector(hashEmbedding(`${docName}\n${text}`)),
  });
  const chunks: Chunk[] = [
    mk("a", "Science notes", 0, "Unit 3: Plants"),
    mk("a", "Science notes", 1, "Photosynthesis lets plants make food using sunlight, water and carbon dioxide."),
    mk("a", "Science notes", 2, "Roots take in water from the soil."),
    mk("b", "History essay", 0, "The Romans built long straight roads across their empire."),
    mk("c", "Math worksheet", 0, "Question 1: What is 3/4 + 1/8?"),
    mk("c", "Math worksheet", 1, "Question 2: Simplify 6/8."),
  ];

  it("finds the passage that answers the question", () => {
    const res = rankChunks(hashEmbedding("how do plants make food with sunlight"), chunks, { k: 2, focusDocIds: [] });
    expect(res.map((r) => `${r.docId}${r.index}`)).toContain("a1");
    expect(res.some((r) => r.docId === "b")).toBe(false);
  });

  it("always includes a freshly attached document, opening chunk first", () => {
    const res = rankChunks(hashEmbedding("what is this about?"), chunks, { k: 2, focusDocIds: ["c"] });
    expect(res.filter((r) => r.docId === "c").map((r) => r.index)).toEqual([0, 1]);
  });

  it("caps chunks per document", () => {
    const res = rankChunks(hashEmbedding("plants water sunlight roots food"), chunks, {
      k: 10,
      focusDocIds: [],
      maxPerDoc: 2,
      minScore: -1,
    });
    expect(res.filter((r) => r.docId === "a").length).toBe(2);
  });
});
