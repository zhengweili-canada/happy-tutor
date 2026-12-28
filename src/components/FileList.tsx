"use client";

import type { UiDocument } from "@/lib/chat-types";
import { pageList } from "@/lib/page-list";
import { fileEmoji } from "./icons";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function FileList(props: {
  files: UiDocument[];
  url: (docId: string) => string;
  /** Shown at the end of a file's row. */
  action: (file: UiDocument) => React.ReactNode;
}) {
  return (
    <ul className="divide-y divide-ink/5">
      {props.files.map((d) => (
        <li key={d.id} className="flex items-center gap-3 py-3">
          <span className="text-2xl">{fileEmoji(d.kind)}</span>
          <div className="min-w-0 flex-1">
            <a href={props.url(d.id)} target="_blank" rel="noreferrer" className="block truncate font-semibold hover:underline">
              {d.name}
            </a>
            <div className="text-xs text-ink-soft">
              {d.status === "ready" && (
                <>
                  {d.answers && <b className="text-sun-700">Answer key · </b>}
                  {d.pages ? `${d.pages} ${d.pages === 1 ? "page" : "pages"} · ` : ""}
                  {formatSize(d.size)} · added <span suppressHydrationWarning>{new Date(d.createdAt).toLocaleDateString()}</span>
                </>
              )}
              {!!d.unread?.length && (
                <span className="block text-red-600">
                  Happy couldn&apos;t read {d.unread.length === 1 ? "page" : "pages"} {pageList(d.unread)}. A clear photo of{" "}
                  {d.unread.length === 1 ? "it" : "them"} may work.
                </span>
              )}
              {d.status === "processing" && "Reading..."}
              {d.status === "error" && <span className="text-red-600">Couldn&apos;t read: {d.error}</span>}
            </div>
          </div>
          {props.action(d)}
        </li>
      ))}
    </ul>
  );
}
