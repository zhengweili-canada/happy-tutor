/** What the parent page shows. Shared by the server and the browser. */

import type { UiDocument } from "@/lib/chat-types";

export const AREAS = {
  "whole numbers": "Whole numbers",
  fractions: "Fractions",
  decimals: "Decimals",
  percentages: "Percentages",
  ratio: "Ratio",
  "negative numbers": "Negative numbers",
  algebra: "Algebra",
  "shape and measurement": "Shape and measurement",
  "data and graphs": "Data and graphs",
  "word problems": "Word problems",
  "other maths": "Other maths",
  english: "English",
  science: "Science",
  other: "Other subjects",
} as const;
export type Area = keyof typeof AREAS;

/** well: right by themselves. better: right after a mistake or help. hard: not solved, or only with the answer shown. */
export type PointKind = "well" | "better" | "hard";

export interface Point {
  kind: PointKind;
  area: Area;
  text: string;
  /** What the student wrote, word for word. */
  quotes: string[];
}

/** Counted by the app from the messages, not judged by the AI. */
export interface HelpUsed {
  stuck: number;
  examples: number;
  solved: number;
  activities: number;
}

export interface ChatSummary {
  /** Empty when the chat wasn't about learning. */
  topic: string;
  points: Point[];
  /** Something to practise next. */
  next: string;
  help: HelpUsed;
}

export interface ChatReport {
  id: string;
  updatedAt: string;
  summary: ChatSummary | null;
  /** The chat went on after its summary was written, or has none yet. */
  stale: boolean;
  /** The child deleted it from their own list. */
  deleted: boolean;
}

export interface ChildReport {
  id: string;
  name: string;
  age: number;
  /** The parent's own note on how Happy should teach this child. */
  guide: string;
  /** Files the parent added, used in all of this child's chats. */
  files: UiDocument[];
  chats: ChatReport[];
}

export interface Pattern {
  area: Area;
  status: PointKind;
  /** How many of the latest chats this is based on. */
  chats: number;
  notes: Array<{ kind: PointKind; text: string; at: string }>;
}

/** Long enough for about ten lines. The model follows a short note better than a long one. */
export const MAX_GUIDE_CHARS = 1500;

const LATEST = 4;

/**
 * What the summaries of one child say together. Each area is judged on its
 * latest few chats, so old trouble stops counting once things go well.
 */
export function patternsOf(chats: ChatReport[]): Pattern[] {
  const byArea = new Map<Area, Array<{ at: string; points: Point[] }>>();
  for (const c of [...chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    for (const area of new Set(c.summary?.points.map((p) => p.area))) {
      const latest = byArea.get(area) ?? [];
      if (latest.length < LATEST) latest.push({ at: c.updatedAt, points: c.summary!.points.filter((p) => p.area === area) });
      byArea.set(area, latest);
    }
  }
  const score = (points: Point[]) =>
    points.some((p) => p.kind === "hard") ? 0 : points.some((p) => p.kind === "better") ? 0.5 : 1;
  const order: PointKind[] = ["hard", "better", "well"];
  return [...byArea]
    .map(([area, latest]): Pattern => {
      const mean = latest.reduce((sum, c) => sum + score(c.points), 0) / latest.length;
      const status = mean > 0.7 ? "well" : mean < 0.35 ? "hard" : "better";
      const notes = latest.flatMap((c) => c.points.map((p) => ({ kind: p.kind, text: p.text, at: c.at })));
      // The notes that explain the verdict first; newest first within each kind.
      notes.sort((a, b) => Number(b.kind === status) - Number(a.kind === status));
      return { area, status, chats: latest.length, notes: notes.slice(0, 3) };
    })
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.chats - a.chats);
}
