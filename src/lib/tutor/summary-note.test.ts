import { describe, expect, it } from "vitest";
import type { StoredMessage } from "@/lib/repo/conversations";
import { patternsOf, type ChatReport, type PointKind } from "@/lib/summary-types";
import { helpUsed, parseSummary, summaryMessages, summaryPrompt } from "./summary-note";

/** Student and Happy take turns; a message starting with "BLOCKED " was stopped by the filter. */
const chat = (...texts: string[]): StoredMessage[] =>
  texts.map((text, i) =>
    i % 2
      ? { id: `${i}`, seq: i, role: "assistant", text, sources: [], model: "m", api: [], createdAt: `${i}` }
      : { id: `${i}`, seq: i, role: "user", text, attachments: [], createdAt: `${i}`,
          api: { text: text.startsWith("BLOCKED") ? "[This message was blocked by the safety filter.]" : text, imageDocIds: [] } },
  );

describe("summaryMessages", () => {
  it("never passes on worries or blocked messages, or Happy's answers to them", () => {
    const m = summaryMessages(chat("my uncle hits me", "I'm glad you told me", "BLOCKED x", "no", "what is 6 x 7", "What is 6 x 6?"));
    expect(m.map((x) => x.text)).toEqual(["what is 6 x 7", "What is 6 x 6?"]);
    expect(summaryPrompt({ age: 9, messages: m })).toContain("[1] Student: what is 6 x 7\n[2] Happy: What is 6 x 6?");
  });
});

describe("helpUsed", () => {
  it("counts the help in a chat", () => {
    const m = summaryMessages(chat("What is 1/2 + 1/3?", "hint", "idk", "hint", "🧩 I moved something", "ok", "I'm still stuck", "example", "i dont get it", "solution", "5/6?", "Yes"));
    expect(helpUsed(m)).toEqual({ stuck: 3, examples: 1, solved: 1, activities: 1 });
  });
  it("counts nothing when they needed nothing", () => {
    expect(helpUsed(summaryMessages(chat("What is 6 x 7?", "hint", "42", "Yes")))).toEqual({ stuck: 0, examples: 0, solved: 0, activities: 0 });
  });
});

describe("parseSummary", () => {
  const m = summaryMessages(chat("What is 1/2 + 1/3?", "hint", "is it 2/5", "Not quite yet", "5/6", "Yes"));
  const reply = (lines: string) => `CHECK\n- 1/2 + 1/3 = 5/6\nSUMMARY\n${lines}`;

  it("quotes the student's own words by message number", () => {
    const s = parseSummary(reply("TOPIC: Adding fractions\n**BETTER:** Fractions | Adds 1/2 + 1/3 | [3], [5]\nNEXT: Try 1/2 + 1/4"), m);
    expect(s).toEqual({
      topic: "Adding fractions",
      points: [{ kind: "better", area: "fractions", text: "Adds 1/2 + 1/3", quotes: ["is it 2/5", "5/6"] }],
      next: "Try 1/2 + 1/4",
    });
  });
  it("drops points without proof from the student, and worries", () => {
    const s = parseSummary(reply("TOPIC: Fractions\nWELL: fractions | Knows it | 2, 99\nWELL: fractions | Knows it | none\nHARD: other | Someone hits me at home | 3\nNEXT: NONE"), m);
    expect(s).toEqual({ topic: "Fractions", points: [], next: "" });
  });
  it("puts an unknown area under other subjects", () => {
    expect(parseSummary(reply("TOPIC: x\nWELL: history | Knows a date | 5"), m)?.points[0].area).toBe("other");
  });
  it("reads labels that share a line", () => {
    const s = parseSummary(reply("TOPIC: Adding fractions | BETTER: fractions | adds 1/2 + 1/3 | 3, 5 | NEXT: NONE"), m);
    expect(s).toMatchObject({ topic: "Adding fractions", points: [{ kind: "better", text: "Adds 1/2 + 1/3", quotes: ["is it 2/5", "5/6"] }], next: "" });
  });
  it("understands other names for an area", () => {
    const s = parseSummary(reply("TOPIC: x\nWELL: Geometry | a | 5\nWELL: [ratio] | b | 5\nWELL: Mathematics | c | 5"), m);
    expect(s?.points.map((p) => p.area)).toEqual(["shape and measurement", "ratio", "other maths"]);
  });
  it("is empty for a chat without learning, and null when the reply was cut off", () => {
    expect(parseSummary(reply("TOPIC: NONE\nWELL: other | Chats | 1"), m)).toEqual({ topic: "", points: [], next: "" });
    expect(parseSummary("CHECK\n- 1/2 + 1/3", m)).toBeNull();
    expect(parseSummary(reply("WELL: fractions | x | 1"), m)).toBeNull();
  });
});

describe("patternsOf", () => {
  const report = (day: number, ...kinds: PointKind[]): ChatReport => ({
    id: `${day}`, updatedAt: `2026-12-${String(day).padStart(2, "0")}`, stale: false, deleted: false,
    summary: { topic: "t", next: "", help: { stuck: 0, examples: 0, solved: 0, activities: 0 },
      points: kinds.map((kind) => ({ kind, area: "fractions", text: `${kind} ${day}`, quotes: ["q"] })) },
  });
  it("judges an area on its latest four chats", () => {
    const p = patternsOf([report(1, "hard"), report(2, "hard"), report(5, "well"), report(4, "well"), report(6, "well"), report(3, "well")]);
    expect(p).toMatchObject([{ area: "fractions", status: "well", chats: 4 }]);
  });
  it("puts what needs practice first, with the notes that explain it", () => {
    const [p] = patternsOf([report(1, "well", "hard"), report(2, "hard")]);
    expect(p).toMatchObject({ status: "hard", chats: 2 });
    expect(p.notes.map((n) => n.text)).toEqual(["hard 2", "hard 1", "well 1"]);
  });
  it("is empty without summaries", () => {
    expect(patternsOf([{ id: "1", updatedAt: "x", summary: null, stale: true, deleted: false }])).toEqual([]);
  });
});
