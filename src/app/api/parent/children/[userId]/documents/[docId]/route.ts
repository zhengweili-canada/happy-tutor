import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/http";
import { requireParent } from "@/lib/parent-auth";
import { fileResponse } from "@/lib/rag/file-response";
import { deleteDocument } from "@/lib/rag/ingest";
import { getDocument } from "@/lib/repo/documents";

type Ctx = { params: Promise<{ userId: string; docId: string }> };

/** Opens a file of this child: from the library, an answer key, or one they sent in a chat. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  await requireParent();
  const { userId, docId } = await ctx.params;
  const doc = await getDocument(userId, docId);
  if (!doc) throw new HttpError(404, "That file isn't there any more.");
  return fileResponse(doc);
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  await requireParent();
  const { userId, docId } = await ctx.params;
  await deleteDocument(userId, docId);
  return NextResponse.json({ ok: true });
});
