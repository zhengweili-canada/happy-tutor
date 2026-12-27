"use client";

import type { UiDocument } from "@/lib/chat-types";
import { Dialog } from "./Dialog";
import { FileList } from "./FileList";

/** The files the parent added. The student can open them and ask about them, but not change them. */
export function LibraryDialog(props: { documents: UiDocument[]; onClose: () => void; onAsk: (doc: UiDocument) => void }) {
  return (
    <Dialog title="My library" onClose={props.onClose} wide>
      <p className="text-sm text-ink-soft">
        Your grown-up adds these files, and Happy uses them in all your chats. To show Happy something yourself, tap 📎 in a
        chat. It&apos;s used in that chat only.
      </p>
      {props.documents.length === 0 ? (
        <p className="py-6 text-center text-ink-soft">No files yet. Ask your grown-up to add your textbook pages or class notes!</p>
      ) : (
        <div className="mt-4">
          <FileList
            files={props.documents}
            url={(id) => `/api/documents/${id}/file`}
            action={(d) =>
              d.status === "ready" && (
                <button
                  onClick={() => props.onAsk(d)}
                  className="shrink-0 rounded-full bg-sun-100 px-3 py-1.5 text-sm font-semibold hover:bg-sun-200"
                >
                  Ask about it
                </button>
              )
            }
          />
        </div>
      )}
    </Dialog>
  );
}
