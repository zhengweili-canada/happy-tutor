import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { listConversations } from "@/lib/repo/conversations";
import { toUiConversation } from "@/lib/tutor/chat";

export const GET = route(async () => {
  const user = await requireUser();
  const conversations = await listConversations(user.id);
  return NextResponse.json({ conversations: conversations.map(toUiConversation) });
});
