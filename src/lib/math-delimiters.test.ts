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
});
