import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { config, speechProvider } from "@/lib/config";
import { HttpError, route } from "@/lib/http";
import { limitVoice } from "@/lib/limits";
import { transcribe } from "@/lib/transcribe";
import { MAX_AUDIO_BYTES } from "@/lib/voice";

export const runtime = "nodejs";
export const maxDuration = 60;

const tooLong = () => new HttpError(413, "That was a long one! Try saying it in shorter parts.");

/** Turns one recording (raw PCM, see lib/voice.ts) into text for the message box. Nothing is saved. */
export const POST = route(async (req: Request) => {
  const user = await requireUser();
  if (speechProvider() === "off") throw new HttpError(404, "The microphone isn't set up here.");
  if (Number(req.headers.get("content-length")) > MAX_AUDIO_BYTES) throw tooLong();
  const audio = new Uint8Array(await req.arrayBuffer());
  if (audio.byteLength > MAX_AUDIO_BYTES) throw tooLong();
  if (audio.byteLength === 0 || audio.byteLength % 2) throw new HttpError(400, "That recording didn't work. Please try again.");
  await limitVoice(user.id);
  try {
    return NextResponse.json({ text: await transcribe(audio) });
  } catch (err) {
    console.error("transcription failed", err);
    let message = "I couldn't hear that just now. Please try again, or type it.";
    // Outside production, show the real cause to make setup problems obvious.
    if (config().NODE_ENV !== "production") message += ` (dev details: ${err instanceof Error ? err.message : String(err)})`;
    throw new HttpError(502, message);
  }
});
