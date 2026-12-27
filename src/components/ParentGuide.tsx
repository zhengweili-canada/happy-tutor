"use client";

import { useState } from "react";
import { MAX_GUIDE_CHARS, type ChildReport } from "@/lib/summary-types";
import { api, jsonInit } from "./api";

const EXAMPLE = `Gets discouraged quickly, so praise effort before correcting.
Loves soccer and Minecraft.
Use short sentences and give one step at a time.
Rushes, so ask for a check before moving on.`;

/** The parent's note on how Happy should teach one child. */
export function ParentGuide(props: {
  child: ChildReport;
  /** What is in the box, saved or not. */
  text: string;
  onText: (text: string) => void;
  onSaved: (guide: string) => void;
}) {
  const { child, text } = props;
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setState("saving");
    setError(null);
    try {
      const { guide } = await api<{ guide: string }>(`/api/parent/children/${child.id}`, jsonInit("PATCH", { guide: text }));
      props.onText(guide);
      props.onSaved(guide);
      setState("saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("idle");
    }
  }

  return (
    <section aria-label={`Teaching note for ${child.name}`} className="rounded-3xl border border-sun-100 bg-card p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-extrabold">How to teach {child.name}</h2>
      <p className="mt-1 text-sm text-ink-soft">
        Tell Happy what suits {child.name}: tone, pace, praise, interests, what helps and what doesn&apos;t. A few short lines work
        best. If it doesn&apos;t fit the tutor style {child.name} picked in Settings, your note wins.
      </p>
      <textarea
        aria-label={`How to teach ${child.name}`}
        value={text}
        onChange={(e) => {
          props.onText(e.target.value);
          setState("idle");
        }}
        maxLength={MAX_GUIDE_CHARS}
        rows={10}
        placeholder={EXAMPLE}
        className="mt-4 w-full rounded-xl border border-ink/15 bg-card px-4 py-3 outline-none placeholder:text-placeholder focus:border-sun-400 focus:ring-4 focus:ring-sun-100"
      />
      <div className="mt-1 flex items-start justify-between gap-3 text-xs text-ink-soft">
        <span>
          It can&apos;t switch off &quot;hints before answers&quot; or the safety rules. {child.name} doesn&apos;t see it, but Happy could
          let something slip, so write it as if they might.
        </span>
        <span className="shrink-0 tabular-nums">
          {text.length} / {MAX_GUIDE_CHARS}
        </span>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={save}
          disabled={state === "saving" || text === child.guide}
          className="rounded-full bg-sun-400 px-5 py-2.5 font-bold text-on-sun hover:bg-sun-300 disabled:opacity-60"
        >
          {state === "saving" ? "Saving..." : "Save"}
        </button>
        <span role="status" className="text-sm text-ink-soft">
          {state === "saved" ? "Saved. Happy follows it from the next message, also in open chats." : text !== child.guide ? "Not saved yet." : ""}
        </span>
      </div>
    </section>
  );
}
