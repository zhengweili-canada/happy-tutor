import { describe, expect, it } from "vitest";
import { afterChanges, labelEvery, parseActivity, recut, showNumber, tidyBlocks } from "./activities";

describe("parseActivity", () => {
  it("reads fractions, also mixed numbers and ones written on their own lines", () => {
    expect(parseActivity("fractions: 2/3, 3/4")).toEqual({ kind: "fractions", fractions: [{ n: 2, d: 3 }, { n: 3, d: 4 }] });
    expect(parseActivity("fractions:\n1 1/2\n0/4")).toEqual({ kind: "fractions", fractions: [{ n: 3, d: 2 }, { n: 0, d: 4 }] });
  });

  it("reads a number line and picks sensible steps", () => {
    const line = (t: string) => parseActivity(`number line: ${t}`);
    expect(line("-5 to 5, start 2")).toEqual({ kind: "number line", min: -5, max: 5, step: 1, start: 2 });
    expect(line("−10 to 10")).toMatchObject({ min: -10, max: 10, start: 0 });
    expect(line("3 to 4, start 3.7")).toMatchObject({ step: 0.1, start: 3.7 });
    expect(line("0 to 1, step 0.1, start 0.3")).toMatchObject({ step: 0.1, start: 0.3 });
    expect(line("0 to 2, step 1/4, start 3/4")).toMatchObject({ step: 0.25, start: 0.75, denominator: 4 });
    expect(line("0 to 1,000, step 100")).toMatchObject({ max: 1000, step: 100 });
    // The line grows to reach a start outside it.
    expect(line("-5 to 5, start 7")).toMatchObject({ min: -5, max: 9, start: 7 });
    expect(line("0 to 10, start -3")).toMatchObject({ min: -5, max: 10, start: -3 });
    // The start isn't a multiple of 5, so steps of 5 would jump over it.
    expect(line("0 to 100, start 47")).toMatchObject({ step: 1, start: 47 });
  });

  it("reads ratios and percentages", () => {
    expect(parseActivity("ratio: red 3, blue 5")).toEqual({
      kind: "ratio",
      parts: [{ name: "red", count: 3 }, { name: "blue", count: 5 }],
    });
    expect(parseActivity("ratio: 3 : 5")).toMatchObject({ parts: [{ name: "Part 1", count: 3 }, { name: "Part 2", count: 5 }] });
    expect(parseActivity("percent: 100, up 10, down 10")).toEqual({ kind: "percent", start: 100, money: false, goals: [10, -10] });
    expect(parseActivity("percent: $80, 25% off")).toEqual({ kind: "percent", start: 80, money: true, goals: [-25] });
    expect(parseActivity("percent: 100")).toMatchObject({ goals: [null] });
  });

  it("refuses what it can't draw", () => {
    for (const t of ["", "fractions:", "fractions: 1/0", "fractions: 9/2", "fractions: 1/50", "number line: 5 to 5", "number line: 0 to 5000, step 1", "ratio: red 3", "ratio: red 300, blue 500", "percent: none", "graph: y = x"])
      expect(parseActivity(t), t).toBeNull();
  });
});

describe("tidyBlocks", () => {
  it("puts the start and end of a block on their own lines", () => {
    const good = "Look!\n```try\nfractions: 3/4\n```";
    expect(tidyBlocks("Look!\n```try\nfractions: 3/4```\nWhat now?")).toBe(`${good}\nWhat now?`);
    expect(tidyBlocks("Look! ```try fractions: 3/4```")).toBe(good);
    expect(tidyBlocks("Look!\n```try```\nfractions: 3/4\nWhat now?")).toBe(`${good}\nWhat now?`);
  });
  it("leaves tidy blocks and other code alone", () => {
    for (const text of ["a\n\n```try  \nfractions: 3/4  \n```  \n\nb", "- a\n  ```bars\n  Ann: 2, + $6\n  Bob: 4\n  ```\n- b", "```\nx ```", "`try` it", "```try\nfractions: 3/"])
      expect(tidyBlocks(text)).toBe(text);
  });
});

describe("activity arithmetic", () => {
  it("applies each change to the new amount", () => {
    expect(afterChanges(100, [10, -10])).toEqual([110, 99]);
    expect(afterChanges(80, [-25])).toEqual([60]);
  });
  it("keeps a fraction equal when its pieces are cut", () => {
    expect(recut(2, 1, 4)).toBe(8); // 2/3 = 8/12
    expect(recut(8, 4, 1)).toBe(2);
  });
  it("writes numbers and spaces labels for a child", () => {
    expect([showNumber(-0.0000001), showNumber(0.1 + 0.2), showNumber(0.75, 4), showNumber(1, 4)]).toEqual(["0", "0.3", "3/4", "1"]);
    expect([labelEvery(10), labelEvery(20), labelEvery(100)]).toEqual([1, 2, 10]);
  });
});
