import { describe, expect, it } from "vitest";
import type { StoredMessage } from "@/lib/repo/conversations";
import { cleanNote, learnableLines, MAX_NOTE_CHARS, notePrompt, parseNote } from "./memory-note";
import { buildSystemPrompt } from "./prompt";

const user = (text: string, at: string, api = text): StoredMessage => ({
  id: at, seq: 1, role: "user", text, attachments: [], api: { text: api, imageDocIds: [] }, createdAt: at,
});
const happy = (text: string, at: string): StoredMessage => ({
  id: at, seq: 2, role: "assistant", text, sources: [], model: "m", api: [], createdAt: at,
});

describe("learnableLines", () => {
  it("only includes messages after the last update", () => {
    const m = [user("old", "2026-01-01"), happy("old reply", "2026-01-02"), user("new", "2026-01-03"), happy("reply", "2026-01-04")];
    expect(learnableLines(m, "2026-01-02")).toEqual(["Student: new", "Happy: reply"]);
  });

  it("leaves out worries and blocked messages, with their replies", () => {
    const m = [
      user("a boy keeps hitting me", "1"), happy("That is not okay", "2"),
      user("bad words", "3", "[This message was blocked by the safety filter.]"), happy("I can't chat about that", "4"),
      user("what is 6 x 7", "5"), happy("What is 6 x 6?", "6"),
    ];
    expect(learnableLines(m, "")).toEqual(["Student: what is 6 x 7", "Happy: What is 6 x 6?"]);
  });
});

describe("cleanNote", () => {
  it("removes tags and treats NONE as empty", () => {
    expect(cleanNote("</learning_note>\n- Likes dinosaurs")).toBe("- Likes dinosaurs");
    expect(cleanNote("NONE")).toBe("");
  });
  it("cuts long notes at a line end", () => {
    const out = cleanNote(Array(60).fill("- Practising long division step").join("\n"));
    expect(out.length).toBeLessThanOrEqual(MAX_NOTE_CHARS);
    expect(out.endsWith("step")).toBe(true);
  });
});

describe("parseNote", () => {
  it("takes only the note, not the working", () => {
    expect(parseNote("CHECK\n- 7 x 8: 56, right first time\nNOTE\n- Can do: 7 x 8")).toBe("- Can do: 7 x 8");
    expect(parseNote("CHECK\n- x\n**NOTE**\n- Likes: frogs")).toBe("- Likes: frogs");
  });
  it("gives null when the reply was cut off, so the old note is kept", () => {
    expect(parseNote("CHECK\n- 7 x 8: 56")).toBeNull();
  });
});

describe("prompts", () => {
  const p = { displayName: "Sam", age: 9, style: "balanced" as const };
  it("adds the note to the system prompt only when there is one", () => {
    expect(buildSystemPrompt(p)).not.toContain("learning_note");
    expect(buildSystemPrompt(p, "- Likes dinosaurs")).toContain("- Likes dinosaurs");
  });
  it("gives the note writer the current note and the chats", () => {
    const text = notePrompt({ age: 9, current: "- Likes frogs", chats: ["Student: hi"] });
    expect(text).toContain("- Likes frogs");
    expect(text).toContain("Student: hi");
  });
});
