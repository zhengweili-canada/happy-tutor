"use client";

import { memo, useContext, useState } from "react";
import {
  afterChanges,
  labelEvery,
  parseActivity,
  recut,
  showNumber,
  tidy,
  type Activity as Model,
  type Fraction,
} from "@/lib/activities";
import { ActivityContext, ActivityFrame, Stepper } from "./activity-frame";

type Of<K extends Model["kind"]> = Extract<Model, { kind: K }>;

/** Draws a ```try block (lib/activities.ts). Memoized so that typing in the chat never disturbs it. */
export const Activity = memo(function Activity({ text }: { text: string }) {
  const { wait } = useContext(ActivityContext);
  const model = parseActivity(text);
  if (wait || !model) {
    return (
      <p className="my-3 rounded-2xl border-2 border-dashed border-sun-400 bg-card p-3 text-sm text-ink-soft">
        {wait ? "Getting something ready for you to try..." : "This activity didn't work. Ask Happy to make it again!"}
      </p>
    );
  }
  switch (model.kind) {
    case "fractions":
      return <Fractions model={model} />;
    case "number line":
      return <NumberLine model={model} />;
    case "ratio":
      return <Ratio model={model} />;
    case "percent":
      return <Percent model={model} />;
  }
});

const MAX_CUT = 6;

function Fractions({ model }: { model: Of<"fractions"> }) {
  const fresh = () => model.fractions.map((f) => ({ shaded: f.n, cut: 1 }));
  const [rows, setRows] = useState(fresh);
  const wholes = Math.max(1, ...model.fractions.map((f) => Math.ceil(f.n / f.d)));
  const change = (i: number, next: Partial<{ shaded: number; cut: number }>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...next } : r)));
  const now = (f: Fraction, i: number) => `${rows[i].shaded}/${f.d * rows[i].cut}`;
  const touched = model.fractions.some((f, i) => rows[i].cut !== 1 || rows[i].shaded !== f.n);

  return (
    <ActivityFrame
      title="Fraction bars"
      help="Tap a piece to shade up to it. Cut the pieces smaller and watch what stays the same."
      report={touched ? `I used the fraction bars: ${model.fractions.map((f, i) => `${f.n}/${f.d} is now ${now(f, i)}`).join(", ")}.` : null}
      onReset={() => setRows(fresh())}
    >
      <div className="space-y-4">
        {model.fractions.map((f, i) => {
          const { shaded, cut } = rows[i];
          const pieces = f.d * cut;
          return (
            <div key={i} role="group" aria-label={`Bar ${i + 1}`}>
              <div className="flex gap-1.5">
                {Array.from({ length: wholes }, (_, w) => (
                  <div key={w} className="flex h-12 min-w-0 flex-1 overflow-hidden rounded-lg border-2 border-sun-500">
                    {Array.from({ length: pieces }, (_, k) => {
                      const place = w * pieces + k + 1;
                      const on = place <= shaded;
                      // Lines between the first pieces stay thick, so the smaller cuts are easy to see.
                      const line = k === 0 ? "" : k % cut === 0 ? "border-l-2" : "border-l border-dashed";
                      return (
                        <button
                          key={k}
                          type="button"
                          aria-label={`Piece ${place}`}
                          aria-pressed={on}
                          onClick={() => change(i, { shaded: place === shaded ? place - 1 : place })}
                          className={`min-w-0 flex-1 border-sun-500 focus-visible:relative focus-visible:z-10 ${line} ${on ? "bg-sun-400" : "bg-card hover:bg-sun-50"}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <span aria-live="polite">
                  <b className="text-lg">{now(f, i)}</b> <span className="text-ink-soft">shaded</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-ink-soft">Cut each piece into</span>
                  <Stepper
                    label={`Bar ${i + 1}, cut each piece into`}
                    value={cut}
                    min={1}
                    max={Math.max(1, Math.min(MAX_CUT, Math.floor(36 / f.d)))}
                    onChange={(to) => change(i, { cut: to, shaded: recut(shaded, cut, to) })}
                  />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </ActivityFrame>
  );
}

function NumberLine({ model }: { model: Of<"number line"> }) {
  const { min, max, step, start, denominator } = model;
  const count = Math.floor(tidy((max - min) / step));
  const first = Math.round((start - min) / step);
  const [at, setAt] = useState(first);
  const valueAt = (i: number) => tidy(min + i * step);
  const show = (i: number) => showNumber(valueAt(i), denominator);
  const place = (i: number) => `${(100 * i) / count}%`;
  const every = labelEvery(count);
  const moved = Math.abs(at - first);
  const way = at > first ? "right" : "left";
  const distance = showNumber(moved * step, denominator);

  return (
    <ActivityFrame
      title="Number line"
      help="Drag the dot along the line, or use the arrow keys."
      report={moved ? `I moved the dot on the number line from ${show(first)} to ${show(at)}.` : null}
      onReset={() => setAt(first)}
    >
      <div className="relative h-24 select-none">
        {/* Inset by half the slider's thumb (globals.css), so the dot sits exactly under the finger. */}
        <div aria-hidden className="absolute inset-x-[18px] inset-y-0">
          <div className="absolute inset-x-0 top-12 h-0.5 bg-ink" />
          {Array.from({ length: count + 1 }, (_, i) => {
            const labelled = i % every === 0;
            return (
              (labelled || count <= 60) && (
                <div key={i} className="absolute top-12" style={{ left: place(i) }}>
                  <div className={`absolute w-0.5 -translate-1/2 ${valueAt(i) === 0 ? "h-6 bg-ink" : labelled ? "h-4 bg-ink" : "h-2 bg-ink-soft"}`} />
                  {labelled && <div className="absolute top-3.5 -translate-x-1/2 text-xs font-semibold whitespace-nowrap sm:text-sm">{show(i)}</div>}
                </div>
              )
            );
          })}
          {moved > 0 && (
            <div
              className="absolute top-3 flex h-6 items-start justify-center rounded-t-lg border-2 border-b-0 border-dashed border-sun-500"
              style={{ left: place(Math.min(at, first)), width: place(moved) }}
            >
              <span className="-mt-3 bg-card px-1 text-xs font-bold whitespace-nowrap">
                {way === "left" && "← "}
                {distance}
                {way === "right" && " →"}
              </span>
            </div>
          )}
          <div className="absolute top-12 h-4 w-4 -translate-1/2 rounded-full border-2 border-sun-500 bg-card" style={{ left: place(first) }} />
        </div>
        <input
          type="range"
          aria-label="Dot on the number line"
          aria-valuetext={show(at)}
          min={0}
          max={count}
          value={at}
          onChange={(e) => setAt(Number(e.target.value))}
          className="activity-range peer absolute inset-x-0 top-6 h-12 w-full"
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-[18px] top-12 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[13px]">
          <div className="absolute h-7 w-7 -translate-1/2 rounded-full border-2 border-card bg-sun-400 shadow-md" style={{ left: place(at) }} />
        </div>
      </div>
      <p aria-live="polite">
        The dot is at <b className="text-lg">{show(at)}</b>
        {moved > 0 && (
          <span className="text-ink-soft">
            , {distance} to the {way} of {show(first)}
          </span>
        )}
      </p>
    </ActivityFrame>
  );
}

const PART_COLORS = ["bg-sun-400", "bg-sun-100", "bg-card"];

function Ratio({ model }: { model: Of<"ratio"> }) {
  const total = model.parts.reduce((n, p) => n + p.count, 0);
  const max = Math.min(10, Math.max(2, Math.floor(80 / total)));
  const [groups, setGroups] = useState(1);
  const amounts = model.parts.map((p) => p.count * groups);
  return (
    <ActivityFrame
      title="Ratio builder"
      help="Add equal groups. The amounts grow, but the ratio stays the same."
      report={groups > 1 ? `I made ${groups} groups with the ratio builder: ${model.parts.map((p, i) => `${amounts[i]} ${p.name}`).join(", ")}.` : null}
      onReset={() => setGroups(1)}
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="font-semibold">Groups</span>
        <Stepper label="Groups" value={groups} min={1} max={max} onChange={setGroups} />
      </div>
      <div className="space-y-3">
        {model.parts.map((p, i) => (
          <div key={i}>
            <div className="mb-1" aria-live="polite">
              <b>{p.name}</b>: <b className="text-lg">{amounts[i]}</b>
              {groups > 1 && <span className="text-ink-soft"> = {groups} groups of {p.count}</span>}
            </div>
            <div aria-hidden className="flex flex-wrap gap-x-3 gap-y-1.5">
              {Array.from({ length: groups }, (_, g) => (
                <div key={g} className="flex flex-wrap gap-0.5">
                  {Array.from({ length: p.count }, (_, k) => (
                    <div key={k} className={`h-4 w-4 rounded-sm border border-sun-500 ${PART_COLORS[i]}`} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3">
        Ratio: <b className="text-lg">{amounts.join(" : ")}</b>
      </p>
    </ActivityFrame>
  );
}

function Percent({ model }: { model: Of<"percent"> }) {
  const { start, money, goals } = model;
  const [changes, setChanges] = useState(() => goals.map(() => 0));
  const [open, setOpen] = useState(false);
  const amounts = afterChanges(start, changes);
  const whole = goals.every((g) => g === null || g % 5 === 0);
  const reach = Math.min(100, Math.max(...goals.map((g) => (g === null ? 50 : Math.ceil(Math.abs(g) / 10) * 10 + 10))));
  // The widest a bar can get, so that bars keep their scale while a slider moves.
  const widest = (1 + reach / 100) ** goals.length;
  const show = (n: number) => `${money ? "$" : ""}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const word = (c: number) => (c === 0 ? "no change" : c > 0 ? `up ${c}%` : `down ${-c}%`);
  const width = (n: number) => `${(100 * n) / (start * widest)}%`;
  const touched = changes.some((c) => c !== 0);

  return (
    <ActivityFrame
      title="Percentage changer"
      help="Move each slider. Guess first: will you end above or below the start? Then show the amounts."
      report={
        touched
          ? `I used the percentage changer: start ${show(start)}, ${changes.map(word).join(", then ")}.${open ? ` It ended at ${show(amounts.at(-1)!)}.` : ""}`
          : null
      }
      onReset={() => {
        setChanges(goals.map(() => 0));
        setOpen(false);
      }}
    >
      <div className="relative space-y-3">
        <div>
          <div className="mb-1">
            <b>Start</b>: <b className="text-lg">{show(start)}</b>
          </div>
          <div className="h-7 rounded-r-md border border-sun-500 bg-sun-400" style={{ width: width(start) }} />
        </div>
        {changes.map((c, i) => (
          <div key={i}>
            <label className="block">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span>
                  <b>{goals.length > 1 ? `Change ${i + 1}` : "Change"}</b>: {word(c)}
                  {open && (
                    <>
                      , now <b className="text-lg">{show(amounts[i])}</b>
                    </>
                  )}
                </span>
                {goals[i] !== null && (
                  <span className="text-ink-soft">
                    {c === goals[i] ? "✓ " : "Goal: "}
                    {word(goals[i]!)}
                  </span>
                )}
              </span>
              <input
                type="range"
                aria-valuetext={word(c)}
                min={-reach}
                max={reach}
                step={whole ? 5 : 1}
                value={c}
                onChange={(e) => setChanges((cs) => cs.map((x, j) => (j === i ? Number(e.target.value) : x)))}
                className="my-1 h-8 w-full cursor-pointer accent-sun-500"
              />
            </label>
            <div className="h-7 rounded-r-md border border-sun-500 bg-sun-100" style={{ width: width(amounts[i]) }} />
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        disabled={!touched}
        aria-expanded={open}
        className="mt-3 rounded-full border border-sun-500 px-3.5 py-1.5 font-bold hover:bg-sun-50 disabled:opacity-40"
      >
        {open ? "Hide the amounts" : "Show the amounts"}
      </button>
    </ActivityFrame>
  );
}
