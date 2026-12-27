"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ACTIVITY_MARK } from "@/lib/activities";

/**
 * How activities in a reply behave: "wait" while the reply is still arriving, and
 * `tell` to send what the student did to Happy (only in the newest reply).
 */
export const ActivityContext = createContext<{ wait?: boolean; tell?: (text: string) => void }>({});

const small = "rounded-full px-3.5 py-1.5 text-sm font-bold disabled:opacity-40";

/** The box around an activity, with "Start again" and "Show Happy". */
export function ActivityFrame({
  title,
  help,
  report,
  onReset,
  children,
}: {
  title: string;
  help: string;
  /** What the student did so far, in their words. Null before they move anything. */
  report: string | null;
  onReset: () => void;
  children: ReactNode;
}) {
  const { tell } = useContext(ActivityContext);
  return (
    <section aria-label={`Activity: ${title}`} className="my-3 rounded-2xl border-2 border-sun-400 bg-card p-3 text-sm sm:p-4">
      <div className="font-bold">
        <span aria-hidden>{ACTIVITY_MARK} </span>
        {title}
      </div>
      <p className="mt-0.5 mb-3 text-ink-soft">{help}</p>
      {children}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onReset} disabled={!report} className={`${small} hover:bg-sun-50`}>
          Start again
        </button>
        {tell && (
          <button
            type="button"
            onClick={() => report && tell(`${ACTIVITY_MARK} ${report}`)}
            disabled={!report}
            className={`${small} bg-sun-400 text-on-sun hover:bg-sun-300`}
          >
            Show Happy
          </button>
        )}
      </div>
    </section>
  );
}

/** A number with − and + buttons, big enough for small fingers. */
export function Stepper({
  label,
  value,
  shown = String(value),
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  shown?: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const button =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sun-500 bg-card text-lg font-bold hover:bg-sun-50 disabled:opacity-30";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1.5">
      <button type="button" className={button} aria-label={`${label}: less`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output className="min-w-8 text-center font-bold">{shown}</output>
      <button type="button" className={button} aria-label={`${label}: more`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}
