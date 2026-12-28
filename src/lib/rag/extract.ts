import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { claude } from "@/lib/llm/client";
import { askNovaAboutFile } from "@/lib/llm/nova";
import { isNovaModel } from "@/lib/tutor/models";
import { modelRoutes } from "@/lib/config";
import type { DocKind } from "@/lib/repo/documents";
import type { PageText } from "./chunk";
import { inTurns, MAX_SCANNED_PAGES, PAGE_PROMPT, pdfPages, readPage } from "./scan";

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

/** Asks the vision model to read one page or photo (e.g. a worksheet). */
async function transcribe(source: Anthropic.ContentBlockParam): Promise<string> {
  const model = modelRoutes().advanced;
  const client = claude(model);
  if (client && isNovaModel(model)) return askNovaAboutFile(model, source, PAGE_PROMPT, 8000);
  if (!client) {
    return "<page>[Mock mode: images and scanned pages are not transcribed. Set LLM_PROVIDER=bedrock to enable.]</page>";
  }
  const response = await client.messages.create({
    // Always the stronger model: done once per upload, and accuracy matters.
    model,
    max_tokens: 16000,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: [source, { type: "text", text: PAGE_PROMPT }] }],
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

/** Reads a scanned PDF page by page. `unread` lists the pages that didn't work. */
async function readScan(bytes: Buffer, totalPages: number): Promise<{ pages: PageText[]; unread: number[] }> {
  if (totalPages > MAX_SCANNED_PAGES) {
    throw new Error(
      `This scan has ${totalPages} pages. I can read up to ${MAX_SCANNED_PAGES} scanned pages in one file, so please split it, for example by chapter.`,
    );
  }
  const numbers = Array.from({ length: totalPages }, (_, i) => i + 1);
  const singles = await pdfPages(bytes, numbers).catch((err) => {
    console.error("Splitting a scan failed", err);
    throw new Error("This scan is locked or damaged. Open it on your computer, print it to a new PDF and add that one.");
  });
  const texts = await inTurns(singles, 6, (page) =>
    readPage(() =>
      transcribe({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: Buffer.from(page).toString("base64") },
      }),
    ),
  );
  const pages = numbers.flatMap((page, i) => (texts[i] === null ? [] : [{ page, text: texts[i] }]));
  if (pages.length === 0) throw new Error("I couldn't read any page of this scan. Clearer scans or photos may help.");
  return { pages, unread: numbers.filter((_, i) => texts[i] === null) };
}

export async function extractPages(
  kind: DocKind,
  mime: string,
  bytes: Buffer,
): Promise<{ pages: PageText[]; totalPages?: number; unread?: number[] }> {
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
      // Scanned PDFs have no text layer: let the vision model read the pages instead.
      if (chars < 20 * Math.max(1, totalPages)) return { ...(await readScan(bytes, totalPages)), totalPages };
      return { pages, totalPages };
    }

    case "image": {
      if (bytes.byteLength > MAX_IMAGE_BYTES) {
        throw new Error("Pictures must be smaller than 5 MB.");
      }
      const text = await readPage(() =>
        transcribe({
          type: "image",
          source: { type: "base64", media_type: mime as ImageType, data: bytes.toString("base64") },
        }),
      );
      if (text === null) throw new Error("I couldn't read this picture. A sharper, brighter photo may help.");
      return { pages: [{ text }] };
    }
  }
}
