import "server-only";
import { createHmac } from "node:crypto";
import { config } from "@/lib/config";
import { clientAddress } from "@/lib/client-ip";
import { HttpError } from "@/lib/http";
import { kv } from "@/lib/storage/kv";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface Rule {
  name: string;
  /** Who is being limited. Stored only as a keyed hash (it can be an email or IP). */
  who: string;
  max: number;
  windowSec: number;
  message: string;
}

/**
 * Counts one use in the current time window and throws a 429 once over the limit.
 * The count is a single atomic update, so parallel requests and multiple servers
 * can't slip past it. Counters expire by themselves (DynamoDB TTL).
 */
export async function useOnce(rule: Rule, now = Date.now()): Promise<void> {
  const sec = Math.floor(now / 1000);
  const start = sec - (sec % rule.windowSec);
  const end = start + rule.windowSec;
  const who = createHmac("sha256", config().SESSION_SECRET!).update(`limit:${rule.who}`).digest("base64url").slice(0, 32);
  const count = await (await kv()).increment(`LIMIT#${rule.name}#${who}`, `WINDOW#${start}`, end + HOUR);
  if (count > rule.max) throw new HttpError(429, rule.message, { "Retry-After": String(Math.max(1, end - sec)) });
}

/** Each message costs money: a daily allowance, plus a brake on rapid-fire sending. */
export async function limitChat(userId: string): Promise<void> {
  await useOnce({
    name: "chat-minute", who: userId, max: 15, windowSec: MINUTE,
    message: "Whoa, that's fast! Take a breath and try again in a minute.",
  });
  await useOnce({
    name: "chat-day", who: userId, max: config().DAILY_MESSAGE_LIMIT, windowSec: DAY,
    message: "You've learned so much today! You've used all your messages for now. Come back tomorrow for more.",
  });
}

/** Speech is billed by the second; one recording is at most about a minute (lib/voice.ts). */
export async function limitVoice(userId: string): Promise<void> {
  await useOnce({
    name: "voice-minute", who: userId, max: 10, windowSec: MINUTE,
    message: "Whoa, that's fast! Take a breath and try again in a minute.",
  });
  await useOnce({
    name: "voice-day", who: userId, max: config().DAILY_VOICE_LIMIT, windowSec: DAY,
    message: "You've used the microphone a lot today! You can still type your questions.",
  });
}

/** Uploads are read and indexed by AI models, so they cost money too. */
export async function limitUpload(userId: string): Promise<void> {
  await useOnce({
    name: "upload-day", who: userId, max: config().DAILY_UPLOAD_LIMIT, windowSec: DAY,
    message: "You've added lots of files today! You can add more tomorrow.",
  });
}

/** The same for files a parent adds. Adding one for two children counts twice. */
export async function limitParentUpload(): Promise<void> {
  await useOnce({
    name: "parent-upload-day", who: "parent", max: 100, windowSec: DAY,
    message: "That's all the files for today. You can add more tomorrow.",
  });
}

const addressOf = (req: Request) => clientAddress(req.headers.get("x-forwarded-for"), config().TRUSTED_PROXIES);

export async function limitSignup(req: Request): Promise<void> {
  await useOnce({
    name: "signup-ip", who: addressOf(req), max: config().SIGNUPS_PER_HOUR, windowSec: HOUR,
    message: "Too many new accounts were made from here. Please try again in an hour.",
  });
}

/** Guessing the password of the parent page, which children in the house may try. */
export async function limitParentLogin(req: Request): Promise<void> {
  const message = "Too many tries. Please wait 15 minutes and try again.";
  await useOnce({ name: "parent-ip", who: addressOf(req), max: 10, windowSec: 15 * MINUTE, message });
  await useOnce({ name: "parent-all", who: "parent", max: 40, windowSec: 15 * MINUTE, message });
}

/** Each summary is one small AI call. */
export async function limitSummaries(): Promise<void> {
  await useOnce({
    name: "summary-day", who: "parent", max: 300, windowSec: DAY,
    message: "That's all the summaries for today. The rest can be written tomorrow.",
  });
}

/**
 * Slows down password guessing: tightly for one address trying one account, and
 * more loosely per address (a whole class may share one) and per account
 * (guessing spread over many addresses).
 */
export async function limitLogin(req: Request, email: string): Promise<void> {
  const ip = addressOf(req);
  const account = email.trim().toLowerCase();
  const message = "Too many login tries. Please wait 15 minutes and try again.";
  const windowSec = 15 * MINUTE;
  await useOnce({ name: "login-both", who: `${ip}|${account}`, max: 10, windowSec, message });
  await useOnce({ name: "login-ip", who: ip, max: 100, windowSec, message });
  await useOnce({ name: "login-account", who: account, max: 50, windowSec, message });
}
