import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AnthropicBedrock, AnthropicBedrockMantle } from "@anthropic-ai/bedrock-sdk";
import { config } from "@/lib/config";
import { usesInvokeModel } from "@/lib/tutor/models";

/** The part of the SDK surface we use; every client below exposes it identically. */
export type ClaudeClient = { messages: Pick<Anthropic["messages"], "create" | "stream"> };

let direct: ClaudeClient | null = null;
let mantle: ClaudeClient | null = null;
let runtime: ClaudeClient | null = null;

/**
 * Claude client for the configured provider and model:
 * - bedrock:   Claude on Amazon Bedrock, through the endpoint the model is served on:
 *              InvokeModel for inference-profile IDs (global.anthropic.claude-haiku-5-5),
 *              the Mantle Messages endpoint for plain IDs (anthropic.claude-sonnet-5).
 *              Both use the standard AWS credential chain (IAM role in production).
 * - anthropic: the Claude API directly (`ant auth login` or ANTHROPIC_API_KEY).
 * Returns null in mock mode. (Amazon Nova models use lib/llm/nova.ts instead.)
 */
export function claude(model?: string): ClaudeClient | null {
  const c = config();
  if (c.LLM_PROVIDER === "mock") return null;
  if (c.LLM_PROVIDER === "anthropic") return (direct ??= new Anthropic());
  if (model && usesInvokeModel(model)) return (runtime ??= new AnthropicBedrock({ awsRegion: c.AWS_REGION }));
  return (mantle ??= new AnthropicBedrockMantle({ awsRegion: c.AWS_REGION }));
}
