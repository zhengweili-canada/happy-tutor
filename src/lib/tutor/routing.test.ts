import { describe, expect, it } from "vitest";
import { chatModelFor, type ModelRoutes } from "./routing";

const routes: ModelRoutes = {
  chat: "anthropic.claude-haiku-5-5",
  advanced: "anthropic.claude-sonnet-5",
  fallback: "",
  advancedMinAge: 15,
};

describe("chatModelFor", () => {
  it.each([
    [4, "anthropic.claude-haiku-5-5"],
    [9, "anthropic.claude-haiku-5-5"],
    [14, "anthropic.claude-haiku-5-5"],
    [15, "anthropic.claude-sonnet-5"],
    [18, "anthropic.claude-sonnet-5"],
  ])("age %i -> %s", (age, model) => {
    expect(chatModelFor(age, routes)).toBe(model);
  });

  it("can send everyone to one model", () => {
    expect(chatModelFor(18, { ...routes, advancedMinAge: 19 })).toBe(routes.chat);
    expect(chatModelFor(4, { ...routes, advancedMinAge: 4 })).toBe(routes.advanced);
  });
});
