import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { pageList } from "@/lib/page-list";
import { inTurns, pageText, pdfPages, readPage } from "./scan";

describe("reading scanned pages", () => {
  it("takes only a whole page as page text", () => {
    expect(pageText("Here it is:\n<page>\n1. Find 3/4 of 20.\n</page>")).toBe("1. Find 3/4 of 20.");
    expect(pageText("<page></page>")).toBe("");
    expect(pageText("<page>1. Find 3/4 of")).toBeNull();
    expect(pageText("Sorry, I can't help with that.")).toBeNull();
  });

  it("tries a page again, then gives up", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ask = vi.fn().mockRejectedValueOnce(new Error("busy")).mockResolvedValueOnce("Sorry").mockResolvedValue("<page>ok</page>");
    expect(await readPage(ask)).toBe("ok");
    expect(ask).toHaveBeenCalledTimes(3);
    expect(await readPage(async () => "Sorry")).toBeNull();
  });

  it("keeps the order and the limit when pages are read at the same time", async () => {
    let busy = 0;
    let most = 0;
    const out = await inTurns([30, 5, 20, 1, 10], 2, async (ms) => {
      most = Math.max(most, ++busy);
      await new Promise((r) => setTimeout(r, ms));
      busy--;
      return ms * 2;
    });
    expect(out).toEqual([60, 10, 40, 2, 20]);
    expect(most).toBe(2);
  });

  it("cuts out the right pages", async () => {
    const pdf = await PDFDocument.create();
    for (const width of [100, 200, 300]) pdf.addPage([width, 400]);
    const [third, first] = await pdfPages(await pdf.save(), [3, 1]);
    const width = async (b: Uint8Array) => {
      const d = await PDFDocument.load(b);
      return [d.getPageCount(), d.getPage(0).getWidth()];
    };
    expect(await width(third)).toEqual([1, 300]);
    expect(await width(first)).toEqual([1, 100]);
  });

  it("names pages in a short way", () => {
    expect(pageList([3])).toBe("3");
    expect(pageList([3, 5, 6, 7, 12])).toBe("3, 5-7 and 12");
  });
});
