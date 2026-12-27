import "server-only";
import { nanoid } from "nanoid";
import { config } from "@/lib/config";
import { kv, type Item } from "@/lib/storage/kv";
import type { Gender, TutorStyle } from "@/lib/persona";

export interface User {
  id: string;
  email: string;
  displayName: string;
  age: number;
  /** Missing on accounts made before sign-up asked for it. */
  gender?: Gender;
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
  const { id, email, displayName, age, gender, style, createdAt } = item;
  return { id, email, displayName, age, gender, style, createdAt };
}

export class EmailTakenError extends Error {}
export class SignupClosedError extends Error {
  constructor() {
    super("New accounts are closed here. If you have an account, please log in.");
  }
}

// With MAX_ACCOUNTS set, every account holds one numbered place. A place can only be
// written once, so sign-ups arriving together can't go over the limit. Accounts made
// while there was no limit hold no place and aren't counted.
const PLACES = "ACCOUNTS";

/** False once every place is taken. */
export async function signupOpen(): Promise<boolean> {
  const max = config().MAX_ACCOUNTS;
  return !max || (await (await kv()).query(PLACES)).length < max;
}

/** Takes a free place and returns its key, or null when there is no limit. */
async function takePlace(userId: string): Promise<{ pk: string; sk: string } | null> {
  const max = config().MAX_ACCOUNTS;
  if (!max) return null;
  const db = await kv();
  for (let n = 1; n <= max; n++) {
    const key = { pk: PLACES, sk: `PLACE#${n}` };
    if (await db.putIfAbsent({ ...key, userId })) return key;
  }
  throw new SignupClosedError();
}

export async function createUser(input: {
  email: string;
  passwordHash: string;
  displayName: string;
  age: number;
  gender: Gender;
  style: TutorStyle;
}): Promise<User> {
  const db = await kv();
  const id = nanoid(16);
  const email = input.email.toLowerCase();
  const place = await takePlace(id);
  // Reserve the email before saving so two sign-ups can't race to the same address.
  const reserved = await db.putIfAbsent({ ...emailKey(email), userId: id });
  if (!reserved) {
    if (place) await db.delete(place.pk, place.sk);
    throw new EmailTakenError("That email is already registered.");
  }
  const item: UserItem = {
    ...userKey(id),
    id,
    email,
    passwordHash: input.passwordHash,
    displayName: input.displayName,
    age: input.age,
    gender: input.gender,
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

/** Every account, oldest first. Only for the parent page. */
export async function listUsers(): Promise<User[]> {
  const items = await (await kv()).listBySk<UserItem>("PROFILE");
  return items.map(toUser).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function updateUser(
  id: string,
  patch: Partial<Pick<User, "displayName" | "age" | "gender" | "style">>,
): Promise<User | null> {
  const db = await kv();
  const item = await db.get<UserItem>(userKey(id).pk, "PROFILE");
  if (!item) return null;
  const next = { ...item, ...patch };
  await db.put(next);
  return toUser(next);
}
