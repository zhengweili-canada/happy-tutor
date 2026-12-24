/**
 * @file site-theme.ts
 * @description The visitor's theme (lib/themes.ts) and whether its motion is paused. Both are
 * attributes on <html>, so app/themes.css can use them, and are remembered in localStorage (no
 * cookie). Dark and light mode is separate: next-themes keeps that, under the key "theme".
 */
"use client";

import { useSyncExternalStore } from "react";
import { isTheme, type ThemeId } from "@/lib/themes";
import { PAUSED_KEY, THEME_KEY } from "@/lib/theme-script";

const listeners = new Set<() => void>();

function apply(theme: string | null, paused: boolean) {
  const { dataset } = document.documentElement;
  if (isTheme(theme)) dataset.theme = theme;
  else delete dataset.theme;
  if (paused) dataset.themePaused = "";
  else delete dataset.themePaused;
  listeners.forEach((listener) => listener());
}

function save(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded
  }
}

/** Follows a change made in another tab. The key is null when all storage was cleared. */
function onStorage({ key }: StorageEvent) {
  if (key !== null && key !== THEME_KEY && key !== PAUSED_KEY) return;
  apply(localStorage.getItem(THEME_KEY), Boolean(localStorage.getItem(PAUSED_KEY)));
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

const themeNow = () => document.documentElement.dataset.theme as ThemeId | undefined;
const pausedNow = () => document.documentElement.dataset.themePaused !== undefined;

export function setSiteTheme(theme: ThemeId | "") {
  save(THEME_KEY, theme);
  apply(theme, pausedNow());
}

export function setThemePaused(paused: boolean) {
  save(PAUSED_KEY, paused ? "1" : "");
  apply(themeNow() ?? null, paused);
}

/** The theme the visitor picked, or undefined when none is on */
export function useSiteTheme(): ThemeId | undefined {
  return useSyncExternalStore(subscribe, themeNow, () => undefined);
}

export function useThemePaused(): boolean {
  return useSyncExternalStore(subscribe, pausedNow, () => false);
}
