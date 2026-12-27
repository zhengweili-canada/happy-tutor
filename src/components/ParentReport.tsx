"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AREAS, patternsOf, type ChatReport, type ChatSummary, type ChildReport, type HelpUsed, type Pattern, type PointKind } from "@/lib/summary-types";
import { api, jsonInit } from "./api";
import { Wordmark } from "./Logo";
import { ParentChatReader } from "./ParentChatReader";
import { ParentFiles } from "./ParentFiles";
import { ParentGuide } from "./ParentGuide";
import { ThemeControls } from "./ThemeControls";

const KINDS: Record<PointKind, { title: string; mark: string }> = {
  well: { title: "Going well", mark: "✓" },
  better: { title: "Getting better", mark: "↗" },
  hard: { title: "Needs practice", mark: "○" },
};
/** Written without asking when the page opens. Older ones wait for the button. */
const AT_ONCE = 20;
const TOGETHER = 3;

const TABS = { learning: "Learning", files: "Files", guide: "Teaching note" } as const;
type Tab = keyof typeof TABS;

type State = "waiting" | "writing" | "failed";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export function ParentReport({ family }: { family: ChildReport[] }) {
  const router = useRouter();
  const [children, setChildren] = useState(family);
  const [childId, setChildId] = useState(family[0]?.id);
  const [tab, setTab] = useState<Tab>("learning");
  const [reading, setReading] = useState<ChatReport | null>(null);
  const [states, setStates] = useState<Record<string, State>>({});
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const child = children.find((c) => c.id === childId);

  const update = (id: string, change: (c: ChildReport) => ChildReport) =>
    setChildren((all) => all.map((c) => (c.id === id ? change(c) : c)));

  /** Teaching notes being typed, kept while the parent looks at something else. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  async function write(jobs: Array<{ userId: string; chatId: string }>) {
    setError(null);
    setStates((s) => ({ ...s, ...Object.fromEntries(jobs.map((j) => [j.chatId, "waiting" as const])) }));
    const queue = [...jobs];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const { userId, chatId } = job;
        setStates((s) => ({ ...s, [chatId]: "writing" }));
        try {
          const { summary } = await api<{ summary: ChatSummary }>("/api/parent/summaries", jsonInit("POST", { userId, chatId }));
          update(userId, (c) => ({ ...c, chats: c.chats.map((x) => (x.id === chatId ? { ...x, summary, stale: false } : x)) }));
          setStates(({ [chatId]: _done, ...rest }) => rest);
        } catch (err) {
          setStates((s) => ({ ...s, [chatId]: "failed" }));
          setError(err instanceof Error ? err.message : "Something went wrong.");
        }
      }
    };
    await Promise.all(Array.from({ length: TOGETHER }, worker));
  }

  // Bring the newest chats up to date, the child on screen first.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const jobs = family.flatMap((c) => c.chats.filter((x) => x.stale).slice(0, AT_ONCE).map((x) => ({ userId: c.id, chatId: x.id })));
    if (jobs.length) void write(jobs);
  }, [family]);

  async function lock() {
    await fetch("/api/parent/logout", { method: "POST" });
    router.refresh();
  }

  const left = child?.chats.filter((c) => c.stale && !(states[c.id] === "waiting" || states[c.id] === "writing")) ?? [];
  const busy = Object.values(states).filter((s) => s !== "failed").length;

  return (
    <main className="min-h-full px-4 pb-16">
      <header data-scene-top className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 py-4">
        <Wordmark className="text-lg" />
        <div className="ml-auto flex items-center gap-2">
          <ThemeControls />
          <button onClick={lock} className="h-11 rounded-xl border border-ink/10 bg-card px-4 text-sm font-semibold hover:border-sun-300 md:h-9">
            Lock
          </button>
        </div>
      </header>

      <div data-scene-text className="mx-auto max-w-3xl space-y-5">
        <div className="rounded-3xl border border-sun-100 bg-card p-5 shadow-sm sm:p-6">
          <h1 className="text-2xl font-extrabold">For parents</h1>
          {children.length > 0 && (
            <div role="group" aria-label="Child" className="mt-3 flex flex-wrap gap-2">
              {children.map((c) => (
                <button
                  key={c.id}
                  aria-pressed={c.id === childId}
                  onClick={() => setChildId(c.id)}
                  className={`rounded-full border px-4 py-2 font-semibold ${
                    c.id === childId ? "border-sun-400 bg-sun-400 text-on-sun" : "border-ink/15 hover:bg-sun-50"
                  }`}
                >
                  {c.name} <span className="font-normal">({c.age})</span>
                </button>
              ))}
            </div>
          )}
          {child && (
            <div role="group" aria-label="Section" className="mt-4 flex flex-wrap gap-x-5 border-b border-ink/10">
              {(Object.keys(TABS) as Tab[]).map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => setTab(t)}
                  className={`-mb-px border-b-2 py-2 font-semibold ${t === tab ? "border-sun-500" : "border-transparent text-ink-soft hover:text-ink"}`}
                >
                  {TABS[t]}
                </button>
              ))}
            </div>
          )}
          {tab === "learning" && (
            <p role="status" className="mt-3 text-sm text-ink-soft">
              {busy > 0
                ? `Reading the latest chats: ${busy} to go...`
                : "Happy can make mistakes, and so can these summaries. Look at your child's own words before you decide anything."}
            </p>
          )}
          {tab === "learning" && error && !busy && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        </div>

        {!child ? (
          <p className="rounded-3xl bg-card p-6">There are no accounts yet.</p>
        ) : tab === "files" ? (
          <ParentFiles
            key={child.id}
            child={child}
            family={children}
            onChange={(id, change) => update(id, (c) => ({ ...c, files: change(c.files) }))}
          />
        ) : tab === "guide" ? (
          <ParentGuide
            key={child.id}
            child={child}
            text={drafts[child.id] ?? child.guide}
            onText={(text) => setDrafts((d) => ({ ...d, [child.id]: text }))}
            onSaved={(guide) => update(child.id, (c) => ({ ...c, guide }))}
          />
        ) : (
          <>
            <Overview patterns={patternsOf(child.chats)} name={child.name} />
            <section aria-label="Chats" className="space-y-3">
              <h2 className="w-fit rounded-lg bg-cream pr-2 text-lg font-extrabold">Chat by chat</h2>
              {child.chats.length === 0 && <p className="rounded-2xl border border-sun-100 bg-card p-4">{child.name} hasn&apos;t chatted with Happy yet.</p>}
              {child.chats.map((c) => (
                <Chat key={c.id} chat={c} state={states[c.id]} onRead={() => setReading(c)} />
              ))}
              {left.length > 0 && (
                <button
                  onClick={() => write(left.slice(0, AT_ONCE).map((c) => ({ userId: child.id, chatId: c.id })))}
                  className="rounded-full bg-sun-400 px-5 py-2.5 font-bold text-on-sun hover:bg-sun-300"
                >
                  {left.some((c) => states[c.id] === "failed") ? "Try again" : `Summarise ${Math.min(left.length, AT_ONCE)} more`}
                </button>
              )}
            </section>
          </>
        )}
      </div>

      {child && reading && (
        <ParentChatReader
          childId={child.id}
          childName={child.name}
          chatId={reading.id}
          deleted={reading.deleted}
          onClose={() => setReading(null)}
          onErased={() => {
            update(child.id, (c) => ({ ...c, chats: c.chats.filter((x) => x.id !== reading.id) }));
            setReading(null);
          }}
        />
      )}
    </main>
  );
}

function Overview({ patterns, name }: { patterns: Pattern[]; name: string }) {
  if (!patterns.length) {
    return (
      <p className="rounded-3xl border border-sun-100 bg-card p-5 sm:p-6">
        There&apos;s nothing to go on yet. Strong points and weak spots show up here once {name} has answered some questions in a chat.
      </p>
    );
  }
  return (
    <section aria-label={`Overview for ${name}`} className="space-y-3">
      {(["hard", "better", "well"] as const).map((status) => {
        const areas = patterns.filter((p) => p.status === status);
        if (!areas.length) return null;
        return (
          <div key={status} className="rounded-3xl border border-sun-100 bg-card p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-extrabold">
              <Mark kind={status} /> {KINDS[status].title}
            </h2>
            <ul className="mt-2 divide-y divide-ink/10">
              {areas.map((p) => (
                <li key={p.area} className="py-3 last:pb-0">
                  <h3 className="font-bold">
                    {AREAS[p.area]}{" "}
                    <span className="text-sm font-normal text-ink-soft">
                      {p.chats === 1 ? "from 1 chat, so too early to be sure" : `from the latest ${p.chats} chats`}
                    </span>
                  </h3>
                  <ul className="mt-1 space-y-1 text-sm">
                    {p.notes.map((n, i) => (
                      <li key={i} className="flex gap-2">
                        <Mark kind={n.kind} />
                        <span>{n.text}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function Mark({ kind }: { kind: PointKind }) {
  return (
    <span role="img" aria-label={KINDS[kind].title} title={KINDS[kind].title} className="shrink-0 font-bold text-sun-700">
      {KINDS[kind].mark}
    </span>
  );
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

function helpText(h: HelpUsed): string {
  const parts = [
    h.stuck && `said they were stuck ${times(h.stuck)}`,
    h.examples && `saw a worked example ${times(h.examples)}`,
    h.solved && `had the whole solution shown ${times(h.solved)}`,
    h.activities && `used a hands-on activity ${times(h.activities)}`,
  ].filter(Boolean) as string[];
  const text = parts.join(", ") || "didn't ask for extra help";
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

function Chat({ chat, state, onRead }: { chat: ChatReport; state?: State; onRead: () => void }) {
  const s = chat.summary;
  const pending = state === "waiting" || state === "writing";
  const heading = (
    <>
      {/* The server may be in another time zone than the reader */}
      <time dateTime={chat.updatedAt} suppressHydrationWarning className="block text-sm text-ink-soft">
        {day(chat.updatedAt)}
        {chat.deleted && " · deleted by your child"}
      </time>
      <span className="font-bold">
        {s ? s.topic || "No schoolwork in this chat" : pending ? "Reading this chat..." : state === "failed" ? "This summary didn't work" : "Not summarised yet"}
      </span>
      {s && chat.stale && <span className="text-sm text-ink-soft"> {pending ? "(updating...)" : "(there are newer messages)"}</span>}
    </>
  );
  const box = "rounded-2xl border border-sun-100 bg-card shadow-sm";
  const read = (
    <button onClick={onRead} className="shrink-0 rounded-full bg-sun-100 px-3 py-1.5 text-sm font-semibold hover:bg-sun-200">
      Read the chat
    </button>
  );
  if (!s?.topic) {
    return (
      <div className={`${box} flex items-center gap-3 p-4`}>
        <span className="min-w-0 flex-1">{heading}</span>
        {read}
      </div>
    );
  }
  return (
    <details className={`${box} group`}>
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{heading}</span>
        <span className="flex gap-1.5">
          {(["well", "better", "hard"] as const).map((k) => {
            const n = s.points.filter((p) => p.kind === k).length;
            return n ? (
              <span key={k} className="flex gap-0.5 text-sm">
                <Mark kind={k} />
                {n}
              </span>
            ) : null;
          })}
        </span>
        <span aria-hidden className="text-ink-soft transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="space-y-4 px-4 pb-4 text-sm">
        {s.points.length === 0 && <p>They asked questions or listened, but didn&apos;t answer anything that shows what they can do.</p>}
        {(["well", "better", "hard"] as const).map((k) => {
          const points = s.points.filter((p) => p.kind === k);
          return points.length ? (
            <div key={k}>
              <h3 className="font-bold">
                <Mark kind={k} /> {KINDS[k].title}
              </h3>
              <ul className="mt-1 space-y-2">
                {points.map((p, i) => (
                  <li key={i}>
                    <b className="font-semibold">{AREAS[p.area]}:</b> {p.text}
                    {p.quotes.map((q, j) => (
                      <q key={j} className="mt-1 block border-l-4 border-sun-300 pl-3 text-ink-soft">
                        {q}
                      </q>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ) : null;
        })}
        <p>
          <b className="font-semibold">Help needed:</b> {helpText(s.help)}
        </p>
        {s.next && (
          <p>
            <b className="font-semibold">Practise next:</b> {s.next}
          </p>
        )}
        {read}
      </div>
    </details>
  );
}
