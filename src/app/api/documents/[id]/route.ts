import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { deleteDocument } from "@/lib/rag/ingest";
import { getDocument } from "@/lib/repo/documents";

type Ctx = { params: Promise<{ id: string }> };

/** Takes back a file that was picked but not sent. Library files are the parent's, and sent ones belong to their chat. */
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  const doc = await getDocument(user.id, id);
  if (!doc?.chatOnly || doc.chatId) throw new HttpError(404, "Document not found.");
  await deleteDocument(user.id, id);
  return NextResponse.json({ ok: true });
});
