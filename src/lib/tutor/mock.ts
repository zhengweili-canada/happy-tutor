import { ageBandFor } from "@/lib/persona";
import type { Excerpt, PersonaInput } from "./prompt";

/**
 * Offline stand-in for Claude (LLM_PROVIDER=mock). It shows the whole
 * pipeline working - persona, retrieval, citations, streaming - without
 * calling a model.
 */
export function mockReply(p: PersonaInput, message: string, excerpts: Excerpt[], model?: string): string {
  const band = ageBandFor(p.age);
  const young = band.id === "early" || band.id === "primary";
  const greeting = young ? `Hi ${p.displayName}! 🌟` : `Hi ${p.displayName}.`;
  const lines = [
    `${greeting} *(This is the offline demo tutor - set \`LLM_PROVIDER=bedrock\` to talk to the real Happy.)*`,
    "",
    `You said: "${message.trim().slice(0, 140) || "(just a file)"}"`,
    "",
    `I'm talking the way I would with a **${band.label.toLowerCase()}**, in a **${p.style}** style.`,
  ];
  if (model) lines.push("", `With a real model, \`${model}\` would answer this.`);
  if (excerpts.length) {
    lines.push("", "Here's what I found in your library:");
    for (const e of excerpts.slice(0, 3)) {
      const snippet = e.text.replace(/\s+/g, " ").slice(0, 120);
      lines.push(`- "${snippet}..." [${e.n}]`);
    }
  } else {
    lines.push("", "I didn't find anything about that in your library yet. You can add files with the 📎 button.");
  }
  lines.push("", young ? "What do you think we should try first? 🤔" : "What part would you like to start with?");
  return lines.join("\n");
}

/** Splits text into small pieces to imitate token streaming. */
export function* mockTokens(text: string): Generator<string> {
  const parts = text.match(/\S+\s*|\s+/g) ?? [];
  for (const p of parts) yield p;
}
