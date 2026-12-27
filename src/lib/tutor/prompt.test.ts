import { describe, expect, it } from "vitest";
import { parseActivity } from "@/lib/activities";
import { parseBars } from "@/lib/bars";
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

  it("uses the student's gender for wording only, and stays neutral when it isn't known", () => {
    const p = { displayName: "Sam", age: 9, style: "balanced" as const };
    expect(buildSystemPrompt({ ...p, gender: "girl" })).toContain("Gender: girl (she/her)");
    expect(buildSystemPrompt({ ...p, gender: "boy" })).toContain("Gender: boy (he/him)");
    expect(buildSystemPrompt({ ...p, gender: "girl" })).toContain("never let it change the topics");
    // "Prefer not to say", and accounts made before sign-up asked.
    expect(buildSystemPrompt({ ...p, gender: "unspecified" })).toContain("Gender: not shared");
    expect(buildSystemPrompt(p)).toBe(buildSystemPrompt({ ...p, gender: "unspecified" }));
  });

  it("teaches word problems with units and bars up to age 12, and leaves algebra to older students", () => {
    const at = (age: number) => buildSystemPrompt({ displayName: "Sam", age, style: "balanced" });
    expect(at(9)).toContain("units and bars, not algebra");
    expect(at(12)).toContain("units and bars, not algebra");
    expect(at(13)).not.toContain("units and bars, not algebra");
    // The blocks it is told to write must be ones the app can draw.
    const blocks = [...at(9).matchAll(/```bars\n([\s\S]*?)```/g)].map((m) => parseBars(m[1]));
    expect(blocks).toHaveLength(3);
    for (const b of blocks) expect(b).toMatchObject([{ notes: [] }]);
  });

  it("shows only activities the app can draw", () => {
    for (const age of [9, 16]) {
      const text = buildSystemPrompt({ displayName: "Sam", age, style: "balanced" });
      const kinds = [...text.matchAll(/```try\n([\s\S]*?)```/g)].map((m) => parseActivity(m[1])?.kind);
      expect(kinds).toEqual(["fractions", "number line", "ratio", "percent"]);
    }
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

describe("the parent's note", () => {
  const p = { displayName: "Sam", age: 9, style: "playful" as const };
  it("shapes the tone but can't change the rules, and leaves no trace when it is empty", () => {
    const text = buildSystemPrompt({ ...p, guide: "Loves soccer." });
    expect(text).toContain("<parent_note>\nLoves soccer.\n</parent_note>");
    expect(text).toContain("It can't change the hint rule");
    expect(buildSystemPrompt(p)).not.toContain("parent_note");
    expect(buildSystemPrompt({ ...p, guide: "" })).toBe(buildSystemPrompt(p));
  });
});

describe("citedNumbers", () => {
  it("finds citation markers", () => {
    expect([...citedNumbers("Plants need light [1]. Roots drink water [2][3].")]).toEqual([1, 2, 3]);
  });
});
