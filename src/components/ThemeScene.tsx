"use client";

/**
 * The canvas behind every page that shows the moving scene of the visitor's theme
 * (lib/theme-scenes.ts). Without a theme there is no canvas, and the scenes aren't downloaded.
 *
 * - It sits behind the text and ignores the mouse, so nothing on the page is covered.
 * - With "reduce motion" on, it shows one still picture.
 * - The pause button is in components/ThemeControls.tsx. Keep it: motion that never ends needs one.
 *   The browser itself stops the frames while the tab is hidden.
 *
 * Pages tell the scene about their layout with these attributes:
 *   <main>             the part of the window the scene fills, beside the chat's sidebar
 *   data-scene-top     the page's top bar; the scene's characters fly just under it
 *   data-scene-text    as wide as the column of text, where the scene is drawn softer
 *   data-scene-scroll  what scrolls, if that isn't the window; "full" when text reaches its top
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useSiteTheme, useThemePaused } from "@/lib/site-theme";
import type { Scene, Stage } from "@/lib/theme-scenes";
import type { ThemeId } from "@/lib/themes";

/** Seconds a scene has already run when it opens, so it's never empty. The still picture shows this moment. */
const HEAD_START = 7;

/** With margins smaller than this beside the text, the scenes use their phone layout */
const MARGIN = 48;

export function ThemeScene() {
  const theme = useSiteTheme();
  return theme && <SceneCanvas key={theme} theme={theme} />;
}

function SceneCanvas({ theme }: { theme: ThemeId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const paused = useThemePaused();
  const pathname = usePathname();
  const pausedNow = useRef(paused);
  const refresh = useRef<{ show: () => void; fit: () => void }>(null);

  useEffect(() => {
    pausedNow.current = paused;
    refresh.current?.show();
  }, [paused]);

  // Another page has another layout
  useEffect(() => refresh.current?.fit(), [pathname]);

  useEffect(() => {
    const surface = canvas.current!;
    const pen = surface.getContext("2d");
    if (!pen) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene: Scene | undefined;
    let closed = false;
    let frame = 0;
    let last = 0;
    let scroller: HTMLElement | null = null;
    const stage: Stage = {
      pen, width: 0, height: 0, top: 0, ground: 0, time: 0, scene: "", speck: "", glow: "", left: 0, right: 0, narrow: false, clear: 1,
      soft(x) {
        const inside = Math.min(x - stage.left, stage.right - x) / 60;
        return 1 - 0.5 * Math.min(1, Math.max(0, inside));
      },
    };

    /** 1 while the strip at the top is empty, down to 0.4 when there is text in it */
    function clear() {
      if (scroller?.dataset.sceneScroll === "full") return 0.4;
      // On a phone that strip is never empty
      const start = stage.narrow ? 0.6 : 1;
      return Math.max(0.4, start - (scroller?.scrollTop ?? window.scrollY) / 100);
    }

    function run(seconds: number) {
      stage.time += seconds;
      stage.clear = clear();
      pen!.clearRect(0, 0, stage.width, stage.height);
      scene?.(stage, seconds);
    }

    function tick(time: number) {
      // After a stall, such as a hidden tab, it goes on from where it was
      run(Math.min(0.05, Math.max(0, time - last) / 1000));
      last = time;
      frame = requestAnimationFrame(tick);
    }

    const standsStill = () => pausedNow.current || still.matches;

    /** Draws the scene as it is now, and goes on moving unless it should stand still */
    function show() {
      cancelAnimationFrame(frame);
      if (!scene) return;
      run(0);
      if (standsStill()) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function fit() {
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      const main = document.querySelector("main")?.getBoundingClientRect();
      const text = document.querySelector("[data-scene-text]")?.getBoundingClientRect();
      const bar = document.querySelector("[data-scene-top]")?.getBoundingClientRect();
      const from = main?.left ?? 0;
      stage.width = main?.width || document.documentElement.clientWidth;
      stage.height = window.innerHeight;
      stage.ground = stage.height;
      surface.style.left = `${from}px`;
      surface.style.width = `${stage.width}px`;
      surface.width = Math.round(stage.width * sharp);
      surface.height = Math.round(stage.height * sharp);
      pen!.setTransform(sharp, 0, 0, sharp, 0, 0);
      stage.left = (text?.left ?? from) - from;
      stage.right = (text?.right ?? from + stage.width) - from;
      stage.narrow = stage.left < MARGIN;
      // A hidden bar has no height; a page that opens scrolled down has its bar above the window
      stage.top = bar?.height ? bar.bottom + window.scrollY : 0;
      scroller = document.querySelector<HTMLElement>("[data-scene-scroll]");
      show();
    }

    function recolor() {
      const css = getComputedStyle(document.documentElement);
      for (const name of ["scene", "speck", "glow"] as const) stage[name] = css.getPropertyValue(`--${name}`).trim();
      show();
    }

    /** A still picture has no next frame to follow the scrolling in. Caught on the way down, as this event doesn't bubble. */
    function onScroll() {
      if (standsStill()) show();
    }

    refresh.current = { show, fit };
    recolor();
    fit();
    import("@/lib/theme-scenes")
      .then(({ openScene }) => openScene(theme))
      .then((opened) => {
        if (closed) return;
        scene = opened;
        for (let t = 0; t < HEAD_START; t += 0.05) run(0.05);
        show();
      })
      // Offline, or a picture failed: the page keeps the theme's colors, without the scene
      .catch(() => {});

    // Dark and light mode change the colors
    const mode = new MutationObserver(recolor);
    mode.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", fit);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    still.addEventListener("change", show);
    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      refresh.current = null;
      mode.disconnect();
      window.removeEventListener("resize", fit);
      window.removeEventListener("scroll", onScroll, { capture: true });
      still.removeEventListener("change", show);
    };
  }, [theme]);

  return <canvas ref={canvas} className="theme-scene" aria-hidden="true" />;
}
