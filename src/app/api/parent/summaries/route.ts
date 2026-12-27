import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { limitSummaries } from "@/lib/limits";
import { requireParent } from "@/lib/parent-auth";
import { summarizeChat } from "@/lib/tutor/summary";

const Body = z.object({ userId: z.string().min(1).max(40), chatId: z.string().min(1).max(40) });

/** Writes or updates the summary of one chat. */
export const POST = route(async (req: Request) => {
  await requireParent();
  const { userId, chatId } = Body.parse(await req.json());
  await limitSummaries();
  return NextResponse.json({ summary: await summarizeChat(userId, chatId) });
});
