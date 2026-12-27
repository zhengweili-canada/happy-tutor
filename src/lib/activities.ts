/**
 * Hands-on activities in a reply. The tutor only names one and gives its numbers,
 * in a one-line block; the app draws it and does all the arithmetic:
 *
 *   ```try
 *   fractions: 2/3, 3/4
 *   number line: -5 to 5, start 2
 *   ratio: red 3, blue 5
 *   percent: 100, up 10, down 10
 *   ```
 */
export interface Fraction {
  n: number;
  d: number;
}

export type Activity =
  | { kind: "fractions"; fractions: Fraction[] }
  /** `denominator` is set when the steps are fractions such as 1/4. */
  | { kind: "number line"; min: number; max: number; step: number; start: number; denominator?: number }
  | { kind: "ratio"; parts: Array<{ name: string; count: number }> }
  /** Goals are what the student is asked to set, such as 10 and -10. Null when there is none. */
  | { kind: "percent"; start: number; money: boolean; goals: Array<number | null> };

/** Removes rounding dust such as 0.30000000000000004. */
export const tidy = (n: number) => Math.round(n * 1e6) / 1e6 || 0;

const NUMBER = String.raw`-?\d+(?:\.\d+)?(?:\/\d+)?`;

function toNumber(text: string): number {
  const [a, b] = text.split("/");
  return b === undefined ? Number(a) : Number(a) / Number(b);
}

function parseFractions(text: string): Activity | null {
  const fractions = [...text.matchAll(/(?:(\d{1,2})\s+)?(\d{1,2})\s*\/\s*(\d{1,2})/g)].map((m) => ({
    n: Number(m[1] ?? 0) * Number(m[3]) + Number(m[2]),
    d: Number(m[3]),
  }));
  const ok = fractions.length >= 1 && fractions.length <= 3 && fractions.every((f) => f.d >= 1 && f.d <= 24 && f.n <= 3 * f.d);
  return ok ? { kind: "fractions", fractions } : null;
}

const decimals = (text: string) => (/\.(\d+)/.exec(text)?.[1].length ?? 0);

function defaultStep(range: number, places: number): number {
  if (places) return 1 / 10 ** Math.min(places, 2);
  if (range <= 1) return 0.1;
  if (range <= 60) return 1;
  return range <= 300 ? 5 : 10 ** Math.floor(Math.log10(range / 20));
}

function parseNumberLine(text: string): Activity | null {
  const ends = new RegExp(`(${NUMBER})\\s*(?:to|\\.\\.+|–)\\s*(${NUMBER})`, "i").exec(text);
  if (!ends) return null;
  let min = toNumber(ends[1]);
  let max = toNumber(ends[2]);
  const named = (word: string) => new RegExp(`\\b${word}s?(?:\\s*(?:at|of|=|:))?\\s*(${NUMBER})`, "i").exec(text)?.[1];
  const startText = named("start");
  const stepText = named("step");
  const start = startText ? toNumber(startText) : min <= 0 && max >= 0 ? 0 : min;
  const places = Math.max(decimals(ends[1]), decimals(ends[2]), decimals(startText ?? ""));
  const denominator = Number(/\/(\d+)/.exec(stepText ?? startText ?? "")?.[1]) || undefined;
  let step = stepText ? toNumber(stepText) : denominator ? 1 / denominator : defaultStep(max - min, places);
  // The starting point has to be somewhere the point can stop.
  const stops = (s: number) => Math.abs(tidy((start - min) / s) - Math.round((start - min) / s)) < 1e-6;
  if (!stops(step)) step = Number.isInteger(start) && Number.isInteger(min) ? 1 : 1 / 10 ** Math.max(1, places);
  if (max <= min) return null;
  // Tutors sometimes start outside the line they chose: make it longer.
  if (start > max) max = tidy(start + 2 * step);
  if (start < min) min = tidy(start - 2 * step);
  const count = (max - min) / step;
  if (![min, max, step, start].every(Number.isFinite) || step <= 0 || !stops(step)) return null;
  if (Math.abs(min) > 100000 || Math.abs(max) > 100000 || count < 2 || count > 200) return null;
  return { kind: "number line", min, max, step, start, ...(denominator && denominator <= 24 ? { denominator } : {}) };
}

function parseRatio(text: string): Activity | null {
  const parts = text
    .split(/,|\s:\s|\band\b|\bto\b/i)
    .map((p) => ({
      name: p.replace(/[^\p{L}\s'’-]/gu, " ").replace(/\s+/g, " ").trim(),
      count: Number(/\d+/.exec(p)?.[0]),
    }))
    .map((p, i) => ({ ...p, name: p.name.slice(0, 24) || `Part ${i + 1}` }));
  const ok = parts.length >= 2 && parts.length <= 3 && parts.every((p) => p.count >= 1 && p.count <= 20);
  return ok ? { kind: "ratio", parts } : null;
}

function parsePercent(text: string): Activity | null {
  const [first, ...rest] = text.split(",").map((p) => p.trim()).filter(Boolean);
  const start = Number(/\d+(?:\.\d+)?/.exec(first ?? "")?.[0]);
  if (!(start > 0 && start <= 1_000_000)) return null;
  const goals = rest.map((p) => {
    const size = Number(/\d+(?:\.\d+)?/.exec(p)?.[0]);
    return size > 0 && size <= 100 ? (/down|off|less|minus|drop|decrease|discount|cut|lower|-\s*\d/i.test(p) ? -size : size) : null;
  });
  if (goals.length > 3) return null;
  return { kind: "percent", start, money: first.includes("$"), goals: goals.length ? goals : [null] };
}

export function parseActivity(text: string): Activity | null {
  const line = text
    .replace(/−\s?(?=\d)|(?<![\d\s]\s*)–(?=\d)/g, "-")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(", ");
  const m = /^(fraction|number\s*line|ratio|percent)\w*\s*:\s*,?\s*(.+)$/i.exec(line);
  if (!m) return null;
  switch (m[1].toLowerCase()[0]) {
    case "f":
      return parseFractions(m[2]);
    case "n":
      return parseNumberLine(m[2]);
    case "r":
      return parseRatio(m[2]);
    default:
      return parsePercent(m[2]);
  }
}

/**
 * Models sometimes write a block's start or end on the same line as its text. Markdown would then
 * show it as code, or take the rest of the message for part of it.
 */
export function tidyBlocks(text: string): string {
  return text
    .replace(/```try```[ \t]*\n([^\n`]+)/g, "```try\n$1\n```")
    .replace(/```(try|bars)[ \t]+(?=[^\s`])/g, "```$1\n")
    .replace(/([^\s`])[ \t]*(```(?:try|bars)[ \t]*\n)/g, "$1\n$2")
    .replace(/(```(?:try|bars)[ \t]*\n(?:(?!```)[\s\S])*?[^\s`])[ \t]*```(?=\s|$)/g, "$1\n```");
}

/** A number as a child would write it: "0.5", "-3", or "3/4" on a line marked in quarters. */
export function showNumber(value: number, denominator?: number): string {
  const top = denominator ? Math.round(value * denominator) : 0;
  if (denominator && top % denominator) return `${top}/${denominator}`;
  return String(Math.round(value * 100) / 100 || 0);
}

/** How many steps apart the labels on a number line are, so that at most 11 are written. */
export function labelEvery(steps: number): number {
  return [1, 2, 5, 10, 20, 50].find((n) => steps / n <= 10) ?? 100;
}

/** The amount after each percentage change, one on top of the other. */
export function afterChanges(start: number, changes: number[]): number[] {
  let amount = start;
  return changes.map((c) => (amount = tidy(amount * (1 + c / 100))));
}

/** The same fraction with every piece cut into `cut` smaller ones. Rounds down if the pieces don't match. */
export const recut = (shaded: number, from: number, to: number) => Math.floor((shaded * to) / from);

/** Messages the app writes when a student shows Happy what they did in an activity start with this. */
export const ACTIVITY_MARK = "🧩";
