import "server-only";
import { deleteChatFiles } from "@/lib/rag/ingest";
import { deleteConversation } from "@/lib/repo/conversations";

/** Deletes a chat for good, with its messages, its summary and the files that were sent in it. */
export async function eraseChat(userId: string, chatId: string): Promise<void> {
  await deleteChatFiles(userId, chatId);
  await deleteConversation(userId, chatId);
}
