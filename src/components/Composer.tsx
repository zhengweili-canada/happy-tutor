"use client";

import { useEffect, useRef } from "react";
import type { UiDocument } from "@/lib/chat-types";
import { ClipIcon, fileEmoji, SendIcon, StopIcon, XIcon } from "./icons";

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
  onChange: (v: string) => void;
  pending: PendingFile[];
  busy: boolean;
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
  const canSend = !busy && !uploading && (value.trim().length > 0 || hasReady);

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

  return (
    <div className="rounded-3xl border border-ink/10 bg-card p-2 shadow-sm focus-within:border-sun-300 focus-within:ring-4 focus-within:ring-sun-100">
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
          onChange={(e) => onChange(e.target.value)}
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
