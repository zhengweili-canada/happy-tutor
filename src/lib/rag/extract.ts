import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { claude } from "@/lib/llm/client";
import { askNovaAboutFile } from "@/lib/llm/nova";
import { isNovaModel } from "@/lib/tutor/models";
import { modelRoutes } from "@/lib/config";
import type { DocKind } from "@/lib/repo/documents";
import type { PageText } from "./chunk";

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // Claude's per-image limit

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

const EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

export const ACCEPTED_EXTENSIONS = Object.keys(EXT_MIME).map((e) => `.${e}`);

/** Works out what kind of file this is from its MIME type, falling back to the extension. */
export function classify(name: string, mime: string): { kind: DocKind; mime: string } | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const m = mime && mime !== "application/octet-stream" ? mime : (EXT_MIME[ext] ?? "");
  if (m === "application/pdf") return { kind: "pdf", mime: m };
  if (m === EXT_MIME.docx) return { kind: "docx", mime: m };
  if ((IMAGE_TYPES as readonly string[]).includes(m)) return { kind: "image", mime: m };
  if (m.startsWith("text/") || ["txt", "md", "markdown", "csv"].includes(ext)) {
    return { kind: "text", mime: m || "text/plain" };
  }
  return null;
}

const TRANSCRIBE_PROMPT = `This file was uploaded by a student to their personal study library.
Transcribe ALL of the text exactly as written, keeping the structure (headings, numbered questions, tables as Markdown).
For each picture, diagram, chart or handwritten work, add a short description in [square brackets] that captures what a tutor would need to know (labels, numbers, what is being shown).
Output only the transcription.`;

/** Uses Claude's vision to read a photo / scan (e.g. a worksheet). */
async function transcribeWithClaude(source: Anthropic.ContentBlockParam): Promise<string> {
  const model = modelRoutes().advanced;
  const client = claude(model);
  if (client && isNovaModel(model)) return askNovaAboutFile(model, source, TRANSCRIBE_PROMPT, 8000);
  if (!client) {
    return "[Mock mode: images and scanned pages are not transcribed. Set LLM_PROVIDER=bedrock to enable.]";
  }
  const response = await client.messages.create({
    // Always the stronger model: done once per upload, and accuracy matters.
    model,
    max_tokens: 16000,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: [source, { type: "text", text: TRANSCRIBE_PROMPT }] }],
  });
  if (response.stop_reason === "refusal") {
    throw new Error("This file could not be read.");
  }
  return response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

export async function extractPages(
  kind: DocKind,
  mime: string,
  bytes: Buffer,
): Promise<{ pages: PageText[]; totalPages?: number }> {
  switch (kind) {
    case "text":
      return { pages: [{ text: bytes.toString("utf8") }] };

    case "docx": {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: bytes });
      return { pages: [{ text: value }] };
    }

    case "pdf": {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { totalPages, text } = await extractText(pdf, { mergePages: false });
      const pages = text.map((t, i) => ({ page: i + 1, text: t }));
      const chars = pages.reduce((n, p) => n + p.text.trim().length, 0);
      // Scanned PDFs have no text layer: let Claude read the pages instead.
      if (chars < 20 * Math.max(1, totalPages)) {
        const transcript = await transcribeWithClaude({
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") },
        });
        return { pages: [{ text: transcript }], totalPages };
      }
      return { pages, totalPages };
    }

    case "image": {
      if (bytes.byteLength > MAX_IMAGE_BYTES) {
        throw new Error("Pictures must be smaller than 5 MB.");
      }
      const transcript = await transcribeWithClaude({
        type: "image",
        source: { type: "base64", media_type: mime as ImageType, data: bytes.toString("base64") },
      });
      return { pages: [{ text: transcript }] };
    }
  }
}
