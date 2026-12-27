"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, jsonInit } from "./api";
import { Sun } from "./Logo";
import { ThemeControls } from "./ThemeControls";

export function ParentLogin() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/parent/login", jsonInit("POST", { password }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setPassword("");
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-full flex-col px-4 pb-10">
      <div data-scene-top className="flex justify-end py-4">
        <ThemeControls />
      </div>
      <form data-scene-text onSubmit={submit} className="m-auto w-full max-w-md rounded-3xl border border-sun-100 bg-card p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="Happy Tutor home">
            <Sun className="h-16 w-16" />
          </Link>
          <h1 className="mt-3 text-2xl font-extrabold">For parents</h1>
          <p className="mt-1 text-sm text-ink-soft">See how each child is doing, read their chats, add files and tell Happy how to teach them.</p>
        </div>
        <label className="mt-6 block">
          <span className="text-sm font-semibold">Parent password</span>
          <input
            type="password"
            // "off" is ignored for passwords; this stops browsers from filling in a child's one
            autoComplete="one-time-code"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="mt-1 w-full rounded-xl border border-ink/15 bg-card px-4 py-3 outline-none focus:border-sun-400 focus:ring-4 focus:ring-sun-100"
          />
        </label>
        {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        <button
          disabled={busy}
          className="mt-6 w-full rounded-full bg-sun-400 py-3 text-lg font-bold text-on-sun hover:bg-sun-300 disabled:opacity-60"
        >
          {busy ? "One moment..." : "Open"}
        </button>
      </form>
    </main>
  );
}
