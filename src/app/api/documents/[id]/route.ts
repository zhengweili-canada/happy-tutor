import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { deleteDocument } from "@/lib/rag/ingest";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  await deleteDocument(user.id, id);
  return NextResponse.json({ ok: true });
});
