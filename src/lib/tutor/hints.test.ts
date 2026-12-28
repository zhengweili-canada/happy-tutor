import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { aboutGiving, hintReminder, hintStage, soundsStuck } from "./hints";

const chat = (...said: string[]): Anthropic.MessageParam[] =>
  said.flatMap((content, i) => [
    { role: "user" as const, content },
    ...(i < said.length - 1 ? [{ role: "assistant" as const, content: "A hint!" }] : []),
  ]);

describe("hintStage", () => {
  it("moves from hints to an example to solving it together", () => {
    expect(hintStage(chat("What is 23 x 4?"))).toBe("first");
    expect(hintStage(chat("What is 23 x 4?", "I don't know"))).toBe("follow-up");
    expect(hintStage(chat("What is 23 x 4?", "I don't know", "still stuck"))).toBe("example");
    expect(hintStage(chat("What is 23 x 4?", "idk", "still stuck", "I really can't do it"))).toBe("solve");
  });

  it("starts over once the student tries something", () => {
    expect(hintStage(chat("What is 23 x 4?", "idk", "still stuck", "is it 92?"))).toBe("follow-up");
  });

  it("doesn't start over because the student played with an activity", () => {
    const moved = "🧩 I moved the dot on the number line from 2 to 5.";
    expect(hintStage(chat("What is 2 + 3?", "idk", moved))).toBe("follow-up");
    expect(hintStage(chat("What is 2 + 3?", "idk", moved, "still stuck"))).toBe("example");
  });

  it("doesn't reward just asking for the answer", () => {
    expect(hintStage(chat("23 x 4?", "just tell me", "just tell me", "just tell me"))).toBe("follow-up");
  });

  it("reads the student's words, not library passages", () => {
    const wrapped = "<library_excerpts>\nI'm stuck, no idea\n</library_excerpts>\n\n<student_message>\nis it 92?\n</student_message>";
    expect(hintStage(chat("23 x 4?", wrapped, wrapped, wrapped))).toBe("follow-up");
  });

  it("ignores settings notes", () => {
    const msgs = [...chat("What is 23 x 4?"), { role: "system", content: "Age is now 12." }] as Anthropic.MessageParam[];
    expect(hintStage(msgs)).toBe("first");
  });
});

describe("soundsStuck", () => {
  it.each(["I don't know", "i dont get it", "I’m still stuck", "no idea", "idk", "please I tried, I really can't do it"])(
    "%s",
    (t) => expect(soundsStuck(t)).toBe(true),
  );
  it.each(["is it 7/8?", "just tell me the answer", "x = 3", "What is 23 x 4?"])("not: %s", (t) =>
    expect(soundsStuck(t)).toBe(false),
  );
});

describe("aboutGiving", () => {
  it("notices when someone gives some away, also later in the chat", () => {
    expect(aboutGiving(chat("Tom gives Ben 12 stickers and then they have the same number."))).toBe(true);
    expect(aboutGiving(chat("Kim gave Lee 15 cards. How many at first?", "I don't get it"))).toBe(true);
    expect(hintReminder(chat("Tom gives Ben 12 stickers."))).toContain("don't talk about the gap");
  });
  it("stays out of other problems", () => {
    expect(aboutGiving(chat("What is 3/4 + 1/6?"))).toBe(false);
    expect(aboutGiving(chat("A shop sold 2/5 of its pens."))).toBe(false);
    expect(hintReminder(chat("23 x 4?"))).not.toContain("gap");
  });
});

describe("hintReminder", () => {
  it("only tells the tutor to give the answer in the last stage", () => {
    expect(hintReminder(chat("23 x 4?"))).toContain("Don't state the answer");
    expect(hintReminder(chat("23 x 4 is 92, right?"))).toContain("already gives their own answer");
    expect(hintReminder(chat("23 x 4?", "idk", "idk", "idk"))).toContain("clearly give the final answer");
  });
});
