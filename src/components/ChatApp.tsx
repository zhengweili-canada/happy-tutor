"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatEvent, UiConversation, UiDocument, UiMessage } from "@/lib/chat-types";
import { ageBandFor, type Gender, type TutorStyle } from "@/lib/persona";
import { ActivityContext } from "./activity-frame";
import { api, streamChat, uploadDocument } from "./api";
import { Composer, type PendingFile } from "./Composer";
import { LibraryDialog } from "./LibraryDialog";
import { Markdown } from "./Markdown";
import { SettingsDialog } from "./SettingsDialog";
import { Sidebar } from "./Sidebar";
import { Sun } from "./Logo";
import { fileEmoji, MenuIcon } from "./icons";

export interface ClientUser {
  id: string;
  email: string;
  displayName: string;
  age: number;
  gender?: Gender;
  style: TutorStyle;
}

const SUGGESTIONS: Record<string, string[]> = {
  early: ["Let's count to 20 together!", "Why is the sky blue?", "Can you help me read a story?", "What sound does the letter B make?"],
  primary: ["Help me practise my times tables", "How do plants make food?", "What's a noun and a verb?", "Tell me a fun fact about space"],
  middle: ["Explain fractions with pizza", "How does the water cycle work?", "Help me plan a short story", "Quiz me on my uploaded notes"],
  teen: ["Help me understand linear equations", "What caused World War I?", "Check my essay introduction", "Make flashcards from my notes"],
  senior: ["Walk me through derivatives", "Explain how vaccines train the immune system", "Help me structure an argumentative essay", "Quiz me on my uploaded notes"],
};

let fileCounter = 0;

export function ChatApp({
  user: initialUser,
  initialConversationId,
  voice,
  parentPage,
}: {
  user: ClientUser;
  initialConversationId: string | null;
  voice: boolean;
  parentPage: boolean;
}) {
  const [user, setUser] = useState(initialUser);
  const [conversations, setConversations] = useState<UiConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [streamText, setStreamText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingChat, setLoadingChat] = useState(false);
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [documents, setDocuments] = useState<UiDocument[]>([]);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");

  const busy = streamText !== null;

  // --- data loading
  const refreshConversations = useCallback(async () => {
    const data = await api<{ conversations: UiConversation[] }>("/api/conversations");
    setConversations(data.conversations);
  }, []);
  const refreshDocuments = useCallback(async () => {
    const data = await api<{ documents: UiDocument[] }>("/api/documents");
    setDocuments(data.documents);
  }, []);

  useEffect(() => {
    refreshConversations().catch(() => {});
    refreshDocuments().catch(() => {});
  }, [refreshConversations, refreshDocuments]);

  // Whenever an empty chat is showing, let Happy catch up on earlier chats, so
  // the learning note is ready before the first message is sent.
  useEffect(() => {
    if (!activeId) api("/api/memory").catch(() => {});
  }, [activeId]);

  const openConversation = useCallback(async (id: string | null, push = true) => {
    abortRef.current?.abort();
    setActiveId(id);
    setError(null);
    setStreamText(null);
    setSidebarOpen(false);
    if (push) window.history.pushState(null, "", id ? `/chat/${id}` : "/chat");
    if (!id) {
      setMessages([]);
      return;
    }
    setLoadingChat(true);
    try {
      const data = await api<{ messages: UiMessage[] }>(`/api/conversations/${id}`);
      setMessages(data.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't open that chat.");
      setMessages([]);
    } finally {
      setLoadingChat(false);
    }
  }, []);

  useEffect(() => {
    if (initialConversationId) openConversation(initialConversationId, false);
    const onPop = () => {
      const id = window.location.pathname.split("/chat/")[1] ?? null;
      openConversation(id || null, false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [initialConversationId, openConversation]);

  // Keep the newest message in view while streaming.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: busy ? "auto" : "smooth" });
  }, [messages, streamText, busy]);

  // --- uploads
  const addFiles = useCallback(
    (files: File[]) => {
      for (const file of files.slice(0, 5)) {
        const key = `f${++fileCounter}`;
        setPending((p) => [...p, { key, name: file.name, status: "uploading" }]);
        uploadDocument(file)
          .then((doc) => {
            setPending((p) => p.map((f) => (f.key === key ? { ...f, status: "ready", doc } : f)));
            setDocuments((d) => [doc, ...d.filter((x) => x.id !== doc.id)]);
          })
          .catch((err: Error) => {
            setPending((p) => p.map((f) => (f.key === key ? { ...f, status: "error", error: err.message } : f)));
            refreshDocuments().catch(() => {});
          });
      }
    },
    [refreshDocuments],
  );

  const attachExisting = (doc: UiDocument) => {
    setPending((p) =>
      p.some((f) => f.doc?.id === doc.id) ? p : [...p, { key: `f${++fileCounter}`, name: doc.name, status: "ready", doc }],
    );
    setShowLibrary(false);
  };

  // --- sending
  async function send(text: string, fromActivity = false) {
    if (busy) return;
    // What a student shows from an activity leaves the message they are typing, and its files, alone.
    const ready = fromActivity ? [] : pending.filter((f) => f.status === "ready" && f.doc);
    if (!text.trim() && ready.length === 0) return;
    setError(null);
    if (!fromActivity) {
      setDraft("");
      setPending((p) => p.filter((f) => f.status === "uploading"));
    }

    const optimistic: UiMessage = {
      id: `local-${Date.now()}`,
      role: "user",
      text,
      attachments: ready.map((f) => ({ docId: f.doc!.id, name: f.doc!.name, kind: f.doc!.kind })),
      createdAt: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);
    setStreamText("");

    const controller = new AbortController();
    abortRef.current = controller;
    let convId = activeId;
    let createdNew = false;
    let acc = "";
    try {
      await streamChat(
        { conversationId: activeId ?? undefined, message: text, attachmentIds: ready.map((f) => f.doc!.id) },
        (e: ChatEvent) => {
          switch (e.type) {
            case "start":
              if (!convId) {
                createdNew = true;
                convId = e.conversation.id;
                setActiveId(convId);
                window.history.replaceState(null, "", `/chat/${convId}`);
              }
              setConversations((cs) => [e.conversation, ...cs.filter((c) => c.id !== e.conversation.id)]);
              break;
            case "delta":
              acc += e.text;
              setStreamText(acc);
              break;
            case "reset":
              acc = "";
              setStreamText("");
              break;
            case "done":
              setMessages((m) => [...m, e.message]);
              setConversations((cs) => [e.conversation, ...cs.filter((c) => c.id !== e.conversation.id)]);
              setStreamText(null);
              break;
            case "error":
              throw new Error(e.error);
            case "ping":
              break;
          }
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Something went wrong.");
        // Put the message back so the student doesn't have to retype it.
        setMessages((m) => m.filter((x) => x.id !== optimistic.id));
        if (!fromActivity) {
          setDraft(text);
          setPending((p) => [...ready, ...p]);
        }
        // A brand-new chat whose first turn failed was never saved: forget it.
        if (createdNew && convId) {
          const failedId = convId;
          setConversations((cs) => cs.filter((c) => c.id !== failedId));
          setActiveId(null);
          window.history.replaceState(null, "", "/chat");
        }
      }
    } finally {
      setStreamText(null);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
    setStreamText(null);
    // The server finishes and saves the reply; reload to show what was kept.
    if (activeId) setTimeout(() => openConversation(activeId, false), 1500);
  }

  async function deleteConversation(id: string) {
    await api(`/api/conversations/${id}`, { method: "DELETE" });
    setConversations((cs) => cs.filter((c) => c.id !== id));
    if (id === activeId) openConversation(null);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  }

  const band = ageBandFor(user.age);
  const empty = messages.length === 0 && !busy && !loadingChat;

  return (
    <div
      className="flex h-dvh overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <Sidebar
        user={user}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeId={activeId}
        onSelect={(id) => openConversation(id)}
        onNew={() => openConversation(null)}
        onDelete={deleteConversation}
        documentCount={documents.length}
        onLibrary={() => setShowLibrary(true)}
        onSettings={() => setShowSettings(true)}
        onLogout={logout}
      />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header data-scene-top className="flex items-center gap-2 border-b border-ink/5 bg-cream px-3 py-2 md:hidden">
          <button onClick={() => setSidebarOpen(true)} className="rounded-lg p-2 hover:bg-sun-100" aria-label="Open menu">
            <MenuIcon />
          </button>
          <span className="truncate font-bold">
            {conversations.find((c) => c.id === activeId)?.title ?? "Happy Tutor"}
          </span>
        </header>

        <div ref={scrollRef} data-scene-scroll={empty ? "" : "full"} className="flex-1 overflow-y-auto">
          {empty ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-4 text-center">
              <Sun className="h-20 w-20" bob />
              <h1 className="mt-4 text-3xl font-extrabold">Hi {user.displayName}! What shall we learn today?</h1>
              <p className="mt-2 text-ink-soft">
                Ask me anything, or tap 📎 to add your worksheets, notes or a photo of your homework.
              </p>
              <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
                {(SUGGESTIONS[band.id] ?? SUGGESTIONS.middle).map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-2xl border border-sun-100 bg-card px-4 py-3 text-left font-semibold shadow-sm hover:border-sun-300 hover:bg-sun-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
              {loadingChat && <p className="text-center text-ink-soft">Opening your chat...</p>}
              {messages.map((m, i) => (
                <ActivityContext key={m.id} value={i === messages.length - 1 && !busy ? { tell: (text) => send(text, true) } : {}}>
                  <MessageBubble message={m} />
                </ActivityContext>
              ))}
              {busy && (
                <AssistantRow>
                  {streamText ? (
                    <ActivityContext value={{ wait: true }}>
                      <Markdown text={streamText} />
                    </ActivityContext>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-ink-soft">
                      Happy is thinking
                      <span className="dot-1">.</span>
                      <span className="dot-2">.</span>
                      <span className="dot-3">.</span>
                    </span>
                  )}
                </AssistantRow>
              )}
            </div>
          )}
        </div>

        <div data-scene-text className="mx-auto w-full max-w-3xl px-4 pb-4">
          {error && (
            <div className="mb-2 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}
          <Composer
            value={draft}
            onChange={setDraft}
            pending={pending}
            busy={busy}
            voice={voice}
            onSend={send}
            onStop={stop}
            onFiles={addFiles}
            onRemove={(key) => setPending((p) => p.filter((f) => f.key !== key))}
          />
          <p className="mt-2 text-center text-xs text-ink-soft">
            Happy is an AI and can make mistakes. Check important answers with a teacher or grown-up.
          </p>
        </div>

        {dragging && (
          <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-3xl border-4 border-dashed border-sun-400 bg-sun-50/90 text-xl font-bold">
            Drop files to add them to your library 📚
          </div>
        )}
      </main>

      {showLibrary && (
        <LibraryDialog
          documents={documents}
          onClose={() => setShowLibrary(false)}
          onUpload={(files) => addFiles(files)}
          onAsk={attachExisting}
          onChanged={refreshDocuments}
          uploading={pending.some((f) => f.status === "uploading")}
        />
      )}
      {showSettings && (
        <SettingsDialog
          parentPage={parentPage}
          user={user}
          onClose={() => setShowSettings(false)}
          onSaved={(u) => {
            setUser(u);
            setShowSettings(false);
          }}
        />
      )}
    </div>
  );
}

function AssistantRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Sun className="mt-0.5 h-8 w-8 shrink-0" />
      <div className="min-w-0 flex-1 pt-1">{children}</div>
    </div>
  );
}

function MessageBubble({ message }: { message: UiMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1.5">
        {!!message.attachments?.length && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {message.attachments.map((a) => (
              <a
                key={a.docId}
                href={`/api/documents/${a.docId}/file`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-64 items-center gap-1.5 rounded-xl border border-sun-200 bg-card px-3 py-1.5 text-sm hover:bg-sun-50"
              >
                <span>{fileEmoji(a.kind)}</span>
                <span className="truncate">{a.name}</span>
              </a>
            ))}
          </div>
        )}
        {message.text.trim() && (
          <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-sun-100 px-4 py-2.5">
            {message.text}
          </div>
        )}
      </div>
    );
  }
  return (
    <AssistantRow>
      <Markdown text={message.text} sources={message.sources} />
      {!!message.sources?.length && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {message.sources.map((s) => (
            <a
              key={s.n}
              href={`/api/documents/${s.docId}/file`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-72 items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs text-ink-soft shadow-sm ring-1 ring-sun-100 hover:ring-sun-300"
            >
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-sun-100 px-1 text-[0.65rem] font-bold text-chip">
                {s.n}
              </span>
              <span className="truncate">{s.name}</span>
              {s.page && <span className="shrink-0">p.{s.page}</span>}
            </a>
          ))}
        </div>
      )}
    </AssistantRow>
  );
}
