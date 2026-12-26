"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { UiDocument } from "@/lib/chat-types";
import { appendSpeech, MAX_SECONDS } from "@/lib/voice";
import { canRecord, useVoice } from "./useVoice";
import { ClipIcon, fileEmoji, MicIcon, SendIcon, StopIcon, XIcon } from "./icons";

export interface PendingFile {
  key: string;
  name: string;
  status: "uploading" | "ready" | "error";
  doc?: UiDocument;
  error?: string;
}

const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.gif,.webp";

export function Composer(props: {
  value: string;
  onChange: Dispatch<SetStateAction<string>>;
  pending: PendingFile[];
  busy: boolean;
  /** Show the microphone button. */
  voice: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onFiles: (files: File[]) => void;
  onRemove: (key: string) => void;
}) {
  const { value, onChange, pending, busy } = props;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploading = pending.some((f) => f.status === "uploading");
  const hasReady = pending.some((f) => f.status === "ready");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const voice = useVoice({
    onText: (text) => {
      // Added to the message box, not sent, so the student can check it first.
      onChange((draft) => appendSpeech(draft, text));
      textRef.current?.focus();
    },
    onError: setVoiceNote,
  });
  const speaking = voice.state !== "idle";
  const canSend = !busy && !uploading && !speaking && (value.trim().length > 0 || hasReady);

  // Grow the textarea with its content, up to a limit.
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  function submit() {
    if (canSend) props.onSend(value);
  }

  function toggleVoice() {
    setVoiceNote(null);
    if (voice.state === "listening") voice.stop();
    else if (canRecord()) voice.start();
    else {
      // Plain-http pages (npm run home on a tablet) get no microphone, but the keyboard has its own.
      textRef.current?.focus();
      setVoiceNote("To talk to Happy here, tap the microphone on your keyboard.");
    }
  }

  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape" && speaking) voice.cancel();
      }}
      className="rounded-3xl border border-ink/10 bg-card p-2 shadow-sm focus-within:border-sun-300 focus-within:ring-4 focus-within:ring-sun-100"
    >
      {pending.length > 0 && (
        <div className="flex flex-wrap gap-2 px-2 pt-1 pb-2">
          {pending.map((f) => (
            <div
              key={f.key}
              title={f.error}
              className={`inline-flex max-w-64 items-center gap-2 rounded-xl border px-3 py-1.5 text-sm ${
                f.status === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-sun-200 bg-sun-50"
              }`}
            >
              <span>{f.status === "uploading" ? "⏳" : f.status === "error" ? "⚠️" : fileEmoji(f.doc?.kind ?? "")}</span>
              <span className="truncate">
                {f.name}
                {f.status === "uploading" && <span className="text-ink-soft"> · reading...</span>}
                {f.status === "error" && <span> · {f.error}</span>}
              </span>
              {f.status !== "uploading" && (
                <button
                  onClick={() => props.onRemove(f.key)}
                  className="rounded-full p-0.5 hover:bg-ink/5"
                  aria-label={`Remove ${f.name}`}
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div role="status">
        {speaking ? (
          <div className="flex items-center gap-2 px-3 pt-1 pb-2 text-sm text-ink-soft">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-600 motion-reduce:animate-none" />
            {voice.state === "starting" && "Getting the microphone ready..."}
            {voice.state === "listening" && "Listening! Tap again to stop."}
            {voice.state === "writing" && "Writing down what you said..."}
            {voice.state === "listening" && (
              <span aria-hidden className="ml-auto whitespace-nowrap tabular-nums">
                {voice.seconds < MAX_SECONDS - 10 ? `${voice.seconds}s` : `${Math.max(0, MAX_SECONDS - voice.seconds)}s left`}
              </span>
            )}
            <button
              type="button"
              onClick={voice.cancel}
              className={`rounded-full px-2 py-1 font-semibold hover:bg-sun-100 hover:text-ink ${voice.state === "listening" ? "" : "ml-auto"}`}
            >
              Cancel
            </button>
          </div>
        ) : (
          voiceNote && <p className="px-3 pt-1 pb-2 text-sm text-ink-soft">{voiceNote}</p>
        )}
      </div>

      <div className="flex items-end gap-1">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded-full p-2.5 text-ink-soft hover:bg-sun-100 hover:text-ink"
          aria-label="Add files"
          title="Add worksheets, notes or photos"
        >
          <ClipIcon />
        </button>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            props.onFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <textarea
          ref={textRef}
          rows={1}
          value={value}
          onChange={(e) => {
            setVoiceNote(null);
            onChange(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files);
            if (files.length) {
              e.preventDefault();
              props.onFiles(files);
            }
          }}
          placeholder="Ask Happy anything..."
          className="max-h-56 min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 text-base outline-none placeholder:text-placeholder"
          maxLength={8000}
          aria-label="Message"
        />
        {props.voice && (
          <button
            type="button"
            onClick={toggleVoice}
            disabled={voice.state === "starting" || voice.state === "writing"}
            aria-pressed={voice.state === "listening"}
            className={`rounded-full p-2.5 disabled:opacity-40 ${
              voice.state === "listening" ? "bg-red-600 text-cream" : "text-ink-soft hover:bg-sun-100 hover:text-ink"
            }`}
            aria-label={voice.state === "listening" ? "Stop and write down what I said" : "Speak your message"}
            title={voice.state === "listening" ? "Stop and write it down" : "Speak instead of typing"}
          >
            <MicIcon />
          </button>
        )}
        {busy ? (
          <button
            type="button"
            onClick={props.onStop}
            className="rounded-full bg-ink p-2.5 text-on-ink hover:bg-ink-hover"
            aria-label="Stop"
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            className="rounded-full bg-sun-400 p-2.5 text-on-sun hover:bg-sun-300 disabled:bg-ink/10 disabled:text-ink/30"
            aria-label="Send"
          >
            <SendIcon />
          </button>
        )}
      </div>
    </div>
  );
}
