"use client";

import { useEffect, useState } from "react";
import { ageBandFor, MAX_AGE, MIN_AGE, TUTOR_STYLES, type Gender, type TutorStyle } from "@/lib/persona";
import { api, jsonInit } from "./api";
import type { ClientUser } from "./ChatApp";
import { Dialog } from "./Dialog";
import { GenderPicker } from "./GenderPicker";

interface Memory {
  text: string;
  enabled: boolean;
}

export function SettingsDialog(props: {
  user: ClientUser;
  /** A parent can read the chats and guide Happy, which children should know. */
  parentPage: boolean;
  onClose: () => void;
  onSaved: (u: ClientUser) => void;
}) {
  const [displayName, setDisplayName] = useState(props.user.displayName);
  const [age, setAge] = useState(props.user.age);
  const [gender, setGender] = useState<Gender | undefined>(props.user.gender);
  const [style, setStyle] = useState<TutorStyle>(props.user.style);
  // null while loading; `saved` is what the server has, to send only real changes.
  const [memory, setMemory] = useState<Memory | null>(null);
  const [saved, setSaved] = useState<Memory | null>(null);
  const [memoryFailed, setMemoryFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let open = true;
    api<{ memory: Memory }>("/api/memory")
      .then(({ memory }) => {
        if (!open) return;
        setMemory(memory);
        setSaved(memory);
      })
      .catch(() => open && setMemoryFailed(true));
    return () => {
      open = false;
    };
  }, []);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const { user } = await api<{ user: ClientUser }>("/api/me", jsonInit("PATCH", { displayName, age, gender, style }));
      if (memory && saved && (memory.text !== saved.text || memory.enabled !== saved.enabled)) {
        await api("/api/memory", jsonInit("PATCH", memory));
      }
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

        <GenderPicker value={gender} onChange={setGender} />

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

        <section>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">What Happy remembers</h3>
            {memory && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={memory.enabled}
                  onChange={(e) => setMemory({ ...memory, enabled: e.target.checked })}
                  className="size-4 accent-sun-500"
                />
                Remember between chats
              </label>
            )}
          </div>
          {memory ? (
            <>
              <textarea
                aria-label="What Happy remembers"
                value={memory.text}
                onChange={(e) => setMemory({ ...memory, text: e.target.value })}
                disabled={!memory.enabled}
                maxLength={1200}
                rows={6}
                placeholder="Nothing yet. Happy adds learning notes here as you chat."
                className="mt-2 w-full rounded-xl border border-ink/15 px-4 py-2.5 text-sm outline-none focus:border-sun-400 focus:ring-4 focus:ring-sun-100 disabled:opacity-50"
              />
              <div className="flex items-start justify-between gap-3 text-xs text-ink-soft">
                <span>Learning notes only, used to help in new chats. You can change or remove anything here.</span>
                {memory.text && (
                  <button
                    type="button"
                    onClick={() => setMemory({ ...memory, text: "" })}
                    className="shrink-0 font-semibold text-sun-700 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="mt-2 rounded-xl bg-sun-50 px-4 py-2.5 text-sm text-ink-soft">
              {memoryFailed ? "Couldn't load this right now. Close Settings and try again." : "Looking back at your latest chats..."}
            </p>
          )}
        </section>

        {props.parentPage && (
          <p className="rounded-xl bg-sun-50 px-4 py-2.5 text-sm">
            Your grown-up can read your chats, and only they can delete them. They also see a summary of what went well and what was tricky. They can tell Happy how you like to learn, too.
          </p>
        )}

        <p className="text-xs text-ink-soft">Changes apply from your next message, including in chats you already have open.</p>
        {error && <p className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex justify-end gap-2">
          <button onClick={props.onClose} className="rounded-full px-4 py-2 font-semibold hover:bg-sun-100">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={busy || !displayName.trim()}
            className="rounded-full bg-sun-400 text-on-sun px-5 py-2 font-bold hover:bg-sun-300 disabled:opacity-60"
          >
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
