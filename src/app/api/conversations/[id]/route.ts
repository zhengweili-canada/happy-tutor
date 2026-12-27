import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import {
  getConversation,
  listMessages,
  saveConversation,
} from "@/lib/repo/conversations";
import { parentPageOn } from "@/lib/parent-auth";
import { toUiConversation, toUiMessage } from "@/lib/tutor/chat";
import { eraseChat } from "@/lib/tutor/erase";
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

/** With a parent page, a deleted chat only leaves the child's own list (the app tells them so). */
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const { user, conv } = await load(ctx);
  if (parentPageOn()) await saveConversation(user.id, { ...conv, hiddenAt: new Date().toISOString() });
  else await eraseChat(user.id, conv.id);
  return NextResponse.json({ ok: true });
});
