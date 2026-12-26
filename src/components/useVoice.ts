"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isSilent, MAX_SECONDS, SAMPLE_RATE, toPcm16 } from "@/lib/voice";
import { api } from "./api";

interface Session {
  recorder?: MediaRecorder;
  stream?: MediaStream;
  abort: AbortController;
}

export type VoiceState = "idle" | "starting" | "listening" | "writing";

/** Browsers only offer the microphone on https pages and on localhost. */
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && "MediaRecorder" in window;

const NOT_HEARD = "I didn't hear anything. Check the microphone and try again.";

function explain(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError") {
    return "The microphone is blocked. Ask a grown-up to allow it for this page in the browser's settings.";
  }
  if (name === "NotFoundError") return "I can't find a microphone on this device.";
  if (name === "NotReadableError") return "Another app is using the microphone. Close it and try again.";
  if (name === "EncodingError") return NOT_HEARD;
  return err instanceof Error && err.message ? err.message : "That didn't work. Please try again, or type it.";
}

/** Browsers record in different formats; this turns any of them into the one the server takes. */
async function toPcm(recording: Blob): Promise<Uint8Array<ArrayBuffer>> {
  const audio = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await recording.arrayBuffer());
  return toPcm16(Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)));
}

/** Records speech and hands the text to `onText`. Nothing is recorded until start(), or after stop(). */
export function useVoice({ onText, onError }: { onText: (text: string) => void; onError: (message: string) => void }) {
  const [state, setState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const handlers = useRef({ onText, onError });
  useEffect(() => {
    handlers.current = { onText, onError };
  });
  // The recording in progress. Replacing it makes any older one's results be ignored.
  const current = useRef<Session | null>(null);

  const release = useCallback(() => {
    const session = current.current;
    current.current = null;
    if (!session) return;
    session.abort.abort();
    session.stream?.getTracks().forEach((track) => track.stop()); // also turns off the browser's recording light
  }, []);

  /** Throws the recording away. */
  const cancel = useCallback(() => {
    release();
    setState("idle");
  }, [release]);

  useEffect(() => release, [release]);

  const start = useCallback(async () => {
    if (current.current) return;
    const session: Session = { abort: new AbortController() };
    current.current = session;
    const isCurrent = () => current.current === session;
    const fail = (err: unknown) => {
      if (!isCurrent()) return;
      cancel();
      handlers.current.onError(explain(err));
    };

    setState("starting");
    setSeconds(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!isCurrent()) return stream.getTracks().forEach((track) => track.stop());
      session.stream = stream;

      const recorder = new MediaRecorder(stream);
      session.recorder = recorder;
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onerror = () => fail(new Error());
      recorder.onstop = async () => {
        if (!isCurrent()) return;
        stream.getTracks().forEach((track) => track.stop());
        setState("writing");
        try {
          const pcm = await toPcm(new Blob(parts, { type: recorder.mimeType }));
          if (!isCurrent()) return;
          if (isSilent(pcm)) throw new Error(NOT_HEARD);
          const { text } = await api<{ text: string }>("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: pcm,
            signal: session.abort.signal,
          });
          if (!isCurrent()) return;
          if (!text) throw new Error("I couldn't make out any words. Try again a little closer to the microphone.");
          cancel();
          handlers.current.onText(text);
        } catch (err) {
          fail(err);
        }
      };
      recorder.start();
      setState("listening");
    } catch (err) {
      fail(err);
    }
  }, [cancel]);

  /** Ends the recording and turns it into text. */
  const stop = useCallback(() => {
    const recorder = current.current?.recorder;
    if (recorder?.state === "recording") recorder.stop();
  }, []);

  useEffect(() => {
    if (state !== "listening") return;
    const began = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - began) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS) stop();
    }, 250);
    return () => clearInterval(timer);
  }, [state, stop]);

  return { state, seconds, start, stop, cancel };
}
