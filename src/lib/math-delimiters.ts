/** Models sometimes write formulas as \( x \) or \[ x \]; the renderer only knows $x$ and $$x$$. */
export function normalizeMath(text: string): string {
  return text
    .replace(/\\\(\s*(.+?)\s*\\\)/g, (_, formula: string) => "$" + formula + "$")
    .replace(/\\\[\s*([\s\S]+?)\s*\\\]/g, (_, formula: string) => ["", "$$", formula, "$$", ""].join("\n"));
}
