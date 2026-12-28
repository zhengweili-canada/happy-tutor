"use client";

import { useContext } from "react";
import type { UiMessage } from "@/lib/chat-types";
import { fileEmoji } from "./icons";
import { Sun } from "./Logo";
import { FileUrlContext, Markdown } from "./Markdown";

export function AssistantRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Sun className="mt-0.5 h-8 w-8 shrink-0" />
      <div className="over-scene-box min-w-0 flex-1 pt-1">{children}</div>
    </div>
  );
}

export function MessageBubble({ message }: { message: UiMessage }) {
  const fileUrl = useContext(FileUrlContext);
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1.5">
        {!!message.attachments?.length && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {message.attachments.map((a) => (
              <a
                key={a.docId}
                href={fileUrl(a.docId)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-64 items-center gap-1.5 rounded-xl border border-sun-200 bg-card px-3 py-1.5 text-sm hover:bg-sun-50"
              >
                <span>{fileEmoji(a.kind)}</span>
                <span className="truncate">{a.name}</span>
              </a>
            ))}
          </div>
        )}
        {message.text.trim() && (
          <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-sun-100 px-4 py-2.5">
            {message.text}
          </div>
        )}
      </div>
    );
  }
  return (
    <AssistantRow>
      <Markdown text={message.text} sources={message.sources} />
      {!!message.sources?.length && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {message.sources.map((s) => (
            <a
              key={s.n}
              href={fileUrl(s.docId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-72 items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs text-ink-soft shadow-sm ring-1 ring-sun-100 hover:ring-sun-300"
            >
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-sun-100 px-1 text-[0.65rem] font-bold text-chip">
                {s.n}
              </span>
              <span className="truncate">{s.name}</span>
              {s.page && <span className="shrink-0">p.{s.page}</span>}
            </a>
          ))}
        </div>
      )}
    </AssistantRow>
  );
}
