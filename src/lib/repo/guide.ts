import "server-only";
import { kv, type Item } from "@/lib/storage/kv";

const SK = "GUIDE";

/** The parent's note on how Happy should teach one child. The child's own screens never receive it. */
export async function getGuide(userId: string): Promise<string> {
  return (await (await kv()).get<Item & { text: string }>(`USER#${userId}`, SK))?.text ?? "";
}

/** Saves the note and returns it as stored. */
export async function saveGuide(userId: string, input: string): Promise<string> {
  // It must not be able to end its own block in the prompt.
  const text = input.replace(/<\/?\s*parent_note[^>]*>/gi, "").trim();
  await (await kv()).put({ pk: `USER#${userId}`, sk: SK, text, updatedAt: new Date().toISOString() });
  return text;
}
