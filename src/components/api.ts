"use client";

import type { ChatEvent, UiDocument } from "@/lib/chat-types";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Please log in.");
  }
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as T;
}

export const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** File types the app can read (lib/rag/extract.ts). */
export const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.gif,.webp";

export async function uploadDocument(file: File, url = "/api/documents", answers = false): Promise<UiDocument> {
  const form = new FormData();
  form.append("file", file);
  if (answers) form.append("answers", "yes");
  const res = await fetch(url, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (data.document) {
    if (data.document.status === "error") throw new Error(data.document.error ?? "Couldn't read that file.");
    return data.document as UiDocument;
  }
  throw new Error(data.error ?? "Upload failed.");
}

/** POSTs a chat message and calls `onEvent` for every streamed event. */
export async function streamChat(
  body: { conversationId?: string; message: string; attachmentIds: string[] },
  onEvent: (e: ChatEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/chat", { ...jsonInit("POST", body), signal });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) window.location.href = "/login";
    throw new Error(data.error ?? "Something went wrong.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) onEvent(JSON.parse(line) as ChatEvent);
    }
  }
}
