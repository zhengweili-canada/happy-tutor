/**
 * Reading scanned pages. A model that gets many pages at once skips some without
 * saying so, so every page is read on its own and has to come back between <page>
 * tags. A reply without them (cut off, or the model declined) is not page text.
 */

/** About two minutes of reading. */
export const MAX_SCANNED_PAGES = 100;

export const PAGE_PROMPT = `This is one page or picture from a family's own study files. Read it so that their tutor can find it and help with it.
Write down all of the text as it is, keeping the structure (headings, question numbers, tables as Markdown). Write a stacked fraction as 3/4 and a mixed number as 2 1/3.
For each picture, diagram, chart, bar model or handwritten work, add a short description in [square brackets] with what a tutor would need to know (labels, numbers, what is being shown).
Put everything between <page> and </page>. For an empty page, write only <page></page>.`;

/** The text of a page from the model's reply, or null if this isn't a whole page. */
export function pageText(reply: string): string | null {
  const start = reply.indexOf("<page>");
  const end = reply.lastIndexOf("</page>");
  return start >= 0 && end > start ? reply.slice(start + "<page>".length, end).trim() : null;
}

/** Reads one page, trying again when the reply isn't a page. Null when it can't be read. */
export async function readPage(ask: () => Promise<string>, tries = 3): Promise<string | null> {
  for (let i = 0; i < tries; i++) {
    try {
      const text = pageText(await ask());
      if (text !== null) return text;
    } catch (err) {
      console.error("Reading a page failed", err);
    }
  }
  return null;
}

/** Runs `job` for every item, a few at a time, and keeps the results in order. */
export async function inTurns<T, R>(items: T[], atOnce: number, job: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await job(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
  return out;
}

/** Cuts pages (counted from 1) out of a PDF, each into a PDF of its own. */
export async function pdfPages(bytes: Uint8Array, numbers: number[]): Promise<Uint8Array[]> {
  const { PDFDocument } = await import("pdf-lib");
  const whole = await PDFDocument.load(bytes);
  const out: Uint8Array[] = [];
  for (const n of numbers) {
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(whole, [n - 1]);
    single.addPage(page);
    out.push(await single.save());
  }
  return out;
}
