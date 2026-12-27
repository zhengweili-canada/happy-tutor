"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ageBandFor, MAX_AGE, MIN_AGE, TUTOR_STYLES, type Gender, type TutorStyle } from "@/lib/persona";
import { GenderPicker } from "./GenderPicker";
import { Sun } from "./Logo";
import { ThemeControls } from "./ThemeControls";

/** `canSignUp` false hides the link to the sign-up page. `forParents` shows the link to the parent page. */
export function AuthForm({ mode, canSignUp = true, forParents = false }: {
  mode: "login" | "signup";
  canSignUp?: boolean;
  forParents?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [age, setAge] = useState(9);
  const [gender, setGender] = useState<Gender>();
  const [style, setStyle] = useState<TutorStyle>("balanced");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "signup" ? { email, password, displayName, age, gender, style } : { email, password },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      router.replace("/chat");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  const input =
    "w-full rounded-xl border border-ink/15 bg-card px-4 py-3 outline-none focus:border-sun-400 focus:ring-4 focus:ring-sun-100";

  return (
    <main className="min-h-full flex flex-col px-4 pb-10">
      <div data-scene-top className="flex justify-end py-4">
        <ThemeControls />
      </div>
      <form data-scene-text onSubmit={submit} className="m-auto w-full max-w-md rounded-3xl bg-card p-8 shadow-sm border border-sun-100">
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="Happy Tutor home">
            <Sun className="h-16 w-16" bob />
          </Link>
          <h1 className="mt-3 text-2xl font-extrabold">
            {mode === "login" ? "Welcome back!" : "Let's get you started"}
          </h1>
          <p className="mt-1 text-ink-soft text-sm">
            {mode === "login"
              ? "Log in to keep learning with Happy."
              : "A grown-up can help fill this in."}
          </p>
        </div>

        <div className="mt-6 space-y-4">
          {mode === "signup" && (
            <label className="block">
              <span className="text-sm font-semibold">What should Happy call you?</span>
              <input
                className={`${input} mt-1`}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="First name or nickname"
                maxLength={40}
                required
              />
            </label>
          )}
          <label className="block">
            <span className="text-sm font-semibold">Email</span>
            <input
              className={`${input} mt-1`}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Password</span>
            <input
              className={`${input} mt-1`}
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={mode === "signup" ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          {mode === "signup" && (
            <>
              <label className="block">
                <span className="text-sm font-semibold">
                  Age: <span className="text-sun-700">{age}</span>{" "}
                  <span className="font-normal text-ink-soft">· {ageBandFor(age).label}</span>
                </span>
                <input
                  type="range"
                  min={MIN_AGE}
                  max={MAX_AGE}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="mt-2 w-full accent-sun-500"
                />
              </label>
              <GenderPicker value={gender} onChange={setGender} required />
              <fieldset>
                <legend className="text-sm font-semibold">How should Happy talk?</legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {TUTOR_STYLES.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => setStyle(s.id)}
                      className={`rounded-xl border px-2 py-2 text-sm font-semibold ${
                        style === s.id ? "border-sun-400 bg-sun-50" : "border-ink/10 hover:bg-cream"
                      }`}
                      title={s.blurb}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

        <button
          disabled={busy}
          className="mt-6 w-full rounded-full bg-sun-400 text-on-sun py-3 text-lg font-bold hover:bg-sun-300 disabled:opacity-60"
        >
          {busy ? "One moment..." : mode === "login" ? "Log in" : "Create account"}
        </button>

        <p className="mt-4 text-center text-sm text-ink-soft">
          {mode === "login" ? (
            canSignUp && (
              <>
                New here?{" "}
                <Link href="/signup" className="font-semibold text-sun-700 underline">
                  Create an account
                </Link>
              </>
            )
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-sun-700 underline">
                Log in
              </Link>
            </>
          )}
        </p>
        {forParents && (
          <p className="mt-3 text-center text-sm">
            <Link href="/parent" className="text-ink-soft underline">
              For parents
            </Link>
          </p>
        )}
      </form>
    </main>
  );
}
