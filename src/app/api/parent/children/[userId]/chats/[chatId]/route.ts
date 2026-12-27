import { NextResponse } from "next/server";
import type { UiMessage } from "@/lib/chat-types";
import { HttpError, route } from "@/lib/http";
import { requireParent } from "@/lib/parent-auth";
import { getConversation, listMessages } from "@/lib/repo/conversations";
import { toUiConversation, toUiMessage } from "@/lib/tutor/chat";
import { eraseChat } from "@/lib/tutor/erase";

type Ctx = { params: Promise<{ userId: string; chatId: string }> };

async function load(ctx: Ctx) {
  await requireParent();
  const { userId, chatId } = await ctx.params;
  // Looked up under this child, so a chat ID alone opens nothing.
  const conv = await getConversation(userId, chatId, { hidden: true });
  if (!conv) throw new HttpError(404, "That chat isn't there any more.");
  return { userId, conv };
}

/** One whole chat, word for word, including one the child deleted. */
export const GET = route(async (_req: Request, ctx: Ctx) => {
  const { conv } = await load(ctx);
  const messages = (await listMessages(conv.id)).map(toUiMessage).filter((m): m is UiMessage => m !== null);
  return NextResponse.json({ conversation: toUiConversation(conv), messages });
});

/** Deletes it for good, for the child too. */
export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  const { userId, conv } = await load(ctx);
  await eraseChat(userId, conv.id);
  return NextResponse.json({ ok: true });
});
