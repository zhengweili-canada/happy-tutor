import { describe, expect, it } from "vitest";
import { rankChunks } from "./rank";
import { encodeVector, hashEmbedding } from "./vector";
import { askedPages, namesPage, overlap, printedShift, terms } from "./words";

describe("terms", () => {
  it("brings words, numbers and fractions into one form", () => {
    expect(terms("Ali's 1,200 beads")).toEqual(["ali", "1200", "bead"]);
    expect(terms("$\\frac{2}{5}$ of it, 3 : 4")).toEqual(["2/5", "of", "it", "3:4"]);
  });
});

describe("overlap", () => {
  it("counts rare words and numbers most", () => {
    const [a, b, c] = overlap("the one with Raju and the 44 cards", [
      "Raju gives Siti 44 cards.",
      "Raju gives Siti 28 cards.",
      "The cards and the box",
    ]);
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(0);
    expect(a).toBeGreaterThan(c);
  });

  it("finds nothing for an empty question", () => {
    expect(overlap("", ["Raju"])).toEqual([0]);
  });
});

describe("askedPages", () => {
  it("reads the ways students name a page", () => {
    expect(askedPages("question 3 on page 12")).toEqual([12]);
    expect(askedPages("p. 7 q3")).toEqual([7]);
    expect(askedPages("pages 12-14")).toEqual([12, 13, 14]);
    expect(askedPages("pages 3 and 9")).toEqual([3, 9]);
    expect(askedPages("I read 12 pages and got 5")).toEqual([]);
    expect(askedPages("a map 12 cm long")).toEqual([]);
  });

  it("follows the newest message", () => {
    expect(askedPages("page 12 please\nnow page 13")).toEqual([13]);
    expect(askedPages("page 12 please\nnow question 4")).toEqual([12]);
  });

  it("sees pages named in an answer key", () => {
    expect(namesPage("Page 11: 1) 5\nPage 12: 1) 45", [12])).toBe(true);
    expect(namesPage("Page 120: 1) 45", [12])).toBe(false);
  });
});

describe("printedShift", () => {
  const pages = (text: (page: number) => string) => Array.from({ length: 10 }, (_, i) => ({ page: i + 1, text: text(i + 1) }));

  it("finds the number printed on the pages", () => {
    expect(printedShift(pages((p) => (p > 4 ? `Fractions\nSome text\n${p - 4}` : "Contents")))).toBe(-4);
    expect(printedShift(pages((p) => `${p + 44}  Ratio\nSome text 12`))).toBe(44);
  });

  it("isn't fooled by question numbers and answers", () => {
    expect(printedShift(pages((p) => `1. What is ${p} + 5?\nAnswer: ${p * 7}`))).toBe(0);
    expect(printedShift(pages(() => "No numbers"))).toBe(0);
  });
});

describe("rankChunks with a question", () => {
  const chunk = (docId: string, docName: string, page: number, text: string) => ({
    docId, docName, index: page, page, text, embedding: encodeVector(hashEmbedding(text)),
  });
  const book = Array.from({ length: 20 }, (_, i) => chunk("a", "Maths book.pdf", i + 1, `1. Raju gives Siti ${i + 30} cards. How many cards did Raju have?`));
  const other = Array.from({ length: 20 }, (_, i) => chunk("b", "Science 6.pdf", i + 1, `Part ${i + 200} is about plants and water.`));
  const key = [chunk("k", "Answers.pdf", 1, "Page 11: 1) 80"), chunk("k", "Answers.pdf", 2, "Page 12: 1) 82")];
  const find = (question: string) =>
    rankChunks(hashEmbedding(question), [...book, ...other, ...key], { k: 6, question, focusDocIds: [], keyDocIds: ["k"] }).map((c) => `${c.docId}${c.page}`);

  it("brings the page the student names, with its answers", () => {
    expect(find("question 1 on page 12")).toEqual(expect.arrayContaining(["a12", "b12", "k2"]));
  });

  it("keeps to the book the student names", () => {
    const found = find("page 12 in my science book");
    expect(found).toContain("b12");
    expect(found).toContain("k2");
  });

  it("tells near-identical problems apart by their numbers", () => {
    expect(find("Raju gives Siti 44 cards. How many cards did Raju have?")).toContain("a15");
  });
});
