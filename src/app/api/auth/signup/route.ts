import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, startSession } from "@/lib/auth";
import { HttpError, route } from "@/lib/http";
import { limitSignup } from "@/lib/limits";
import { createUser, EmailTakenError, SignupClosedError, signupOpen } from "@/lib/repo/users";
import { GENDER_IDS, MAX_AGE, MIN_AGE } from "@/lib/persona";

const Body = z.object({
  email: z.string().trim().email("Please enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  displayName: z.string().trim().min(1, "Please enter a name").max(40),
  age: z.coerce.number().int().min(MIN_AGE).max(MAX_AGE),
  gender: z.enum(GENDER_IDS, "Please choose one"),
  style: z.enum(["playful", "balanced", "focused"]).default("balanced"),
});

export const POST = route(async (req: Request) => {
  const body = Body.parse(await req.json());
  await limitSignup(req);
  try {
    // Checked here too, so a closed sign-up doesn't spend time on password hashing.
    if (!(await signupOpen())) throw new SignupClosedError();
    const user = await createUser({ ...body, passwordHash: await hashPassword(body.password) });
    await startSession(user.id);
    return NextResponse.json({ user });
  } catch (err) {
    if (err instanceof SignupClosedError) throw new HttpError(403, err.message);
    if (err instanceof EmailTakenError) throw new HttpError(409, err.message);
    throw err;
  }
});
