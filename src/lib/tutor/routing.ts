/**
 * Picks which Claude model answers a student, to keep costs down:
 * - the "chat" model (Claude Haiku 5.5 by default) for younger students,
 * - the "advanced" model (Claude Sonnet 5 by default) from `advancedMinAge`
 *   up, where multi-step algebra, calculus and physics need more care.
 * Reading photos and scanned pages always uses the advanced model (see extract.ts):
 * it happens once per upload, and a misread worksheet spoils every later answer.
 */
export interface ModelRoutes {
  chat: string;
  advanced: string;
  /** Tried once if the chosen model declines. Empty disables it. */
  fallback: string;
  /** Students this age or older get the advanced model. */
  advancedMinAge: number;
}

export function chatModelFor(age: number, routes: ModelRoutes): string {
  return age >= routes.advancedMinAge ? routes.advanced : routes.chat;
}
