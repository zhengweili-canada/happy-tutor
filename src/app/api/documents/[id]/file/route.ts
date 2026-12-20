import { requireUser } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { getDocument } from "@/lib/repo/documents";
import { blobs } from "@/lib/storage/blob";

type Ctx = { params: Promise<{ id: string }> };

/** Streams the original file back to its owner. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = await getDocument(user.id, id);
  if (!doc) throw new HttpError(404, "Document not found.");
  const bytes = await blobs().get(doc.blobKey);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
