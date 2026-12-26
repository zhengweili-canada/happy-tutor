import "server-only";
import {
  StartStreamTranscriptionCommand,
  TranscribeStreamingClient,
  type AudioStream,
} from "@aws-sdk/client-transcribe-streaming";
import { config, speechProvider } from "@/lib/config";
import { SAMPLE_RATE, BYTES_PER_SECOND } from "@/lib/voice";

let client: TranscribeStreamingClient | null = null;

const CHUNK_BYTES = BYTES_PER_SECOND / 10; // 100 ms; AWS asks for 50-200 ms
const TIMEOUT_MS = 45_000;

async function* chunks(pcm: Uint8Array): AsyncGenerator<AudioStream> {
  for (let i = 0; i < pcm.byteLength; i += CHUNK_BYTES) {
    yield { AudioEvent: { AudioChunk: pcm.subarray(i, i + CHUNK_BYTES) } };
  }
}

/** Turns a recording (16 kHz, 16-bit mono PCM) into text. The audio is never saved. */
export async function transcribe(pcm: Uint8Array): Promise<string> {
  if (speechProvider() === "mock") return "This is the demo microphone.";
  client ??= new TranscribeStreamingClient({ region: config().AWS_REGION });
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const out = await client.send(
      new StartStreamTranscriptionCommand({
        LanguageCode: "en-US",
        MediaEncoding: "pcm",
        MediaSampleRateHertz: SAMPLE_RATE,
        AudioStream: chunks(pcm),
      }),
      { abortSignal: abort.signal },
    );
    const parts: string[] = [];
    for await (const event of out.TranscriptResultStream ?? []) {
      for (const result of event.TranscriptEvent?.Transcript?.Results ?? []) {
        const text = result.Alternatives?.[0]?.Transcript;
        if (!result.IsPartial && text) parts.push(text);
      }
    }
    return parts.join(" ").trim();
  } finally {
    clearTimeout(timer);
  }
}
