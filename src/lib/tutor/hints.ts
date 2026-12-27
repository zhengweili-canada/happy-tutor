import type Anthropic from "@anthropic-ai/sdk";
import { ACTIVITY_MARK } from "@/lib/activities";

/**
 * Amazon Nova doesn't reliably keep track of "hint first, then an example, then
 * solve it together" by itself: it either solves everything or hints forever.
 * So the app works out where the student is and sends Nova one matching
 * instruction after their newest message. It goes with the request only and is
 * never stored. (Claude follows the rule in the system prompt without this.)
 */
export type HintStage = "first" | "follow-up" | "example" | "solve";

const FENCE = "```try";

const STUCK =
  /\b(i(['’]?m| am)? (still |really |so |just )*(stuck|confused|lost)|still (stuck|confused|lost)|(do not|don['’]?t|dont) (really |still )?(know|get it|get this|understand)|(can['’]?t|cannot|cant) (do|get|figure|solve|work)|no (idea|clue)|idk|this is too hard|it['’]?s too hard|help me please)\b/i;

export const soundsStuck = (text: string) => STUCK.test(text);

/** What the student typed, without the library passages wrapped around it. */
function studentText(m: Anthropic.MessageParam): string {
  const text =
    typeof m.content === "string"
      ? m.content
      : m.content.map((b) => (b.type === "text" ? b.text : "")).join("\n");
  return /<student_message>\n?([\s\S]*?)\n?<\/student_message>/.exec(text)?.[1] ?? text;
}

export function hintStage(messages: Anthropic.MessageParam[]): HintStage {
  const said = messages.filter((m) => m.role === "user").map(studentText);
  if (said.length <= 1) return "first";
  const showsActivity = (text: string) => text.trimStart().startsWith(ACTIVITY_MARK);
  if (showsActivity(said[said.length - 1])) return "follow-up";
  // Playing with an activity in between doesn't mean they aren't stuck any more.
  const words = said.filter((text) => !showsActivity(text));
  let stuck = 0;
  for (let i = words.length - 1; i >= 0 && soundsStuck(words[i]); i--) stuck++;
  return stuck >= 3 ? "solve" : stuck === 2 ? "example" : "follow-up";
}

const FIRST_HINT =
  "If this is a practice question (a sum, equation, word problem or worksheet question): give one hint or the first step, ask one question, then stop. Don't state the answer or solve the rest, and don't use the answer as a number in your hint (for 42 ÷ 6, never ask \"what is 6 x 7?\"; ask how they could count up in 6s). If they want something explained, explain it fully.";

const NO_FALSE_STARTS =
  "Work it all out and check the answer against the story before you write. Show only the clean, correct steps, never a false start or a \"wait, that's not right\". If your instructions say units, not algebra, then use no letters for unknown amounts.";

const STAGE_NOTE: Record<HintStage, string> = {
  first: FIRST_HINT,
  "follow-up": `Look at the student's newest message.
- If it contains an answer to the question they asked at the start: work out the correct answer yourself first and compare. The right answer can be the same as a number in the question. If theirs is right, begin with "Yes, that's right!", confirm the answer and praise them, even if they skipped your hint. If it's wrong, begin with "Not quite yet" (not "Yes" or "you're on the right track") and give one hint, without the answer.
- If it starts with ${ACTIVITY_MARK}, it says what they did in an activity: say what is right or interesting about it, connect it to their question and ask the next small question.
- If it answers your last hint question: tell them whether that step is right, then ask for the next step.
- If they're stuck or want you to just tell them: give one new, easier hint, without the answer.
- If it's a new question: ${FIRST_HINT}`,
  example: `The student is still stuck after your hints, so don't repeat them. Work through a SIMILAR problem with different, easy numbers from start to finish. Keep the same kind of story, pick numbers that give a whole-number answer, and check that every step is correct. If your instructions already work through an Ann and Bob example of the same type, use that story and its numbers instead of making one up. ${NO_FALSE_STARTS} Then ask them to try the same steps on their own problem.`,
  solve: `The student has tried hard and is still stuck. It's time to solve THEIR problem together: show each step of their own problem, do every sum including the last one, clearly give the final answer, and tell them it's fine to find this tricky. Don't hold the answer back and don't ask them to finish it. ${NO_FALSE_STARTS} Then ask them to explain one of the steps back to you. Don't make up a new problem unless they ask for one.`,
};

export function hintReminder(messages: Anthropic.MessageParam[]): string {
  return `<tutor_reminder>
This note is from the Happy Tutor app, not the student. Don't mention it.
${STAGE_NOTE[hintStage(messages)]}
Write a short chat message with no headings. If they ask what something is, why it works or whether it is true, or want to see or move something, and it is about fractions, counting along a line, negative numbers, decimals, rounding, ratios or percentages, include one ${FENCE} block as your instructions say. Never use one for shapes, area, angles or graphs. If the student seems upset or unsafe, comfort them first and forget the lesson.
</tutor_reminder>`;
}
