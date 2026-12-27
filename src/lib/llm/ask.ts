import "server-only";
import { modelRoutes } from "@/lib/config";
import { isNovaModel } from "@/lib/tutor/models";
import { claude } from "./client";
import { askNova } from "./nova";

/** Asks the chat model one question. Null in mock mode, or if it declined. */
export async function askOnce(
  prompt: string,
  opts: { novaMaxTokens: number; reasoning?: "low" | "medium" },
): Promise<string | null> {
  const model = modelRoutes().chat;
  const client = claude(model);
  if (!client) return null; // mock mode
  if (isNovaModel(model)) return askNova(model, prompt, opts.novaMaxTokens, opts.reasoning);
  const res = await client.messages.create({
    model,
    max_tokens: 4000,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: prompt }],
  });
  if (res.stop_reason === "refusal") return null;
  return res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
}
