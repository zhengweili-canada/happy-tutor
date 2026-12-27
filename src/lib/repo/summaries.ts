import "server-only";
import { kv, type Item } from "@/lib/storage/kv";
import type { ChatSummary } from "@/lib/summary-types";

export interface StoredSummary extends ChatSummary {
  chatId: string;
  /** The chat's `nextSeq` when this was written. A different one now means newer messages. */
  upTo: number;
}

const PREFIX = "SUMMARY#";

export async function listSummaries(userId: string): Promise<StoredSummary[]> {
  return (await kv()).query<Item & StoredSummary>(`USER#${userId}`, { prefix: PREFIX });
}

/** Removed together with the chat (deleteConversation). */
export async function saveSummary(userId: string, s: StoredSummary): Promise<void> {
  await (await kv()).put({ pk: `USER#${userId}`, sk: `${PREFIX}${s.chatId}`, ...s });
}
