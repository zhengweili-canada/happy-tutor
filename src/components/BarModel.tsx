"use client";

import { useContext, useState } from "react";
import { barLength, movableRows, type BarModel as Model } from "@/lib/bars";
import { ActivityContext } from "./activity-frame";
import { BarMover } from "./BarMover";

/** Draws a bar model: every unit has the same width in every row. Simple ones can be opened as an activity. */
export function BarModel({ model }: { model: Model }) {
  const { wait } = useContext(ActivityContext);
  const [moving, setMoving] = useState(false);
  const movable = movableRows(model);
  if (moving && movable) return <BarMover rows={movable} unit={model.unit} onClose={() => setMoving(false)} />;

  const longest = Math.max(...model.rows.map((r) => barLength(r.parts)));
  const separate = longest <= 20; // more than this (100 units for a percentage) and boxes are too thin
  const showValue = longest <= 8 && model.unit.length <= 5;
  const count = (n: number) => `${n} ${n === 1 ? "unit" : "units"}`;
  const spoken = model.rows
    .map((r) => `${r.name}: ${r.parts.map((p) => (p.units ? `${count(p.units)} ${p.label}`.trim() : p.label)).join(", ")}`)
    .join(". ");

  return (
    <figure className="my-3 rounded-xl border border-ink/10 bg-card p-3 text-sm">
      {model.title && <div className="mb-2 text-xs font-semibold text-ink-soft">{model.title}</div>}
      <div role="img" aria-label={`Bar model${model.title && `, ${model.title}`}. ${spoken}. 1 unit = ${model.unit}`} className="space-y-3">
        {model.rows.map((row, i) => (
          <div key={i}>
            <div className="mb-1 font-semibold">{row.name}</div>
            <div className="flex" style={{ width: `${(100 * barLength(row.parts)) / longest}%` }}>
              {row.parts.map((part, j) => (
                <div key={j} className="min-w-0" style={{ flex: `${part.units ?? 1} 1 0%` }}>
                  {part.units === null ? (
                    <div className="flex h-9 items-center justify-center overflow-hidden border-2 border-dashed border-sun-500 text-xs font-semibold">
                      {part.label}
                    </div>
                  ) : (
                    <>
                      <div className="flex h-9">
                        {Array.from({ length: separate ? part.units : 1 }, (_, k) => (
                          <div
                            key={k}
                            className={`flex min-w-0 flex-1 items-center justify-center border border-sun-500 text-xs font-semibold ${j % 2 ? "bg-card" : "bg-sun-100"}`}
                          >
                            {separate ? showValue && model.unit : count(part.units!)}
                          </div>
                        ))}
                      </div>
                      {part.label && <div className="mt-0.5 text-center text-xs text-ink-soft">{part.label}</div>}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <figcaption className="mt-2 text-xs text-ink-soft">
        1 unit = {model.unit}
        {model.notes.map((n, i) => (
          <div key={i}>{n}</div>
        ))}
      </figcaption>
      {movable && !wait && (
        <button
          type="button"
          onClick={() => setMoving(true)}
          className="mt-2 rounded-full border border-sun-500 px-3.5 py-1.5 font-bold hover:bg-sun-50"
        >
          <span aria-hidden>🧩 </span>Move the units
        </button>
      )}
    </figure>
  );
}
