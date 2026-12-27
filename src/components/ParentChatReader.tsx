"use client";

import { useEffect, useMemo, useState } from "react";
import type { UiConversation, UiMessage } from "@/lib/chat-types";
import { api } from "./api";
import { Dialog } from "./Dialog";
import { FileUrlContext } from "./Markdown";
import { MessageBubble } from "./Message";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const GAP_MS = 30 * 60 * 1000;

/** One chat, word for word. */
export function ParentChatReader(props: {
  childId: string;
  childName: string;
  chatId: string;
  deleted: boolean;
  onClose: () => void;
  onErased: () => void;
}) {
  const { childId, childName, chatId } = props;
  const url = `/api/parent/children/${childId}/chats/${chatId}`;
  const [chat, setChat] = useState<{ conversation: UiConversation; messages: UiMessage[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const fileUrl = useMemo(() => (docId: string) => `/api/parent/children/${childId}/documents/${docId}`, [childId]);

  useEffect(() => {
    let open = true;
    api<{ conversation: UiConversation; messages: UiMessage[] }>(url)
      .then((data) => open && setChat(data))
      .catch((err: Error) => open && setError(err.message));
    return () => {
      open = false;
    };
  }, [url]);

  async function erase() {
    if (!confirm(`Delete this chat for good? It also disappears for ${childName}, with its summary and the files sent in it. This can't be undone.`)) return;
    setErasing(true);
    setError(null);
    try {
      await api(url, { method: "DELETE" });
      props.onErased();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setErasing(false);
    }
  }

  return (
    <Dialog title={chat?.conversation.title ?? "Chat"} onClose={props.onClose} wide>
      {props.deleted && <p className="mb-4 rounded-xl bg-sun-50 px-4 py-2.5 text-sm">{childName} deleted this chat from their own list.</p>}
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      {!chat && !error && <p role="status" className="text-ink-soft">Opening the chat...</p>}
      {chat && (
        <FileUrlContext value={fileUrl}>
          <div className="space-y-6">
            {chat.messages.map((m, i) => {
              const before = chat.messages[i - 1];
              const newTime = !before || Date.parse(m.createdAt) - Date.parse(before.createdAt) > GAP_MS;
              return (
                <div key={m.id}>
                  {newTime && <time dateTime={m.createdAt} className="mb-3 block text-center text-xs text-ink-soft">{when(m.createdAt)}</time>}
                  <span className="sr-only">{m.role === "user" ? `${childName}:` : "Happy:"}</span>
                  <MessageBubble message={m} />
                </div>
              );
            })}
          </div>
          <div className="mt-8 border-t border-ink/10 pt-4 text-right">
            <button
              onClick={erase}
              disabled={erasing}
              className="rounded-full px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
            >
              {erasing ? "Deleting..." : "Delete for good"}
            </button>
          </div>
        </FileUrlContext>
      )}
    </Dialog>
  );
}
