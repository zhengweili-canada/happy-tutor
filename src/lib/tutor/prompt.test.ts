import { describe, expect, it } from "vitest";
import { ageBandFor } from "@/lib/persona";
import { buildSystemPrompt, buildUserTurn, citedNumbers } from "./prompt";

describe("age bands", () => {
  it.each([
    [4, "early"],
    [6, "early"],
    [7, "primary"],
    [11, "middle"],
    [14, "teen"],
    [17, "senior"],
    [2, "early"],
    [30, "senior"],
  ])("age %i -> %s", (age, band) => {
    expect(ageBandFor(age).id).toBe(band);
  });
});

describe("buildSystemPrompt", () => {
  it("adapts the voice to the student's age and style", () => {
    const young = buildSystemPrompt({ displayName: "Mia", age: 5, style: "playful" });
    const teen = buildSystemPrompt({ displayName: "Sam", age: 16, style: "focused" });
    expect(young).toContain("Name: Mia");
    expect(young).toContain("very young child");
    expect(young).toContain("PLAYFUL");
    expect(teen).toContain("older teenager");
    expect(teen).toContain("FOCUSED");
    expect(teen).not.toContain("very young child");
  });

  it("is deterministic, so it can be cached", () => {
    const p = { displayName: "Mia", age: 8, style: "balanced" as const };
    expect(buildSystemPrompt(p)).toBe(buildSystemPrompt(p));
  });
});

describe("buildUserTurn", () => {
  it("returns the plain message when there is no library context", () => {
    expect(buildUserTurn({ message: "What is 2+2?", excerpts: [], attachedNames: [] })).toBe("What is 2+2?");
  });

  it("wraps excerpts and attachments around the message", () => {
    const turn = buildUserTurn({
      message: "Help with question 1",
      excerpts: [{ n: 1, docName: 'Math "sheet".pdf', page: 2, text: "Q1: 3/4 + 1/8" }],
      attachedNames: ["Math sheet.pdf"],
    });
    expect(turn).toContain('<excerpt n="1" source="Math &quot;sheet&quot;.pdf" page="2">');
    expect(turn).toContain("<attached_files>");
    expect(turn.trim().endsWith("</student_message>")).toBe(true);
  });
});

describe("citedNumbers", () => {
  it("finds citation markers", () => {
    expect([...citedNumbers("Plants need light [1]. Roots drink water [2][3].")]).toEqual([1, 2, 3]);
  });
});
