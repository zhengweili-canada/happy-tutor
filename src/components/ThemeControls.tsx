"use client";

/** The theme menu, a button that pauses the theme's motion, and the light/dark button. */
import { useTheme } from "next-themes";
import { setSiteTheme, setThemePaused, useSiteTheme, useThemePaused } from "@/lib/site-theme";
import { themes, type ThemeId } from "@/lib/themes";
import { ChevronsIcon, MoonIcon, PaletteIcon, PauseIcon, PlayIcon, SunIcon } from "./icons";

const box =
  "h-11 rounded-xl border border-ink/10 bg-card text-ink-soft hover:border-sun-300 hover:text-ink md:h-9";
const button = `${box} flex w-11 shrink-0 items-center justify-center md:w-9`;

export function ThemeControls({ className = "" }: { className?: string }) {
  const theme = useSiteTheme();
  const paused = useThemePaused();
  const { resolvedTheme, setTheme } = useTheme();
  const motion = paused ? "Play the theme's motion" : "Pause the theme's motion";

  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <label className={`${box} relative flex min-w-0 items-center focus-within:ring-2 focus-within:ring-sun-400`}>
        <PaletteIcon className="pointer-events-none absolute left-3 h-4 w-4" />
        <span className="sr-only">Theme</span>
        {/* 16px on phones: with smaller text, iPhones zoom in on the menu. appearance-none because
            Safari's own menu style ignores the padding and puts the text under the icon. */}
        <select
          value={theme ?? ""}
          onChange={(e) => setSiteTheme(e.target.value as ThemeId | "")}
          className="h-full w-full min-w-0 cursor-pointer appearance-none truncate rounded-xl bg-transparent pr-8 pl-9 text-base outline-none md:text-sm"
        >
          <option value="" className="bg-card text-ink">No theme</option>
          {themes.map(({ id, label }) => (
            <option key={id} value={id} className="bg-card text-ink">{label}</option>
          ))}
        </select>
        <ChevronsIcon className="pointer-events-none absolute right-2.5 h-4 w-4" />
      </label>
      {theme && (
        <button type="button" onClick={() => setThemePaused(!paused)} className={`theme-pause ${button}`} aria-label={motion} title={motion}>
          {paused ? <PlayIcon className="h-4 w-4" /> : <PauseIcon className="h-4 w-4" />}
        </button>
      )}
      {/* CSS picks the icon, so the right one shows before React has started */}
      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        className={button}
        aria-label="Switch between light and dark mode"
        title="Light or dark mode"
      >
        <MoonIcon className="h-4 w-4 dark:hidden" />
        <SunIcon className="hidden h-4 w-4 dark:block" />
      </button>
    </div>
  );
}
