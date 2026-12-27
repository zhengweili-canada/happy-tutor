import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/http";
import { limitParentUpload } from "@/lib/limits";
import { requireParent } from "@/lib/parent-auth";
import { ingestUpload } from "@/lib/rag/ingest";
import { toUiDocument } from "@/lib/repo/documents";
import { getUser } from "@/lib/repo/users";

export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: Promise<{ userId: string }> };

/** Adds a file (multipart "file") to one child's library, or as an answer key with "answers" = "yes". */
export const POST = route(async (req: Request, ctx: Ctx) => {
  await requireParent();
  const { userId } = await ctx.params;
  if (!(await getUser(userId))) throw new HttpError(404, "That child's account isn't there.");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file was uploaded.");
  await limitParentUpload();
  const doc = await ingestUpload(userId, file, form.get("answers") === "yes" ? { answers: true } : {});
  return NextResponse.json({ document: toUiDocument(doc) }, { status: doc.status === "error" ? 422 : 200 });
});
