"use client";

import { useState } from "react";
import { ageBandFor, MAX_AGE, MIN_AGE, TUTOR_STYLES, type TutorStyle } from "@/lib/persona";
import { api, jsonInit } from "./api";
import type { ClientUser } from "./ChatApp";
import { Dialog } from "./Dialog";

export function SettingsDialog(props: {
  user: ClientUser;
  onClose: () => void;
  onSaved: (u: ClientUser) => void;
}) {
  const [displayName, setDisplayName] = useState(props.user.displayName);
  const [age, setAge] = useState(props.user.age);
  const [style, setStyle] = useState<TutorStyle>(props.user.style);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const { user } = await api<{ user: ClientUser }>("/api/me", jsonInit("PATCH", { displayName, age, style }));
      props.onSaved(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save.");
      setBusy(false);
    }
  }

  const band = ageBandFor(age);

  return (
    <Dialog title="Tutor settings" onClose={props.onClose}>
      <div className="space-y-5">
        <label className="block">
          <span className="text-sm font-semibold">Name</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={40}
            className="mt-1 w-full rounded-xl border border-ink/15 px-4 py-2.5 outline-none focus:border-sun-400 focus:ring-4 focus:ring-sun-100"
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold">
            Age: <span className="text-sun-700">{age}</span>
          </span>
          <input
            type="range"
            min={MIN_AGE}
            max={MAX_AGE}
            value={age}
            onChange={(e) => setAge(Number(e.target.value))}
            className="mt-2 w-full accent-sun-500"
          />
          <div className="mt-1 rounded-xl bg-sun-50 px-3 py-2 text-sm">
            <b>{band.label}</b>
            <div className="text-ink-soft">{band.voice.split("\n")[1]?.replace(/^- /, "")}</div>
          </div>
        </label>

        <fieldset>
          <legend className="text-sm font-semibold">Tutor style</legend>
          <div className="mt-2 space-y-2">
            {TUTOR_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStyle(s.id)}
                className={`block w-full rounded-xl border px-4 py-2.5 text-left ${
                  style === s.id ? "border-sun-400 bg-sun-50" : "border-ink/10 hover:bg-cream"
                }`}
              >
                <div className="font-semibold">{s.label}</div>
                <div className="text-sm text-ink-soft">{s.blurb}</div>
              </button>
            ))}
          </div>
        </fieldset>

        <p className="text-xs text-ink-soft">Changes apply from your next message, including in chats you already have open.</p>
        {error && <p className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex justify-end gap-2">
          <button onClick={props.onClose} className="rounded-full px-4 py-2 font-semibold hover:bg-sun-100">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={busy || !displayName.trim()}
            className="rounded-full bg-sun-400 px-5 py-2 font-bold hover:bg-sun-300 disabled:opacity-60"
          >
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
