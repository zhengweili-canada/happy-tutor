import { describe, expect, it } from "vitest";
import { normalizeMath } from "./math-delimiters";

describe("normalizeMath", () => {
  it("converts LaTeX brackets to dollar signs", () => {
    expect(normalizeMath("take \\( 3x^2 \\) and \\(4x\\)")).toBe("take $3x^2$ and $4x$");
    expect(normalizeMath("So \\[ x = 6 \\] done")).toBe("So \n$$\nx = 6\n$$\n done");
  });

  it("leaves ordinary text, citations and dollar math alone", () => {
    const text = "Plants (green) use light [1]. $x$";
    expect(normalizeMath(text)).toBe(text);
  });

  it("keeps prices from being read as formulas", () => {
    expect(normalizeMath("went up by **$6**. How many units does that $6 make?")).toBe(
      "went up by **\\$6**. How many units does that \\$6 make?",
    );
    expect(normalizeMath("$18 ÷ 4 = **$4.50**, so $x = 4.5$.")).toBe("\\$18 ÷ 4 = **\\$4.50**, so $x = 4.5$.");
    expect(normalizeMath("between $3/$4 (or $5)")).toBe("between \\$3/\\$4 (or \\$5)");
  });

  it("leaves formulas with numbers, code and escaped prices alone", () => {
    for (const text of ["$41 - 9 = 32$ years", "$$\n5 \\times \\$12\n$$", "```bars\nAnn: 2, + $6\nBob: 4, + $6\n```", "\\$5 and \\$6", "`$5` or `$6`"])
      expect(normalizeMath(text)).toBe(text);
  });
});
