// Code (including ```bars blocks), $$ blocks, escaped characters and real formulas are left as they are.
// A formula has no space just inside its dollar signs, no bold text in it, and no digit right after it,
// so in "from $6 to **$9**" both dollar signs are money.
const MONEY =
  /```[\s\S]*?(?:```|$)|`[^`\n]+`|\$\$[\s\S]*?\$\$|\\[\s\S]|\$(?![\s$])(?:\\.|(?!\*\*)[^$\\\n])*(?<!\s)\$(?!\d)|(\$)/g;

/**
 * Models sometimes write formulas as \( x \) or \[ x \]; the renderer only knows $x$ and $$x$$.
 * They also write prices, which the renderer would take for formulas, so those get a backslash.
 */
export function normalizeMath(text: string): string {
  return text
    .replace(/\\\(\s*(.+?)\s*\\\)/g, (_, formula: string) => "$" + formula + "$")
    .replace(/\\\[\s*([\s\S]+?)\s*\\\]/g, (_, formula: string) => ["", "$$", formula, "$$", ""].join("\n"))
    .replace(MONEY, (all, money?: string) => (money ? "\\$" : all));
}
