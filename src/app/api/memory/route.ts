import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import type { StudentMemory } from "@/lib/repo/memory";
import { editMemory, refreshMemory } from "@/lib/tutor/memory";

const toUi = ({ text, enabled }: StudentMemory) => ({ memory: { text, enabled } });

/** The student's learning note, brought up to date with their latest chats first. */
export const GET = route(async () => NextResponse.json(toUi(await refreshMemory(await requireUser()))));

const Patch = z.object({ text: z.string().max(4000).optional(), enabled: z.boolean().optional() });

/** Edits, clears (empty text) or switches the note on or off. */
export const PATCH = route(async (req: Request) => {
  const user = await requireUser();
  return NextResponse.json(toUi(await editMemory(user.id, Patch.parse(await req.json()))));
});
