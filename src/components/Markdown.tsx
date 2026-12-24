"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import type { UiSource } from "@/lib/chat-types";
import { normalizeMath } from "@/lib/math-delimiters";

/** Turns citation markers like [2] into links the renderer shows as source chips. */
function linkCitations(text: string) {
  return text.replace(/\[(\d{1,2})\](?![(\[])/g, "[$1](#cite-$1)");
}

export function Markdown({ text, sources = [] }: { text: string; sources?: UiSource[] }) {
  return (
    <div className="prose-tutor">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a({ href, children }) {
            const m = href?.match(/^#cite-(\d+)$/);
            if (m) {
              const src = sources.find((s) => s.n === Number(m[1]));
              return (
                <a
                  href={src ? `/api/documents/${src.docId}/file` : undefined}
                  target="_blank"
                  rel="noreferrer"
                  title={src ? `${src.name}${src.page ? `, page ${src.page}` : ""}` : "From your library"}
                  className="!no-underline mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-sun-100 px-1.5 align-text-top text-[0.7rem] font-bold !text-sun-700 hover:bg-sun-200"
                >
                  {m[1]}
                </a>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            );
          },
        }}
      >
        {linkCitations(normalizeMath(text))}
      </ReactMarkdown>
    </div>
  );
}
