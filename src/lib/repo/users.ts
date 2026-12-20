import "server-only";
import { nanoid } from "nanoid";
import { kv, type Item } from "@/lib/storage/kv";
import type { TutorStyle } from "@/lib/persona";

export interface User {
  id: string;
  email: string;
  displayName: string;
  age: number;
  style: TutorStyle;
  createdAt: string;
}

interface UserItem extends Item, User {
  passwordHash: string;
}

interface EmailItem extends Item {
  userId: string;
}

const userKey = (id: string) => ({ pk: `USER#${id}`, sk: "PROFILE" });
const emailKey = (email: string) => ({ pk: `EMAIL#${email.toLowerCase()}`, sk: "EMAIL" });

function toUser(item: UserItem): User {
  const { id, email, displayName, age, style, createdAt } = item;
  return { id, email, displayName, age, style, createdAt };
}

export class EmailTakenError extends Error {}

export async function createUser(input: {
  email: string;
  passwordHash: string;
  displayName: string;
  age: number;
  style: TutorStyle;
}): Promise<User> {
  const db = await kv();
  const id = nanoid(16);
  const email = input.email.toLowerCase();
  // Reserve the email first so two sign-ups can't race to the same address.
  const reserved = await db.putIfAbsent({ ...emailKey(email), userId: id });
  if (!reserved) throw new EmailTakenError("That email is already registered.");
  const item: UserItem = {
    ...userKey(id),
    id,
    email,
    passwordHash: input.passwordHash,
    displayName: input.displayName,
    age: input.age,
    style: input.style,
    createdAt: new Date().toISOString(),
  };
  await db.put(item);
  return toUser(item);
}

export async function findUserForLogin(
  email: string,
): Promise<{ user: User; passwordHash: string } | null> {
  const db = await kv();
  const ref = await db.get<EmailItem>(emailKey(email).pk, "EMAIL");
  if (!ref) return null;
  const item = await db.get<UserItem>(userKey(ref.userId).pk, "PROFILE");
  return item ? { user: toUser(item), passwordHash: item.passwordHash } : null;
}

export async function getUser(id: string): Promise<User | null> {
  const db = await kv();
  const item = await db.get<UserItem>(userKey(id).pk, "PROFILE");
  return item ? toUser(item) : null;
}

export async function updateUser(
  id: string,
  patch: Partial<Pick<User, "displayName" | "age" | "style">>,
): Promise<User | null> {
  const db = await kv();
  const item = await db.get<UserItem>(userKey(id).pk, "PROFILE");
  if (!item) return null;
  const next = { ...item, ...patch };
  await db.put(next);
  return toUser(next);
}
