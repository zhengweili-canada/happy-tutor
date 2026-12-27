import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/http";
import { limitParentLogin } from "@/lib/limits";
import { parentLogin, requireParentPage } from "@/lib/parent-auth";

const Body = z.object({ password: z.string().min(1).max(200) });

export const POST = route(async (req: Request) => {
  requireParentPage();
  const { password } = Body.parse(await req.json());
  await limitParentLogin(req);
  await parentLogin(password);
  return NextResponse.json({ ok: true });
});
