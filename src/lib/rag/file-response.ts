import "server-only";
import type { DocumentMeta } from "@/lib/repo/documents";
import { blobs } from "@/lib/storage/blob";

/** The original file, for the child or the parent. Check who is asking before calling this. */
export async function fileResponse(doc: DocumentMeta): Promise<Response> {
  const bytes = await blobs().get(doc.blobKey);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
