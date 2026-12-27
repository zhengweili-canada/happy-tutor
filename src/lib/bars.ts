/**
 * Bar models for word problems. The tutor only writes how many equal units each
 * bar has and the app draws them, because models draw text boxes unevenly:
 *
 *   ```bars
 *   Tarts: 3 sold, 2 left
 *   Ann: 2, + $6
 *   unit = 24
 *   ```
 */
export interface BarPart {
  /** Number of equal units, or null for an extra amount that isn't measured in units ("+ $6"). */
  units: number | null;
  label: string;
}

export interface BarModel {
  rows: Array<{ name: string; parts: BarPart[] }>;
  /** Text before the first bar, such as "After". */
  title: string;
  /** Value of one unit, or "?" while it is still to be found. */
  unit: string;
  /** Lines that aren't bars, shown as they are. */
  notes: string[];
}

function parsePart(text: string): BarPart | null {
  if (/^\+\s*\S/.test(text)) return { units: null, label: `+ ${text.slice(1).trim()}` };
  const m = /^(\d{1,3})(?:\s+(?:equal\s+)?(?:units?|parts?)\b)?\s*(.*)$/i.exec(text);
  const units = Number(m?.[1]);
  // "2.5" and "3/4" aren't whole units. "3 sold", "3 (sold)", "5 - $12" and "5 = 40" are.
  if (!m || units < 1 || (m[2] && !/^([\p{L}(]|[-–−=]\s*\S)/u.test(m[2]))) return null;
  return { units, label: m[2].replace(/^\((.*)\)$/, "$1") };
}

/**
 * One model per heading ("Before:", "After:"), because their units can differ in size.
 * Empty when there is no bar to draw (also while the first line is still streaming in).
 */
export function parseBars(text: string): BarModel[] {
  const start = (title = ""): BarModel => ({ title, rows: [], unit: "?", notes: [] });
  let model = start();
  const models = [model];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const unit = /^(?:1\s+)?unit\s*=\s*(.+)$/i.exec(line);
    if (unit) {
      model.unit = unit[1].trim();
      continue;
    }
    // A heading: "After adding 12:" or just "After".
    if (/\p{L}.*:$|^\p{L}[\p{L}\s()'’-]*$/u.test(line)) {
      const title = line.replace(/\s*:$/, "");
      if (model.rows.length || model.title) models.push((model = start(title)));
      else model.title = title;
      continue;
    }
    // A name needs a letter: "3 : 5" is a ratio, not a bar called 3.
    const row = /^(?=[^:]*\p{L})([^:]{1,40}):\s*(.+)$/u.exec(line);
    // "3 sold, 2 left" and "2 + $6" are lists of parts; "5, - $12" is one part with something taken away.
    const parts = row?.[2].replace(/\s*,\s*(?=[-–−])/g, " ").replace(/\s*,?\s*\+\s*/g, ", + ").split(/,\s+/).filter(Boolean).map(parsePart) ?? [];
    if (row && parts.length && parts.every((p) => p !== null)) model.rows.push({ name: row[1].trim(), parts });
    else model.notes.push(line);
  }
  const drawn = models.filter((m) => m.rows.some((r) => r.parts.some((p) => p.units)));
  // Text from a heading that has no bars still has to be shown somewhere.
  for (const m of models) if (drawn.length && !drawn.includes(m)) drawn[0].notes.push(...m.notes);
  return drawn;
}

/** The rows of a model that can be opened as an activity: two or three plain bars of whole units, short enough to move by hand. */
export function movableRows(model: BarModel): Array<{ name: string; units: number }> | null {
  const rows = model.rows.map((r) => ({ name: r.name, units: r.parts.length === 1 && !r.parts[0].label ? r.parts[0].units : null }));
  const ok = rows.length >= 2 && rows.length <= 3 && rows.every((r) => r.units !== null && r.units <= 12);
  return ok ? (rows as Array<{ name: string; units: number }>) : null;
}

/** Length of a bar in units. An extra amount is drawn one unit long. */
export const barLength = (parts: BarPart[]) => parts.reduce((n, p) => n + (p.units ?? 1), 0);
