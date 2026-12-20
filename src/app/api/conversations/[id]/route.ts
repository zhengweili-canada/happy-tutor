import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import {
  deleteConversation,
  getConversation,
  listMessages,
  saveConversation,
} from "@/lib/repo/conversations";
import { toUiConversation, toUiMessage } from "@/lib/tutor/chat";
import type { UiMessage } from "@/lib/chat-types";

type Ctx = { params: Promise<{ id: string }> };

async function load(ctx: Ctx) {
  const user = await requireUser();
  const { id } = await ctx.params;
  const conv = await getConversation(user.id, id);
  if (!conv) throw new HttpError(404, "Chat not found.");
  return { user, conv };
}

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const { conv } = await load(ctx);
  const messages = (await listMessages(conv.id))
    .map(toUiMessage)
    .filter((m): m is UiMessage => m !== null);
  return NextResponse.json({ conversation: toUiConversation(conv), messages });
});

const Patch = z.object({ title: z.string().trim().min(1).max(80) });

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const { user, conv } = await load(ctx);
  conv.title = Patch.parse(await req.json()).title;
  await saveConversation(user.id, conv);
  return NextResponse.json({ conversation: toUiConversation(conv) });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const { user, conv } = await load(ctx);
  await deleteConversation(user.id, conv.id);
  return NextResponse.json({ ok: true });
});
