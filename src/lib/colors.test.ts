/**
 * Checks that text can be read in both modes, without a theme and in every theme (lib/themes.ts):
 * a contrast of at least 4.5 (WCAG AA) on every background it is used on.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { themes } from "./themes";

const css = ["globals.css", "themes.css"]
  .map((file) => readFileSync(path.resolve(import.meta.dirname, "../app", file), "utf8"))
  .join("\n");

type Colors = Record<string, string>;

function block(selector: string): Colors {
  const inside = css.split(`\n${selector} {`)[1]?.split("}")[0];
  if (!inside) throw new Error(`${selector} is missing`);
  return Object.fromEntries([...inside.matchAll(/--([\w-]+): ([^;]+);/g)].map((m) => [m[1], m[2]]));
}

/** The red, green and blue of a color, following var() and color-mix(in srgb, a 25%, b) */
function rgb(value: string, colors: Colors): number[] {
  const name = value.match(/^var\(--([\w-]+)\)$/)?.[1];
  if (name) return rgb(colors[name], colors);
  const mix = value.match(/^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/);
  if (mix) {
    const [a, b] = [rgb(mix[1], colors), rgb(mix[3], colors)];
    return a.map((c, i) => (c * Number(mix[2]) + b[i] * (100 - Number(mix[2]))) / 100);
  }
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`Can't read the color ${value}`);
  return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
}

function luminance(color: number[]) {
  const [r, g, b] = color.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(text: string, background: string, colors: Colors) {
  const [dark, light] = [text, background].map((name) => luminance(rgb(`var(--${name})`, colors))).sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/** Which text is used on which background */
const USED: [text: string, backgrounds: string[]][] = [
  ["text", ["bg", "surface", "card", "border", "strong", "code"]],
  ["muted", ["bg", "surface", "card", "border"]],
  ["light", ["bg", "surface", "card"]],
  ["accent", ["bg", "surface", "card"]],
  ["brand", ["bg", "surface"]],
  ["danger", ["bg", "surface", "card", "color-red-50"]],
  ["chip", ["border"]],
  ["on-fill", ["fill", "fill-hover"]],
  ["on-ink", ["text", "ink-hover"]],
  ["on-pre", ["pre"]],
];

/** The scene is behind the page's own text, but not behind text in a box */
const ON_SCENE = ["text", "muted", "light", "accent", "brand", "danger"];

/** Tailwind's own red-50, which light mode keeps */
const RED_50 = { "color-red-50": "#fef2f2" };

/** Below 4.5 before there were themes, and kept: light mode without a theme looks as it always did */
const KEPT: Record<string, number> = {
  "brand on bg": 3, // Large and bold: "Tutor" in the name, "your" in the headline
  "brand on surface": 3,
  "chip on border": 4.3, // The small number of a source
};

function tooLow(colors: Colors, pairs: [string, string[]][], kept: Record<string, number> = {}) {
  return pairs.flatMap(([text, backgrounds]) =>
    backgrounds
      .map((background) => ({ pair: `${text} on ${background}`, ratio: contrast(text, background, colors) }))
      .filter(({ pair, ratio }) => ratio < (kept[pair] ?? 4.5))
      .map(({ pair, ratio }) => `${pair} is ${ratio.toFixed(2)}`),
  );
}

describe.each(["light", "dark"] as const)("text is easy to read in %s mode", (mode) => {
  const dark = mode === "dark";
  const normal = { ...RED_50, ...block(":root"), ...(dark ? block(".dark") : {}) };

  it("without a theme", () => {
    expect(tooLow(normal, USED, dark ? {} : KEPT)).toEqual([]);
  });

  it.each(themes)("in the $label theme", ({ id }) => {
    // The same order as in the browser: later rules win
    const own = block(`${dark ? ".dark" : ":root"}[data-theme="${id}"]`);
    const colors = { ...normal, ...block(":root[data-theme]"), ...(dark ? block(".dark[data-theme]") : {}), ...own };
    expect(["bg", "surface", "scene", "speck", "glow"].filter((name) => !own[name])).toEqual([]);
    expect(tooLow(colors, [...USED, ...ON_SCENE.map((text): [string, string[]] => [text, ["scene"]])])).toEqual([]);
  });
});
