import "server-only";
import { ApplyGuardrailCommand, BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { config } from "@/lib/config";

let client: BedrockRuntimeClient | null = null;

/**
 * Checks a student's message with an Amazon Bedrock Guardrail, if one is
 * configured. Returns the guardrail's kid-friendly reply when it intervenes.
 */
export async function checkInput(text: string): Promise<{ blocked: false } | { blocked: true; reply: string }> {
  const c = config();
  if (!c.BEDROCK_GUARDRAIL_ID) return { blocked: false };
  client ??= new BedrockRuntimeClient({ region: c.AWS_REGION });
  const out = await client.send(
    new ApplyGuardrailCommand({
      guardrailIdentifier: c.BEDROCK_GUARDRAIL_ID,
      guardrailVersion: c.BEDROCK_GUARDRAIL_VERSION,
      source: "INPUT",
      content: [{ text: { text } }],
    }),
  );
  if (out.action !== "GUARDRAIL_INTERVENED") return { blocked: false };
  const reply =
    out.outputs?.map((o) => o.text).filter(Boolean).join("\n") ||
    "Let's talk about something else! Is there something you're learning that I can help with? 😊";
  return { blocked: true, reply };
}
