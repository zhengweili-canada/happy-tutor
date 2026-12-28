"use client";

import { useRef, useState } from "react";
import type { UiDocument } from "@/lib/chat-types";
import type { ChildReport } from "@/lib/summary-types";
import { ACCEPT, api, uploadDocument } from "./api";
import { FileList } from "./FileList";
import { TrashIcon } from "./icons";

const base = (childId: string) => `/api/parent/children/${childId}/documents`;

/** Files Happy uses in all of a child's chats. */
export function ParentFiles(props: {
  child: ChildReport;
  family: ChildReport[];
  onChange: (childId: string, change: (files: UiDocument[]) => UiDocument[]) => void;
}) {
  const { child, family } = props;
  const fileRef = useRef<HTMLInputElement>(null);
  const [alsoFor, setAlsoFor] = useState<string[]>([]);
  const [answers, setAnswers] = useState(false);
  const [left, setLeft] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const others = family.filter((c) => c.id !== child.id);

  async function add(files: File[]) {
    setErrors([]);
    const targets = [child, ...others.filter((c) => alsoFor.includes(c.id))];
    const jobs = files.flatMap((file) => targets.map((to) => ({ file, to })));
    setLeft((n) => n + jobs.length);
    // One at a time: a long scan already keeps the reader busy.
    for (const { file, to } of jobs) {
      try {
        const doc = await uploadDocument(file, base(to.id), answers);
        props.onChange(to.id, (all) => [doc, ...all]);
      } catch (err) {
        const why = err instanceof Error ? err.message : "Upload failed.";
        setErrors((e) => [...e, `${file.name}${targets.length > 1 ? ` (${to.name})` : ""}: ${why}`]);
      } finally {
        setLeft((n) => n - 1);
      }
    }
  }

  async function remove(d: UiDocument) {
    if (!confirm(`Remove "${d.name}" for ${child.name}? Happy won't use it in new messages any more.`)) return;
    setErrors([]);
    try {
      await api(`${base(child.id)}/${d.id}`, { method: "DELETE" });
      props.onChange(child.id, (all) => all.filter((x) => x.id !== d.id));
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Something went wrong."]);
    }
  }

  return (
    <section aria-label={`Files for ${child.name}`} className="rounded-3xl border border-sun-100 bg-card p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-extrabold">Files for {child.name}</h2>
      <p className="mt-1 text-sm text-ink-soft">
        Happy uses these in all of {child.name}&apos;s chats: textbook pages, class notes or worksheets. Files {child.name} adds in
        a chat are used in that chat only, and you can open them there.
      </p>

      <div className="mt-4 space-y-2 text-sm">
        {others.map((c) => (
          <label key={c.id} className="flex w-fit items-center gap-2">
            <input
              type="checkbox"
              checked={alsoFor.includes(c.id)}
              onChange={(e) => setAlsoFor((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id)))}
              className="size-4 accent-sun-500"
            />
            Also add it for {c.name}
          </label>
        ))}
        <label className="flex w-fit items-start gap-2">
          <input type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} className="mt-0.5 size-4 accent-sun-500" />
          <span>
            This is an answer key
            <span className="block text-ink-soft">
              Happy checks work with it, and the children can&apos;t open it. Happy is told not to give the answers away, but an AI can slip.
            </span>
          </span>
        </label>
      </div>

      <button
        onClick={() => fileRef.current?.click()}
        disabled={left > 0}
        className="mt-4 w-full rounded-2xl border-2 border-dashed border-sun-300 bg-sun-50 px-4 py-5 font-semibold hover:bg-sun-100"
      >
        <span role="status">{left > 0 ? `⏳ Reading: ${left} to go. A long scan takes a minute or two...` : "+ Add files (PDF, Word, text or pictures)"}</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          void add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {errors.length > 0 && (
        <ul role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">
          {errors.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        {child.files.length === 0 ? (
          <p className="py-4 text-center text-ink-soft">No files yet.</p>
        ) : (
          <FileList
            files={child.files}
            url={(id) => `${base(child.id)}/${id}`}
            action={(d) => (
              <button
                onClick={() => remove(d)}
                className="shrink-0 rounded-lg p-2 text-ink-soft hover:bg-red-50 hover:text-red-600"
                aria-label={`Remove ${d.name}`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            )}
          />
        )}
      </div>
    </section>
  );
}
