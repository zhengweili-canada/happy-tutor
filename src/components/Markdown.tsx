"use client";

import { createContext, isValidElement, useContext } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { UiSource } from "@/lib/chat-types";
import { tidyBlocks } from "@/lib/activities";
import { parseBars } from "@/lib/bars";
import { normalizeMath } from "@/lib/math-delimiters";
import { Activity } from "./Activity";
import { BarModel } from "./BarModel";

/** Turns citation markers like [2] into links the renderer shows as source chips. */
function linkCitations(text: string) {
  return text.replace(/\[(\d{1,2})\](?![(\[])/g, "[$1](#cite-$1)");
}

const SourcesContext = createContext<UiSource[]>([]);
/** Where a file opens. The parent page has an address of its own for each child's files. */
export const FileUrlContext = createContext((docId: string) => `/api/documents/${docId}/file`);

function Citation({ n }: { n: number }) {
  const src = useContext(SourcesContext).find((s) => s.n === n);
  const fileUrl = useContext(FileUrlContext);
  return (
    <a
      href={src ? fileUrl(src.docId) : undefined}
      target="_blank"
      rel="noreferrer"
      title={src ? `${src.name}${src.page ? `, page ${src.page}` : ""}` : "From your library"}
      className="!no-underline mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-sun-100 px-1.5 align-text-top text-[0.7rem] font-bold !text-chip hover:bg-sun-200"
    >
      {n}
    </a>
  );
}

// Kept outside the component: new functions on every render would make React rebuild
// each activity, and what the student did in it would be lost.
const components: Components = {
  // ```bars blocks are drawn as bar models (lib/bars.ts) and ```try blocks as activities (lib/activities.ts).
  pre({ children }) {
    const code = isValidElement<{ className?: string; children?: unknown }>(children) ? children.props : null;
    const text = String(code?.children ?? "");
    if (code?.className?.includes("language-try")) return <Activity text={text} />;
    const models = code?.className?.includes("language-bars") ? parseBars(text) : [];
    return models.length ? models.map((m, i) => <BarModel key={i} model={m} />) : <pre>{children}</pre>;
  },
  a({ href, children }) {
    const m = href?.match(/^#cite-(\d+)$/);
    if (m) return <Citation n={Number(m[1])} />;
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  },
};
const remarkPlugins = [remarkGfm, remarkMath];
const rehypePlugins = [rehypeKatex];
const NO_SOURCES: UiSource[] = [];

export function Markdown({ text, sources = NO_SOURCES }: { text: string; sources?: UiSource[] }) {
  return (
    <SourcesContext value={sources}>
      <div className="prose-tutor">
        <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
          {linkCitations(normalizeMath(tidyBlocks(text)))}
        </ReactMarkdown>
      </div>
    </SourcesContext>
  );
}
