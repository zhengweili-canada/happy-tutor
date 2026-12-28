"use client";

/**
 * Light and dark mode: next-themes puts the "dark" class on <html> and remembers the choice in
 * localStorage. Light is the default, whatever the device prefers. The visitor's theme
 * (lib/site-theme.ts) is a separate choice.
 */
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useSiteTheme } from "@/lib/site-theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    // color-scheme is set in globals.css: the one next-themes writes lets browsers darken the page
    <NextThemesProvider attribute="class" defaultTheme="light" enableSystem={false} enableColorScheme={false}>
      <BrowserBar />
      {children}
    </NextThemesProvider>
  );
}

/** Gives a phone browser's own bar the page's background color */
function BrowserBar() {
  const { theme: mode } = useTheme();
  const theme = useSiteTheme();
  const pathname = usePathname();
  useEffect(() => {
    // next-themes sets its class in an effect that runs after this one
    const frame = requestAnimationFrame(() => {
      const color = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
    });
    return () => cancelAnimationFrame(frame);
  }, [mode, theme, pathname]);
  return null;
}
