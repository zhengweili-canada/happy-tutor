import type Anthropic from "@anthropic-ai/sdk";
import type { ContentBlock, ImageFormat, Message } from "@aws-sdk/client-bedrock-runtime";

/**
 * Converts the app's stored conversation (Claude Messages API shape) into the
 * Bedrock Converse API shape used by Amazon Nova:
 * - text, images and PDFs carry over; Claude-only blocks (thinking) are dropped,
 * - `system` entries must already be converted to user notes (adaptMessagesForModel),
 * - Converse needs strictly alternating user/assistant turns starting with a user
 *   turn, with no empty turns, so neighbouring turns of the same role are merged.
 */
export function toConverseMessages(messages: Anthropic.MessageParam[]): Message[] {
  const out: Message[] = [];
  let docCount = 0;
  for (const m of messages) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    const blocks: ContentBlock[] = [];
    const parts = typeof m.content === "string" ? [{ type: "text", text: m.content } as const] : m.content;
    for (const b of parts) {
      const block = toConverseBlock(b, () => `document-${++docCount}`);
      if (block) blocks.push(block);
    }
    if (!blocks.length) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = [...(last.content ?? []), ...blocks];
    else out.push({ role: m.role, content: blocks });
  }
  // Converse requires the conversation to start with the student.
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

const IMAGE_FORMATS: Record<string, ImageFormat> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/gif": "gif",
  "image/webp": "webp",
};

export function toConverseBlock(
  b: Anthropic.ContentBlockParam,
  nextDocName: () => string = () => "document",
): ContentBlock | null {
  if (b.type === "text") return b.text.trim() ? { text: b.text } : null;
  if (b.type === "image" && b.source.type === "base64") {
    const format = IMAGE_FORMATS[b.source.media_type];
    return format ? { image: { format, source: { bytes: Buffer.from(b.source.data, "base64") } } } : null;
  }
  if (b.type === "document" && b.source.type === "base64" && b.source.media_type === "application/pdf") {
    return { document: { format: "pdf", name: nextDocName(), source: { bytes: Buffer.from(b.source.data, "base64") } } };
  }
  return null; // thinking, redacted_thinking, tool blocks: not meaningful to Nova
}
