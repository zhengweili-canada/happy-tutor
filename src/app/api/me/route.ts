import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { updateUser } from "@/lib/repo/users";
import { GENDER_IDS, MAX_AGE, MIN_AGE } from "@/lib/persona";

export const GET = route(async () => NextResponse.json({ user: await requireUser() }));

const Patch = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  age: z.coerce.number().int().min(MIN_AGE).max(MAX_AGE).optional(),
  gender: z.enum(GENDER_IDS).optional(),
  style: z.enum(["playful", "balanced", "focused"]).optional(),
});

/** Updates the tutor settings. Open chats pick up the change on their next message. */
export const PATCH = route(async (req: Request) => {
  const user = await requireUser();
  const patch = Patch.parse(await req.json());
  return NextResponse.json({ user: await updateUser(user.id, patch) });
});
