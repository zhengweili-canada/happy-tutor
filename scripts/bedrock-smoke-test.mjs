// Checks that this AWS account can reach everything Happy Tutor uses on Bedrock, and Amazon Transcribe.
// Usage: node scripts/bedrock-smoke-test.mjs   (uses your normal AWS credentials)
import { AnthropicBedrock, AnthropicBedrockMantle } from "@anthropic-ai/bedrock-sdk";
import { BedrockRuntimeClient, ConverseCommand, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { StartStreamTranscriptionCommand, TranscribeStreamingClient } from "@aws-sdk/client-transcribe-streaming";

const region = process.env.AWS_REGION ?? "us-east-1";
const chatModel = process.env.BEDROCK_CHAT_MODEL_ID ?? "global.amazon.nova-2-lite-v1:0";
const advancedModel = process.env.BEDROCK_ADVANCED_MODEL_ID ?? "global.amazon.nova-2-lite-v1:0";
const fallback = process.env.BEDROCK_FALLBACK_MODEL_ID ?? "";
const embedModel = process.env.BEDROCK_EMBEDDING_MODEL_ID ?? "amazon.titan-embed-text-v2:0";

async function check(name, fn) {
  const t = Date.now();
  try {
    const detail = await fn();
    console.log(`PASS  ${name} (${Date.now() - t} ms) ${detail ?? ""}`);
    return true;
  } catch (err) {
    console.log(`FAIL  ${name}: ${err?.status ?? ""} ${err?.name ?? ""} ${err?.message ?? err}`);
    return false;
  }
}

// Same rule as the app: inference-profile IDs (global., us., ...) use InvokeModel, plain IDs use Mantle.
const viaInvoke = (m) => /^(global|us|us-gov|eu|apac|jp|au|ca)\./.test(m) || m.startsWith("arn:");
const mantle = new AnthropicBedrockMantle({ awsRegion: region });
const invokeClient = new AnthropicBedrock({ awsRegion: region });
const isNova = (m) => /(^|\.)amazon\.nova-/.test(m);
const endpoint = (m) => (isNova(m) ? "Converse" : viaInvoke(m) ? "InvokeModel" : "Mantle");
const converse = new BedrockRuntimeClient({ region });
const ask = (m) => async () => {
  if (isNova(m)) {
    const r = await converse.send(
      new ConverseCommand({
        modelId: m,
        messages: [{ role: "user", content: [{ text: "Reply with exactly: ready" }] }],
        inferenceConfig: { maxTokens: 50 },
      }),
    );
    return `stop=${r.stopReason} text=${JSON.stringify((r.output?.message?.content ?? []).map((b) => b.text ?? "").join(""))}`;
  }
  const r = await (viaInvoke(m) ? invokeClient : mantle).messages.create({
    model: m,
    max_tokens: 2000,
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    messages: [{ role: "user", content: "Reply with exactly: ready" }],
  });
  return `stop=${r.stop_reason} text=${JSON.stringify(r.content.filter((b) => b.type === "text").map((b) => b.text).join(""))}`;
};

const results = [
  await check(`Chat model ${chatModel} (${endpoint(chatModel)}, ${region})`, ask(chatModel)),
  await check(`Advanced model ${advancedModel} (${endpoint(advancedModel)})`, ask(advancedModel)),
  fallback ? await check(`Fallback ${fallback}`, ask(fallback)) : true,
  await check(`Embeddings ${embedModel}`, async () => {
    const rt = new BedrockRuntimeClient({ region });
    const out = await rt.send(
      new InvokeModelCommand({
        modelId: embedModel,
        contentType: "application/json",
        body: JSON.stringify({ inputText: "How do plants make food?", dimensions: 1024, normalize: true }),
      }),
    );
    const { embedding } = JSON.parse(new TextDecoder().decode(out.body));
    return `dims=${embedding.length}`;
  }),
  await check("Speech to text (Amazon Transcribe)", async () => {
    // One second of silence: enough to prove access, with no words expected back.
    const silence = async function* () {
      for (let i = 0; i < 10; i++) yield { AudioEvent: { AudioChunk: new Uint8Array(3200) } };
    };
    const out = await new TranscribeStreamingClient({ region }).send(
      new StartStreamTranscriptionCommand({
        LanguageCode: "en-US",
        MediaEncoding: "pcm",
        MediaSampleRateHertz: 16000,
        AudioStream: silence(),
      }),
    );
    for await (const _ of out.TranscriptResultStream ?? []); // throws if AWS reports a problem
  }),
];
process.exit(results.every(Boolean) ? 0 : 1);
