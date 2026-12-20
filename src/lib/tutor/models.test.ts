import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { adaptMessagesForModel, supportsMidConversationSystem } from "./models";
import { usesInvokeModel } from "./models";

describe("supportsMidConversationSystem", () => {
  it.each([
    ["anthropic.claude-sonnet-5", false],
    ["claude-sonnet-5", false],
    ["anthropic.claude-sonnet-4-6", false],
    ["anthropic.claude-sonnet-5-5", true],
    ["anthropic.claude-opus-5-5", true],
    ["us.anthropic.claude-opus-4-8", true],
    ["claude-haiku-5-5", true],
  ])("%s -> %s", (model, expected) => {
    expect(supportsMidConversationSystem(model)).toBe(expected);
  });
});

describe("adaptMessagesForModel", () => {
  const history: Anthropic.MessageParam[] = [
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello" },
    { role: "user", content: "next" },
    { role: "system", content: "Student is now 15." },
  ];

  it("keeps system messages for models that support them", () => {
    expect(adaptMessagesForModel(history, "anthropic.claude-opus-5-5")).toBe(history);
  });

  it("turns system messages into tagged user notes for Sonnet 5", () => {
    const out = adaptMessagesForModel(history, "anthropic.claude-sonnet-5");
    expect(out.slice(0, 3)).toEqual(history.slice(0, 3));
    expect(out[3]).toEqual({
      role: "user",
      content: [{ type: "text", text: "<settings_update>\nStudent is now 15.\n</settings_update>" }],
    });
  });

  it("is deterministic, so cached prefixes stay identical", () => {
    expect(adaptMessagesForModel(history, "claude-sonnet-5")).toEqual(adaptMessagesForModel(history, "claude-sonnet-5"));
  });
});

describe("usesInvokeModel", () => {
  it("sends inference-profile IDs and ARNs to InvokeModel", () => {
    expect(usesInvokeModel("global.anthropic.claude-haiku-5-5")).toBe(true);
    expect(usesInvokeModel("us.anthropic.claude-haiku-5-5")).toBe(true);
    expect(usesInvokeModel("arn:aws:bedrock:us-east-1:123:inference-profile/x")).toBe(true);
  });
  it("sends plain IDs to Mantle", () => {
    expect(usesInvokeModel("anthropic.claude-sonnet-5")).toBe(false);
    expect(usesInvokeModel("claude-haiku-5-5")).toBe(false);
  });
  it("always uses tagged notes on InvokeModel", () => {
    const msgs = [{ role: "system", content: "Age is now 12." }] as never;
    expect(adaptMessagesForModel(msgs, "global.anthropic.claude-haiku-5-5")[0].role).toBe("user");
    expect(adaptMessagesForModel(msgs, "anthropic.claude-haiku-5-5")[0].role).toBe("system");
  });
});
