import { describe, expect, it } from "vitest";
import { barLength, movableRows, parseBars } from "./bars";

describe("parseBars", () => {
  it("reads units for each bar and the value of one unit", () => {
    const m = parseBars("Ali: 3\nBen: 1 unit\nunit = 60")[0];
    expect(m.rows.map((r) => [r.name, barLength(r.parts)])).toEqual([["Ali", 3], ["Ben", 1]]);
    expect(m.unit).toBe("60");
  });
  it("reads labelled parts and extra amounts", () => {
    expect(parseBars("Tarts: 3 sold, 2 left")[0].rows[0].parts).toEqual([
      { units: 3, label: "sold" },
      { units: 2, label: "left" },
    ]);
    const extra = [{ units: 2, label: "" }, { units: null, label: "+ $6" }];
    expect(parseBars("Ann: 2, + $6")[0].rows[0].parts).toEqual(extra);
    expect(parseBars("Ann: 2 + $6")[0].rows[0].parts).toEqual(extra);
    expect(parseBars("Ann: 2")[0].unit).toBe("?");
  });
  it("reads an amount taken away or known as the part's label", () => {
    expect(parseBars("Wei: 9, – 12\nLeft: 5 units = 40")[0].rows.map((r) => r.parts)).toEqual([
      [{ units: 9, label: "– 12" }],
      [{ units: 5, label: "= 40" }],
    ]);
  });
  it("keeps lines it can't draw instead of drawing them wrongly", () => {
    expect(parseBars("Ali: 3\nBen: 2.5\nTotal 240")[0]).toMatchObject({ rows: [{ name: "Ali" }], notes: ["Ben: 2.5", "Total 240"] });
  });
  it("reads a heading above the bars", () => {
    expect(parseBars("After:\nKim: 9\nLeo: 6")[0]).toMatchObject({ title: "After", notes: [], unit: "?" });
  });
  it("splits before and after into separate drawings", () => {
    const [before, after, ...rest] = parseBars("Original:\nRed: 3\nBlue: 5\n\nAfter adding 12 red:\nRed: 3\nBlue: 4\nunit = 20");
    expect(before).toMatchObject({ title: "Original", unit: "?", notes: [], rows: [{ name: "Red" }, { name: "Blue" }] });
    expect(after).toMatchObject({ title: "After adding 12 red", unit: "20", notes: [], rows: [{ name: "Red" }, { name: "Blue" }] });
    expect(rest).toEqual([]);
    expect(parseBars("Before\nAnn: 3\nAfter\nAnn: 5").map((m) => m.title)).toEqual(["Before", "After"]);
    // Half-streamed text doesn't add an empty drawing.
    expect(parseBars("Before:\nAnn: 3\nAfter:\nAn")).toHaveLength(1);
  });
  it("gives up when there is no bar", () => {
    for (const t of ["", "Al", "Ali | ? | ? |", "Ali: 3/4", "Ali: 0", "Ali: + 5", "Red : Blue\n3 : 5"]) expect(parseBars(t)).toEqual([]);
  });
  it("offers only simple models as an activity", () => {
    const rows = (t: string) => movableRows(parseBars(t)[0]);
    expect(rows("Ann: 5\nBen: 1 unit\nunit = ?")).toEqual([{ name: "Ann", units: 5 }, { name: "Ben", units: 1 }]);
    for (const t of ["Ann: 5", "Ann: 2, + 6\nBen: 4", "Tarts: 3 sold, 2 left\nPies: 4", "Cost: 100\nPrice: 140"]) expect(rows(t), t).toBeNull();
  });
});
