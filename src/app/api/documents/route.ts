import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { limitUpload } from "@/lib/limits";
import { listLibrary, toUiDocument } from "@/lib/repo/documents";
import { deleteUnsent, ingestUpload } from "@/lib/rag/ingest";

export const runtime = "nodejs";
export const maxDuration = 300;

/** The library the parent filled for this student. */
export const GET = route(async () => {
  const user = await requireUser();
  const docs = await listLibrary(user.id);
  return NextResponse.json({ documents: docs.map(toUiDocument) });
});

/** Upload a file (multipart field "file") to send in a chat. It is only used in that chat. */
export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file was uploaded.");
  await limitUpload(user.id);
  const doc = await ingestUpload(user.id, file, { chatOnly: true });
  await deleteUnsent(user.id);
  return NextResponse.json({ document: toUiDocument(doc) }, { status: doc.status === "error" ? 422 : 200 });
});
