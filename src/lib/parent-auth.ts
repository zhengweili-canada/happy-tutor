import "server-only";
import { createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { cookieSecure, sessionKey, verifyPassword } from "@/lib/auth";
import { config } from "@/lib/config";
import { HttpError } from "@/lib/http";

/**
 * The parent page (/parent) has a password of its own instead of an account, so
 * a child's login never opens it. Its cookie is separate from the student one,
 * and each is refused in place of the other.
 */
const COOKIE = "ht_parent";
const AUDIENCE = "parent";
/** Short, because a child may use the same device next. */
const MAX_AGE_SECONDS = 60 * 60;

export const parentPageOn = () => Boolean(config().PARENT_PASSWORD_HASH) && config().MAX_ACCOUNTS > 0;

/** Changes with the password, so a new password ends old sessions. */
const passwordMark = () => createHash("sha256").update(config().PARENT_PASSWORD_HASH).digest("base64url").slice(0, 16);

export async function parentLogin(password: string): Promise<void> {
  requireParentPage();
  if (!(await verifyPassword(password, config().PARENT_PASSWORD_HASH))) {
    throw new HttpError(403, "That's not the parent password.");
  }
  const token = await new SignJWT({ mark: passwordMark() })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(sessionKey());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: cookieSecure(),
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function parentLogout(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export async function parentSignedIn(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !parentPageOn()) return false;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"], audience: AUDIENCE });
    return payload.mark === passwordMark();
  } catch {
    return false;
  }
}

export function requireParentPage(): void {
  if (!parentPageOn()) throw new HttpError(404, "Not found.");
}

export async function requireParent(): Promise<void> {
  requireParentPage();
  if (!(await parentSignedIn())) throw new HttpError(403, "Please enter the parent password again.");
}
