import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { toConverseMessages } from "./converse-format";
import { isNovaModel } from "@/lib/tutor/models";

describe("toConverseMessages", () => {
  it("drops thinking, keeps text and images, merges same-role turns", () => {
    const msgs = [
      { role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/png", data: Buffer.from("png").toString("base64") } },
        { type: "text", text: "What is this?" },
      ] },
      { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: "A leaf." }] },
      { role: "user", content: [{ type: "text", text: "<settings_update>\nAge is now 12.\n</settings_update>" }] },
      { role: "user", content: "Tell me more" },
    ] as Anthropic.MessageParam[];
    const out = toConverseMessages(msgs);
    expect(out.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(out[0].content?.[0].image?.format).toBe("png");
    expect(out[1].content).toEqual([{ text: "A leaf." }]);
    expect(out[2].content?.map((b) => b.text)).toEqual(["<settings_update>\nAge is now 12.\n</settings_update>", "Tell me more"]);
  });

  it("drops turns that become empty and starts with the student", () => {
    const msgs = [
      { role: "assistant", content: [{ type: "text", text: "Hi!" }] },
      { role: "user", content: "hello" },
      { role: "assistant", content: [{ type: "thinking", thinking: "", signature: "x" }] },
      { role: "user", content: "again" },
    ] as Anthropic.MessageParam[];
    const out = toConverseMessages(msgs);
    expect(out).toHaveLength(1);
    expect(out[0].content?.map((b) => b.text)).toEqual(["hello", "again"]);
  });
});

describe("isNovaModel", () => {
  it("recognises Nova IDs with or without a profile prefix", () => {
    expect(isNovaModel("global.amazon.nova-2-lite-v1:0")).toBe(true);
    expect(isNovaModel("amazon.nova-pro-v1:0")).toBe(true);
    expect(isNovaModel("global.anthropic.claude-haiku-5-5")).toBe(false);
  });
});
