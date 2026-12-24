import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, startSession, verifyPassword } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { limitLogin } from "@/lib/limits";
import { findUserForLogin } from "@/lib/repo/users";

const Body = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

// Compared against when the email is unknown, so both failures take as long.
let dummyHash: Promise<string> | null = null;

export const POST = route(async (req: Request) => {
  const { email, password } = Body.parse(await req.json());
  await limitLogin(req, email);
  const found = await findUserForLogin(email);
  const ok = await verifyPassword(password, found?.passwordHash ?? (await (dummyHash ??= hashPassword("not-a-real-password"))));
  if (!found || !ok) throw new HttpError(401, "That email and password don't match.");
  await startSession(found.user.id);
  return NextResponse.json({ user: found.user });
});
