import { requireUser } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { getDocument } from "@/lib/repo/documents";
import { fileResponse } from "@/lib/rag/file-response";

type Ctx = { params: Promise<{ id: string }> };

/** Streams the original file back to its owner. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = await getDocument(user.id, id);
  // Answer keys are for the parent and Happy only.
  if (!doc || doc.answers) throw new HttpError(404, "Document not found.");
  return fileResponse(doc);
});
