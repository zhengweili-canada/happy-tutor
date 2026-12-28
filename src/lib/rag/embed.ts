import "server-only";
import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { config } from "@/lib/config";
import { hashEmbedding } from "./vector";

let bedrock: BedrockRuntimeClient | null = null;

async function titanEmbed(text: string): Promise<Float32Array> {
  const c = config();
  // A whole book is hundreds of requests. When AWS says "too many", slow down and carry on instead of losing the upload.
  bedrock ??= new BedrockRuntimeClient({ region: c.AWS_REGION, retryMode: "adaptive", maxAttempts: 10 });
  const out = await bedrock.send(
    new InvokeModelCommand({
      modelId: c.BEDROCK_EMBEDDING_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        inputText: text.slice(0, 40_000), // Titan v2 accepts up to 8k tokens
        dimensions: c.EMBEDDING_DIMENSIONS,
        normalize: true,
      }),
    }),
  );
  const json = JSON.parse(new TextDecoder().decode(out.body)) as { embedding: number[] };
  return Float32Array.from(json.embedding);
}

/** Embeds one piece of text with the configured provider. Vectors are unit length. */
export async function embed(text: string): Promise<Float32Array> {
  return config().EMBEDDINGS_PROVIDER === "bedrock" ? titanEmbed(text) : hashEmbedding(text);
}

/** Embeds many texts with bounded concurrency to stay under Bedrock rate limits. */
export async function embedMany(texts: string[], concurrency = 6): Promise<Float32Array[]> {
  const out = new Array<Float32Array>(texts.length);
  let next = 0;
  async function worker() {
    while (next < texts.length) {
      const i = next++;
      out[i] = await embed(texts[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, texts.length) }, worker));
  return out;
}
