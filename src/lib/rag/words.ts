/**
 * Exact words, numbers and page numbers in a question. Similarity of meaning alone can't
 * tell one word problem from the next, or find "question 3 on page 12".
 */

/** Words and numbers in a form that can be compared: "Ali's 1,200 beads" -> ali, 1200, bead. */
export function terms(text: string): string[] {
  const plain = text
    .toLowerCase()
    .replace(/\\[dt]?frac\s*\{\s*(\d+)\s*\}\s*\{\s*(\d+)\s*\}/g, " $1/$2 ")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/(\d)\s*([/:])\s*(?=\d)/g, "$1$2")
    .replace(/(\p{L})['’]s\b/gu, "$1");
  return (plain.match(/\d+(?:[./:]\d+)*|\p{L}+/gu) ?? []).map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

/** Single terms plus neighbours, so "page 12" and "84 stickers" count as one thing too. */
function features(text: string): Set<string> {
  const t = terms(text);
  return new Set([...t, ...t.slice(1).map((w, i) => `${t[i]} ${w}`)]);
}

/** Words that hold a sentence together. In a small library they would look rare. */
const FILLER = new Set(
  "a an the and or but of to in on at for from with by as is are was were be been do does did has have had it its this that these those i me my you your he she his her they them their we our what which who how why when where can could would will one some about not so if then there".split(" "),
);

/** How much of the question each text contains, from 0 to 1. Rare words and numbers count most. */
export function overlap(question: string, texts: string[]): number[] {
  const asked = [...features(question)].filter((f) => !f.split(" ").every((w) => FILLER.has(w)));
  const found = texts.map(features);
  const weights = asked.map((f) => {
    const n = found.filter((set) => set.has(f)).length;
    // Words that are nowhere in the files ("I'm stuck") say nothing about which passage is meant.
    if (n === 0) return 0;
    return Math.log(1 + (texts.length - n + 0.5) / (n + 0.5)) * (f.includes(" ") ? 0.5 : 1);
  });
  const all = weights.reduce((a, b) => a + b, 0) || 1;
  return found.map((set) => asked.reduce((sum, f, i) => (set.has(f) ? sum + weights[i] : sum), 0) / all);
}

const PAGE = /\b(?:pages?|pg|pp|p)\b\.?\s*(\d{1,3})\b(?:\s*(-|–|to|and|&)\s*(\d{1,3})\b)?/gi;

/** The pages a question names, such as "page 12" or "pages 12-14". The newest line that names one counts. */
export function askedPages(question: string): number[] {
  for (const line of question.split("\n").reverse()) {
    const pages = new Set<number>();
    for (const [, first, joined, second] of line.matchAll(PAGE)) {
      const a = Number(first);
      const b = second ? Number(second) : a;
      pages.add(a);
      if (b > a && b - a < 4 && joined !== "and" && joined !== "&") for (let p = a; p <= b; p++) pages.add(p);
      else pages.add(b);
    }
    if (pages.size) return [...pages];
  }
  return [];
}

/** Whether a text mentions one of these pages, as in "Page 12" or "p. 12". */
export const namesPage = (text: string, pages: number[]): boolean =>
  text.split("\n").some((line) => askedPages(line).some((p) => pages.includes(p)));

/**
 * Books rarely start counting at the first page of the PDF. Finds what to add to the PDF's page
 * to get the number printed on it, if enough pages have one at their top or bottom. Otherwise 0.
 */
export function printedShift(pages: Array<{ page: number; text: string }>): number {
  const votes = new Map<number, number>();
  for (const { page, text } of pages) {
    const lines = text.trim().split("\n");
    const shifts = new Set<number>();
    for (const line of [lines[0], lines[lines.length - 1]]) {
      for (const m of [/^\W*(\d{1,3})\b(?![.)/:,]\s*\S)/.exec(line), /(?:^|\s)(\d{1,3})\W*$/.exec(line)]) if (m) shifts.add(Number(m[1]) - page);
    }
    for (const s of shifts) votes.set(s, (votes.get(s) ?? 0) + 1);
  }
  const [best, second] = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  if (!best || best[1] < 3 || best[1] < pages.length * 0.4 || best[1] < 2 * (second?.[1] ?? 0)) return 0;
  return best[0];
}
