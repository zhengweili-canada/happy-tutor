import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { parentLogout } from "@/lib/parent-auth";

export const POST = route(async () => {
  await parentLogout();
  return NextResponse.json({ ok: true });
});
