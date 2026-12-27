import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseStreamCommand,
  type ContentBlock,
} from "@aws-sdk/client-bedrock-runtime";
import { config } from "@/lib/config";
import { toConverseBlock, toConverseMessages } from "./converse-format";

let client: BedrockRuntimeClient | null = null;
const runtime = () => (client ??= new BedrockRuntimeClient({ region: config().AWS_REGION }));

/** Reasoning before answering, which only Nova 2 models have. */
const reasoningFields = (model: string, effort?: "low" | "medium") =>
  effort && /nova-2-/.test(model)
    ? { additionalModelRequestFields: { reasoningConfig: { type: "enabled", maxReasoningEffort: effort } } }
    : {};

/** Stop reasons that mean the model (or a filter) declined to answer. */
const DECLINED = new Set(["guardrail_intervened", "content_filtered"]);

/**
 * Streams one reply from an Amazon Nova model through the Bedrock Converse API.
 * Yields text deltas; returns the full text and whether the model declined.
 */
export async function* streamNova(opts: {
  model: string;
  system: string;
  messages: Anthropic.MessageParam[];
  maxTokens: number;
  /** Let the model reason before answering (Nova 2 only; slower, but it checks maths properly). */
  reasoning?: "low" | "medium";
}): AsyncGenerator<string, { text: string; refused: boolean }> {
  const out = await runtime().send(
    new ConverseStreamCommand({
      modelId: opts.model,
      system: [{ text: opts.system }],
      messages: toConverseMessages(opts.messages),
      inferenceConfig: { maxTokens: opts.maxTokens },
      ...reasoningFields(opts.model, opts.reasoning),
    }),
  );
  let text = "";
  let stopReason = "";
  for await (const event of out.stream ?? []) {
    const delta = event.contentBlockDelta?.delta?.text;
    if (delta) {
      text += delta;
      yield delta;
    }
    if (event.messageStop?.stopReason) stopReason = event.messageStop.stopReason;
  }
  return { text, refused: DECLINED.has(stopReason) };
}

/** One non-streaming text request. */
export async function askNova(
  model: string,
  prompt: string,
  maxTokens: number,
  reasoning?: "low" | "medium",
): Promise<string> {
  const out = await runtime().send(
    new ConverseCommand({
      modelId: model,
      messages: [{ role: "user", content: [{ text: prompt }] }],
      inferenceConfig: { maxTokens },
      ...reasoningFields(model, reasoning),
    }),
  );
  return (out.output?.message?.content ?? []).map((b) => b.text ?? "").join("");
}

/** One non-streaming request with a single file (photo or PDF) plus an instruction. */
export async function askNovaAboutFile(
  model: string,
  source: Anthropic.ContentBlockParam,
  prompt: string,
  maxTokens: number,
): Promise<string> {
  const file = toConverseBlock(source);
  const content: ContentBlock[] = file ? [file, { text: prompt }] : [{ text: prompt }];
  const out = await runtime().send(
    new ConverseCommand({
      modelId: model,
      messages: [{ role: "user", content }],
      inferenceConfig: { maxTokens },
    }),
  );
  return (out.output?.message?.content ?? []).map((b) => b.text ?? "").join("");
}
