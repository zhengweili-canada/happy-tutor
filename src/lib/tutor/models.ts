import type Anthropic from "@anthropic-ai/sdk";

/** Amazon Nova models (any prefix) are called through the Bedrock Converse API. */
export function isNovaModel(model: string): boolean {
  return /(^|\.)amazon\.nova-/.test(model);
}

/**
 * Bedrock serves Claude on two endpoints. Model IDs with an inference-profile
 * prefix (global., us., eu., ...) or an ARN go to bedrock-runtime InvokeModel;
 * plain IDs (anthropic.claude-sonnet-5) go to the Mantle Messages endpoint.
 * Some models, such as Claude Haiku 5.5 in us-east-1, are only on InvokeModel.
 */
export function usesInvokeModel(model: string): boolean {
  return /^(global|us|us-gov|eu|apac|jp|au|ca)\./.test(model) || model.startsWith("arn:");
}

/**
 * Whether a model accepts `{ role: "system" }` entries inside `messages`
 * (mid-conversation system messages). Claude Sonnet 5 and older models don't.
 * Works for both Claude API IDs (claude-sonnet-5) and Bedrock IDs
 * (anthropic.claude-sonnet-5, us.anthropic.claude-opus-5-5).
 */
export function supportsMidConversationSystem(model: string): boolean {
  return /claude-(opus-5|opus-4-8|fable|mythos|sonnet-5-5|haiku-5-5)/.test(model);
}

/**
 * Stored history keeps settings changes as system messages. For models that
 * can't take those, send each one as a tagged note in a user turn instead.
 * The conversion is deterministic, so the replayed history stays identical
 * from turn to turn and the prompt cache keeps working.
 */
export function adaptMessagesForModel(
  messages: Anthropic.MessageParam[],
  model: string,
): Anthropic.MessageParam[] {
  // InvokeModel takes mid-conversation system messages on fewer models, so
  // always use the tagged-note form there.
  if (supportsMidConversationSystem(model) && !usesInvokeModel(model)) return messages;
  return messages.map((m) => {
    if (m.role !== "system") return m;
    const text = typeof m.content === "string" ? m.content : m.content.map((b) => b.text).join("\n");
    return {
      role: "user",
      content: [{ type: "text", text: `<settings_update>\n${text}\n</settings_update>` }],
    };
  });
}
