"use client";

import type { UiConversation } from "@/lib/chat-types";
import { ageBandFor } from "@/lib/persona";
import type { ClientUser } from "./ChatApp";
import { Wordmark } from "./Logo";
import { ThemeControls } from "./ThemeControls";
import { BookIcon, GearIcon, LogoutIcon, PlusIcon, TrashIcon, XIcon } from "./icons";

export function Sidebar(props: {
  user: ClientUser;
  open: boolean;
  onClose: () => void;
  conversations: UiConversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  documentCount: number;
  library: boolean;
  /** The parent page still shows chats that are deleted here. */
  keepsDeleted: boolean;
  onLibrary: () => void;
  onSettings: () => void;
  onLogout: () => void;
}) {
  const { user } = props;
  return (
    <>
      {props.open && <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={props.onClose} />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-80 max-w-[90vw] flex-col border-r border-sun-100 bg-sun-50 transition-transform md:static md:w-72 md:translate-x-0 ${
          props.open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-3">
          <Wordmark className="text-lg" />
          <button onClick={props.onClose} className="rounded-lg p-1.5 hover:bg-sun-100 md:hidden" aria-label="Close menu">
            <XIcon />
          </button>
        </div>

        <div className="px-3">
          <button
            onClick={props.onNew}
            className="flex w-full items-center gap-2 rounded-xl bg-card px-3 py-2.5 font-semibold shadow-sm ring-1 ring-sun-100 hover:ring-sun-300"
          >
            <PlusIcon /> New chat
          </button>
          {props.library && (
            <button
              onClick={props.onLibrary}
              className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 font-semibold hover:bg-sun-100"
            >
              <BookIcon /> My library
              <span className="ml-auto rounded-full bg-card px-2 text-xs font-bold text-ink-soft">
                {props.documentCount}
              </span>
            </button>
          )}
        </div>

        <nav className="mt-4 flex-1 overflow-y-auto px-3" aria-label="Chats">
          <div className="px-3 pb-1 text-xs font-bold uppercase tracking-wide text-ink-soft">Chats</div>
          {props.conversations.length === 0 && (
            <p className="px-3 py-2 text-sm text-ink-soft">Your chats will show up here.</p>
          )}
          <ul className="space-y-0.5">
            {props.conversations.map((c) => (
              <li key={c.id} className="group relative">
                <button
                  onClick={() => props.onSelect(c.id)}
                  className={`w-full truncate rounded-xl py-2 pr-9 pl-3 text-left text-sm ${
                    c.id === props.activeId ? "bg-sun-200/70 font-semibold" : "hover:bg-sun-100"
                  }`}
                  title={c.title}
                >
                  {c.title}
                </button>
                <button
                  onClick={() => {
                    const note = props.keepsDeleted ? " It leaves your list, but your grown-up can still read it." : "";
                    if (confirm(`Delete "${c.title}"?${note}`)) props.onDelete(c.id);
                  }}
                  className="absolute top-1/2 right-1.5 hidden -translate-y-1/2 rounded-lg p-1.5 text-ink-soft group-hover:block hover:bg-card hover:text-red-600"
                  aria-label={`Delete ${c.title}`}
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-sun-100 p-3">
          <ThemeControls className="mb-2" />
          <div className="flex items-center gap-2 rounded-xl px-2 py-1.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sun-300 font-extrabold text-on-sun">
              {user.displayName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{user.displayName}</div>
              <div className="truncate text-xs text-ink-soft">
                Age {user.age} · {ageBandFor(user.age).label.split(" (")[0]}
              </div>
            </div>
            <button onClick={props.onSettings} className="rounded-lg p-2 text-ink-soft hover:bg-sun-100 hover:text-ink" aria-label="Settings" title="Settings">
              <GearIcon />
            </button>
            <button onClick={props.onLogout} className="rounded-lg p-2 text-ink-soft hover:bg-sun-100 hover:text-ink" aria-label="Log out" title="Log out">
              <LogoutIcon />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
