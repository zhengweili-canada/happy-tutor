import { describe, expect, it } from "vitest";
import { appendSpeech, BYTES_PER_SECOND, isSilent, toPcm16 } from "./voice";

const samples = (pcm: Uint8Array) => {
  const view = new DataView(pcm.buffer);
  return Array.from({ length: pcm.byteLength / 2 }, (_, i) => view.getInt16(i * 2, true));
};

describe("toPcm16", () => {
  it("converts to 16-bit samples and clips sound that is too loud", () => {
    expect(samples(toPcm16([new Float32Array([0, 1, -1, 0.5, 2, -2])]))).toEqual([0, 32767, -32767, 16384, 32767, -32767]);
  });
  it("mixes stereo down to one channel", () => {
    expect(samples(toPcm16([new Float32Array([1, 0.5]), new Float32Array([0, -0.5])]))).toEqual([16384, 0]);
  });
  it("copes with an empty recording", () => {
    expect(toPcm16([]).byteLength).toBe(0);
  });
});

describe("isSilent", () => {
  const tone = (seconds: number, volume: number) =>
    toPcm16([Float32Array.from({ length: (BYTES_PER_SECOND / 2) * seconds }, (_, i) => volume * Math.sin(i / 10))]);
  it("spots silence and accidental taps, but keeps quiet voices", () => {
    expect(isSilent(tone(1, 0))).toBe(true);
    expect(isSilent(tone(0.2, 0.5))).toBe(true);
    expect(isSilent(tone(1, 0.03))).toBe(false);
  });
});

describe("appendSpeech", () => {
  it("adds to what is already typed with one space", () => {
    expect(appendSpeech("", " Hello. ")).toBe("Hello.");
    expect(appendSpeech("My question:", "What is 7 times 8?")).toBe("My question: What is 7 times 8?");
    expect(appendSpeech("My question: ", "What?")).toBe("My question: What?");
    expect(appendSpeech("Typed", "  ")).toBe("Typed");
  });
});
