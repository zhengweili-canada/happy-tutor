import "server-only";
import { kv, type Item } from "@/lib/storage/kv";

/** What Happy remembers about a student between chats: one short learning note. */
export interface StudentMemory {
  text: string;
  enabled: boolean;
  /** Messages up to this time are already reflected in the note. */
  seenAt: string;
  /** When someone last edited, cleared or switched the note. Chats started earlier stop using their copy. */
  resetAt: string;
}

const EMPTY: StudentMemory = { text: "", enabled: true, seenAt: "", resetAt: "" };
const SK = "MEMORY";

export async function getMemory(userId: string): Promise<StudentMemory> {
  const item = await (await kv()).get<Item & StudentMemory>(`USER#${userId}`, SK);
  return item ? { text: item.text, enabled: item.enabled, seenAt: item.seenAt, resetAt: item.resetAt } : EMPTY;
}

export async function saveMemory(userId: string, memory: StudentMemory): Promise<void> {
  await (await kv()).put({ pk: `USER#${userId}`, sk: SK, ...memory });
}
