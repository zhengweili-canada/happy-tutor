import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { config } from "@/lib/config";
import { HttpError, route } from "@/lib/http";
import { limitChat } from "@/lib/limits";
import { runTurn } from "@/lib/tutor/chat";
import type { ChatEvent } from "@/lib/chat-types";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = z.object({
  conversationId: z.string().max(40).optional(),
  message: z.string().max(8000).default(""),
  attachmentIds: z.array(z.string().max(40)).max(5).default([]),
});

/**
 * Sends a student message and streams the tutor's reply as NDJSON
 * (one ChatEvent per line). Validation errors are returned as normal JSON
 * errors before streaming starts.
 */
export const POST = route(async (req: Request) => {
  const user = await requireUser();
  const body = Body.parse(await req.json());
  await limitChat(user.id);
  const turn = runTurn({ user, ...body });

  // Pull the first event eagerly so input errors become proper HTTP errors.
  const first = await turn.next();
  const encoder = new TextEncoder();
  const line = (e: ChatEvent) => encoder.encode(`${JSON.stringify(e)}\n`);

  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: ChatEvent) => {
        if (!open) return;
        try {
          controller.enqueue(line(e));
        } catch {
          open = false;
        }
      };
      // Load balancers and CloudFront close idle connections after 30-60s;
      // the model can think silently for a while before its first word.
      const keepAlive = setInterval(() => send({ type: "ping" }), 10_000);
      try {
        if (!first.done) send(first.value);
        // If the browser disconnects (Stop button, closed tab) we keep going,
        // so the finished reply is still saved to the conversation.
        for await (const event of turn) send(event);
      } catch (err) {
        console.error("chat turn failed", err);
        let error =
          err instanceof HttpError ? err.message : "Oops, I couldn't answer just now. Please try again.";
        // Outside production, show the real cause to make setup problems obvious.
        if (!(err instanceof HttpError) && config().NODE_ENV !== "production") {
          error += ` (dev details: ${err instanceof Error ? err.message : String(err)})`;
        }
        send({ type: "error", error });
      } finally {
        clearInterval(keepAlive);
        if (open) controller.close();
      }
    },
    cancel() {
      open = false;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
});
