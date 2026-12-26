/** Shared by the microphone button and the server: the audio format and small text helpers. */

/** Speech is sent as raw 16-bit mono PCM, the format Amazon Transcribe prefers. */
export const SAMPLE_RATE = 16_000;
export const BYTES_PER_SECOND = SAMPLE_RATE * 2;
/** Recording stops by itself here, which also caps what one recording can cost. */
export const MAX_SECONDS = 60;
/** A little over MAX_SECONDS, because the recorder never stops at exactly the limit. */
export const MAX_AUDIO_BYTES = (MAX_SECONDS + 5) * BYTES_PER_SECOND;

/** Mixes the channels (each -1 to 1) down to one and converts them to little-endian 16-bit PCM. */
export function toPcm16(channels: Float32Array[]): Uint8Array<ArrayBuffer> {
  const length = channels[0]?.length ?? 0;
  const view = new DataView(new ArrayBuffer(length * 2));
  for (let i = 0; i < length; i++) {
    let sum = 0;
    for (const channel of channels) sum += channel[i];
    const sample = Math.max(-1, Math.min(1, sum / channels.length));
    view.setInt16(i * 2, Math.round(sample * 32767), true);
  }
  return new Uint8Array(view.buffer);
}

/** True for a recording with nothing to transcribe: under 0.3 seconds, or no sound at all. */
export function isSilent(pcm: Uint8Array): boolean {
  if (pcm.byteLength < BYTES_PER_SECOND * 0.3) return true;
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  for (let i = 0; i + 1 < pcm.byteLength; i += 2) {
    if (Math.abs(view.getInt16(i, true)) > 300) return false; // about 1% of full volume
  }
  return true;
}

/** Adds spoken words after whatever is already typed in the message box. */
export function appendSpeech(draft: string, speech: string): string {
  const words = speech.trim();
  if (!words) return draft;
  return draft === "" || /\s$/.test(draft) ? draft + words : `${draft} ${words}`;
}
