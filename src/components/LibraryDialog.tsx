"use client";

import { useRef, useState } from "react";
import type { UiDocument } from "@/lib/chat-types";
import { api } from "./api";
import { Dialog } from "./Dialog";
import { fileEmoji, TrashIcon } from "./icons";

const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.gif,.webp";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function LibraryDialog(props: {
  documents: UiDocument[];
  onClose: () => void;
  onUpload: (files: File[]) => void;
  onAsk: (doc: UiDocument) => void;
  onChanged: () => Promise<void>;
  uploading: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function remove(doc: UiDocument) {
    if (!confirm(`Remove "${doc.name}" from your library? Happy won't be able to use it any more.`)) return;
    setDeleting(doc.id);
    try {
      await api(`/api/documents/${doc.id}`, { method: "DELETE" });
      await props.onChanged();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <Dialog title="My library" onClose={props.onClose} wide>
      <p className="text-sm text-ink-soft">
        Everything here is private to you. Happy searches these files to give answers that match what
        you're learning in class.
      </p>

      <button
        onClick={() => fileRef.current?.click()}
        className="mt-4 w-full rounded-2xl border-2 border-dashed border-sun-300 bg-sun-50 px-4 py-5 font-semibold hover:bg-sun-100"
      >
        {props.uploading ? "⏳ Reading your files..." : "➕ Add files (PDF, Word, text or pictures)"}
      </button>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          props.onUpload(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <ul className="mt-4 divide-y divide-ink/5">
        {props.documents.length === 0 && (
          <li className="py-6 text-center text-ink-soft">No files yet. Add your first worksheet or notes!</li>
        )}
        {props.documents.map((d) => (
          <li key={d.id} className="flex items-center gap-3 py-3">
            <span className="text-2xl">{fileEmoji(d.kind)}</span>
            <div className="min-w-0 flex-1">
              <a
                href={`/api/documents/${d.id}/file`}
                target="_blank"
                rel="noreferrer"
                className="block truncate font-semibold hover:underline"
              >
                {d.name}
              </a>
              <div className="text-xs text-ink-soft">
                {d.status === "ready" && (
                  <>
                    {d.pages ? `${d.pages} pages · ` : ""}
                    {formatSize(d.size)} · added {new Date(d.createdAt).toLocaleDateString()}
                  </>
                )}
                {d.status === "processing" && "Reading..."}
                {d.status === "error" && <span className="text-red-600">Couldn't read: {d.error}</span>}
              </div>
            </div>
            {d.status === "ready" && (
              <button
                onClick={() => props.onAsk(d)}
                className="shrink-0 rounded-full bg-sun-100 px-3 py-1.5 text-sm font-semibold hover:bg-sun-200"
              >
                Ask about it
              </button>
            )}
            <button
              onClick={() => remove(d)}
              disabled={deleting === d.id}
              className="shrink-0 rounded-lg p-2 text-ink-soft hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              aria-label={`Delete ${d.name}`}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
