import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, route } from "@/lib/http";
import { requireParent } from "@/lib/parent-auth";
import { saveGuide } from "@/lib/repo/guide";
import { getUser } from "@/lib/repo/users";
import { MAX_GUIDE_CHARS } from "@/lib/summary-types";

type Ctx = { params: Promise<{ userId: string }> };

const Patch = z.object({ guide: z.string().max(MAX_GUIDE_CHARS) });

/** Changes how Happy teaches this child. Open chats pick it up on their next message. */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  await requireParent();
  const { userId } = await ctx.params;
  const { guide } = Patch.parse(await req.json());
  if (!(await getUser(userId))) throw new HttpError(404, "That child's account isn't there.");
  return NextResponse.json({ guide: await saveGuide(userId, guide) });
});
