/** Types shared by the chat API and the browser. */

export interface UiAttachment {
  docId: string;
  name: string;
  kind: string;
}

export interface UiSource {
  n: number;
  docId: string;
  name: string;
  page?: number;
}

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachments?: UiAttachment[];
  sources?: UiSource[];
  createdAt: string;
}

export interface UiConversation {
  id: string;
  title: string;
  updatedAt: string;
}

export interface UiDocument {
  id: string;
  name: string;
  kind: "pdf" | "docx" | "text" | "image";
  size: number;
  status: "processing" | "ready" | "error";
  error?: string;
  pages?: number;
  /** Scanned pages that couldn't be read. */
  unread?: number[];
  chunkCount: number;
  createdAt: string;
  /** An answer key. Only ever sent to the parent page. */
  answers?: boolean;
}

/** Newline-delimited JSON events streamed by POST /api/chat. */
export type ChatEvent =
  | { type: "start"; conversation: UiConversation; userMessage: UiMessage }
  | { type: "delta"; text: string }
  /** The reply so far was discarded (e.g. retried on a fallback model). */
  | { type: "reset" }
  | { type: "done"; message: UiMessage; conversation: UiConversation }
  | { type: "error"; error: string }
  /** Keep-alive while the tutor is thinking, so proxies don't drop the connection. */
  | { type: "ping" };
