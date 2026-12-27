"use client";

import { useState } from "react";
import { ActivityFrame, Stepper } from "./activity-frame";

/** A bar model the student can change: give units away, add or remove them, cut them in half, try a value for 1 unit. */
export function BarMover({ rows, unit, onClose }: { rows: Array<{ name: string; units: number }>; unit: string; onClose: () => void }) {
  const start = rows.map((r) => r.units);
  const [units, setUnits] = useState(start);
  const [halved, setHalved] = useState(false);
  const [value, setValue] = useState<number | null>(null);
  const known = Number(/^\$?\s*(\d+)$/.exec(unit)?.[1]) || null;

  const longest = Math.max(...units, ...start.map((n) => (halved ? 2 * n : n)), 1);
  const most = halved ? 40 : 20;
  const count = (n: number) => `${n} ${halved ? "half unit" : "unit"}${n === 1 ? "" : "s"}`;
  const total = units.reduce((a, b) => a + b, 0);
  const worth = (n: number) => (value === null ? "" : ` = ${n * value}`);
  const give = (from: number, to: number) => setUnits((u) => u.map((n, i) => (i === from ? n - 1 : i === to ? n + 1 : n)));
  const touched = halved || value !== null || units.some((n, i) => n !== start[i]);

  function cut() {
    setUnits((u) => u.map((n) => (halved ? n / 2 : n * 2)));
    setHalved(!halved);
    setValue(null);
  }

  return (
    <ActivityFrame
      title="Move the units"
      help="Give units away, or add and remove them. Watch the bars and the total."
      report={
        touched
          ? `I moved the units in the bar model: ${rows.map((r, i) => `${r.name} went from ${start[i] * (halved ? 2 : 1)} to ${count(units[i])}`).join(", ")}. That is ${count(total)} altogether.${value === null ? "" : ` I tried 1 ${halved ? "half unit" : "unit"} = ${value}, so the total is ${total * value}.`}`
          : null
      }
      onReset={() => {
        setUnits(start);
        setHalved(false);
        setValue(null);
      }}
    >
      <div className="space-y-4">
        {rows.map((row, i) => (
          <div key={i}>
            <div className="mb-1" aria-live="polite">
              <b>{row.name}</b>: {count(units[i])}
              <b>{worth(units[i])}</b>
            </div>
            <div aria-hidden className="flex h-9" style={{ width: `${(100 * units[i]) / longest}%` }}>
              {Array.from({ length: units[i] }, (_, k) => (
                <div key={k} className={`min-w-0 flex-1 border border-sun-500 ${k < start[i] * (halved ? 2 : 1) ? "bg-sun-100" : "bg-sun-400"}`} />
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Stepper label={`${row.name}, units`} value={units[i]} shown="" min={0} max={most} onChange={(n) => setUnits((u) => u.map((x, j) => (j === i ? n : x)))} />
              {rows.map(
                (other, j) =>
                  j !== i && (
                    <button
                      key={j}
                      type="button"
                      disabled={units[i] === 0 || units[j] >= most}
                      onClick={() => give(i, j)}
                      className="rounded-full border border-sun-500 px-3 py-1.5 font-semibold hover:bg-sun-50 disabled:opacity-40"
                    >
                      Give 1 to {other.name}
                    </button>
                  ),
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink/10 pt-3">
        <span aria-live="polite">
          Total: <b>{count(total)}</b>
          <b>{worth(total)}</b>
        </span>
        <span className="flex items-center gap-2">
          <span className="text-ink-soft">1 {halved ? "half unit" : "unit"} =</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={9999}
            aria-label="Try a value for 1 unit"
            placeholder={known && !halved ? String(known) : "?"}
            value={value ?? ""}
            onChange={(e) => setValue(e.target.value === "" ? null : Math.min(9999, Math.max(0, Math.round(Number(e.target.value)))))}
            className="h-9 w-20 rounded-lg border border-sun-500 bg-card px-2 text-center text-base font-bold"
          />
        </span>
        <button type="button" onClick={cut} disabled={halved && units.some((n) => n % 2)} className="rounded-full border border-sun-500 px-3 py-1.5 font-semibold hover:bg-sun-50 disabled:opacity-40">
          {halved ? "Join the halves" : "Cut units in half"}
        </button>
        <button type="button" onClick={onClose} className="rounded-full px-3 py-1.5 font-semibold text-ink-soft hover:bg-sun-50">
          Back to the picture
        </button>
      </div>
    </ActivityFrame>
  );
}
