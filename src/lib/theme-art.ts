/**
 * @file theme-art.ts
 * @description The pictures in the themes' scenes (lib/theme-scenes.ts), drawn as SVG. Characters
 * face right, the way they travel.
 */
import { MAPLE_LEAF } from "./maple-leaf";

export interface Art { width: number; height: number; svg: string }

const art = (width: number, height: number, inside: string): Art => ({
  width,
  height,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 3}" height="${height * 3}" viewBox="0 0 ${width} ${height}">${inside}</svg>`,
});

/** Strokes with round ends: most of the thin parts below */
const line = (d: string, color: string, width = 2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

// ── Christmas ──────────────────────────────────────────────

export const sleigh = art(76, 50,
  // Sack of food
  `<path d="M9 24Q4 8 16 7Q29 6 29 24Z" fill="#9a6a38"/>${line("M12 9Q17 12 22 8", "#6f4a24", 1.6)}
   <path d="M13 7L9 1L13 0L18 6Z" fill="#e2b062"/><circle cx="21" cy="4" r="3.4" fill="#d9822b"/>
   ${line("M25 7L29 1", "#fff", 2.4)}${line("M25.6 6L26.6 4.6M27.8 2.8L28.6 1.6", "#d32f2f", 2.4)}
   <ellipse cx="42" cy="22" rx="10" ry="11" fill="#d32f2f"/>
   <path d="M32.5 25H51.5V28.5H32.5Z" fill="#2b2b2b"/><rect x="40" y="24.6" width="5" height="4.3" fill="#f2c14e"/>
   ${line("M44 17L55 20", "#d32f2f", 5)}<circle cx="56.5" cy="20.5" r="2.6" fill="#2f5d3a"/>
   <circle cx="43" cy="10" r="5" fill="#f3c6a5"/>
   <path d="M37.5 10.5Q38 19.5 45 18.5Q50.5 17 48.3 11Q44 14 41 10.5Z" fill="#fff"/>
   <circle cx="45.5" cy="9" r="0.8" fill="#333"/><circle cx="48.2" cy="10.6" r="1.2" fill="#e58f77"/>
   <path d="M37.5 7Q38 0 45 1.5Q49 3 48.5 6.5Z" fill="#d32f2f"/>${line("M41 2Q35 1 33.5 6", "#d32f2f", 3)}
   <circle cx="33" cy="7.5" r="2.2" fill="#fff"/>${line("M37.5 7.5L48.5 6.8", "#fff", 2.8)}`
  // Sleigh in front
  + `<path d="M5 19Q3 38 17 39H54Q66 38 69 22Q61 29 53 27Q46 25 30 26Q16 27 12 17Q8 13 5 19Z" fill="#a31621"/>
     ${line("M5 19Q8 13 12 17Q16 27 30 26Q46 25 53 27Q61 29 69 22", "#f2c14e", 2)}
     ${line("M20 39V45M50 39V45M8 45H58Q70 45 71 36", "#f2c14e", 2.2)}`);

const reindeer = (legs: string, nose: string) => art(46, 44,
  `${line(legs, "#7a4a24", 2.6)}
   <path d="M7 24Q4 21 5 18" fill="none" stroke="#f1e2cf" stroke-width="3" stroke-linecap="round"/>
   <ellipse cx="18" cy="25" rx="12" ry="6.5" fill="#9b6233"/>
   <path d="M23 24L30 11L36 15L29 29Z" fill="#9b6233"/><ellipse cx="36" cy="14" rx="6.5" ry="4.2" transform="rotate(14 36 14)" fill="#a96d3b"/>
   ${line("M32 9Q28 5 29 0M30 5L26 3M34 9Q35 4 39 1M35.5 5L39.5 5.5", "#d9b48a", 1.5)}
   <circle cx="36.5" cy="12.5" r="1" fill="#222"/><circle cx="42.3" cy="15.7" r="2.2" fill="${nose}"/>
   ${line("M25 20L32 25", "#d32f2f", 2.2)}`);

const gallop = ["M10 28L3 35M13 30L8 39M25 29L34 35M28 27L38 31", "M10 29L13 38M14 30L18 37M24 30L20 38M28 28L26 37"];
export const reindeers = gallop.map((legs) => reindeer(legs, "#4a2c17"));
export const leaders = gallop.map((legs) => reindeer(legs, "#ff3b30"));

export const parachute = art(36, 30,
  `<path d="M2 14Q4 1 18 1Q32 1 34 14Q30 11 26 14Q22 11 18 14Q14 11 10 14Q6 11 2 14Z" fill="#fff"/>
   <path d="M10 14Q10 3 18 1Q26 3 26 14Q22 11 18 14Q14 11 10 14Z" fill="#d32f2f"/>
   ${line("M2 14L17 29M10 14L17.5 29M26 14L18.5 29M34 14L19 29", "#a99", 0.7)}`);

/** What Santa delivers */
export const food = [
  // Gingerbread man
  art(28, 28, `${line("M14 13V18M14 13L6 12M14 13L22 12M14 18L9 25M14 18L19 25", "#b5692f", 6)}<circle cx="14" cy="6.5" r="5.5" fill="#b5692f"/>
    <circle cx="12" cy="6" r="0.9" fill="#fff"/><circle cx="16" cy="6" r="0.9" fill="#fff"/>${line("M12 8.5Q14 10 16 8.5M4.5 10.5V13.5M23.5 10.5V13.5", "#fff", 1)}
    <circle cx="14" cy="14" r="1" fill="#d32f2f"/><circle cx="14" cy="17.5" r="1" fill="#2e8b57"/>`),
  // Roast turkey
  art(32, 24, `<ellipse cx="16" cy="20" rx="15" ry="3" fill="#dfe6ea"/><path d="M5 18Q4 6 15 5Q26 5 26 18Z" fill="#b8651f"/><path d="M8 13Q10 7 16 7" fill="none" stroke="#e0964a" stroke-width="2" stroke-linecap="round"/>
    <path d="M17 18Q15 10 22 10Q27 11 25 17Z" fill="#cf7a2c"/>${line("M25 11L29 6", "#f6ead8", 2.6)}<circle cx="29.6" cy="4.8" r="1.8" fill="#f6ead8"/>
    ${line("M4 19Q7 16 9 19M22 19.5Q25 17 28 19", "#4f9d4a", 2)}`),
  // Christmas pudding
  art(28, 26, `<ellipse cx="14" cy="23" rx="12" ry="2.5" fill="#dfe6ea"/><path d="M3.5 14Q4 24 14 24Q24 24 24.5 14Z" fill="#5d3520"/><path d="M3.5 15Q3 5 14 5Q25 5 24.5 15Q22 19 20 15Q17 21 14 16Q11 20 9 15Q6 18 3.5 15Z" fill="#fff6e8"/>
    <path d="M14 5Q8 5 7 1Q12 0 14 5Q16 0 21 1Q20 5 14 5Z" fill="#2e8b57"/><circle cx="14" cy="4.5" r="1.9" fill="#d32f2f"/>`),
  // Candy cane
  art(20, 28, `${line("M6 26V9Q6 3 11 3Q16 3 16 9", "#fff", 5)}<path d="M6 26V9Q6 3 11 3Q16 3 16 9" fill="none" stroke="#d32f2f" stroke-width="5" stroke-dasharray="3 3.5"/>`),
  // Hot chocolate
  art(28, 28, `${line("M20 14Q27 13 25 19Q23 23 19 21", "#c62828", 2.5)}<path d="M4 11H21V21Q21 26 16 26H9Q4 26 4 21Z" fill="#d32f2f"/><ellipse cx="12.5" cy="11" rx="8.5" ry="3" fill="#5d3520"/>
    <rect x="8" y="8" width="4" height="4" rx="1" fill="#fff"/><rect x="13" y="8.5" width="4" height="3.5" rx="1" fill="#fff"/>${line("M9 5Q7 3 9 1M15 5Q13 3 15 1", "#b9c4c4", 1.2)}`),
];

// ── Halloween ──────────────────────────────────────────────

export const witch = art(84, 56,
  `${line("M4 41L80 35", "#a8743a", 2.6)}<path d="M22 39.5Q8 34 1 36Q3 42 0 47Q10 48 22 41Z" fill="#d9a441"/>${line("M20 36.5L20.5 42.5", "#8a5a22", 2)}
   <path d="M34 40Q24 34 18 22Q30 26 38 18L50 20Q54 30 52 39Z" fill="#7b4fc0"/>
   ${line("M47 25L60 35", "#7b4fc0", 5)}<circle cx="61.5" cy="35.5" r="2.6" fill="#9ccc65"/>${line("M46 39L52 47L57 47", "#4a2d7a", 3.2)}
   <path d="M36 17Q30 22 31 29Q37 28 41 21Z" fill="#ff8f2e"/>
   <circle cx="46" cy="15" r="6" fill="#9ccc65"/><path d="M51 14L56.5 17.5L50.5 18Z" fill="#8bbd54"/><circle cx="48.5" cy="13.5" r="1" fill="#222"/>
   <path d="M39 10Q40 2 32 0Q46 -1 51 8Z" fill="#5a3694"/>${line("M35 12.5L55 7.5", "#5a3694", 3.2)}${line("M40 9L50.5 6.5", "#ff8f2e", 2.4)}`);

export const pumpkin = art(46, 40,
  `${line("M23 9Q22 4 27 2", "#5d8a3a", 3.6)}<ellipse cx="12" cy="24" rx="11" ry="14" fill="#d96c10"/><ellipse cx="34" cy="24" rx="11" ry="14" fill="#d96c10"/><ellipse cx="23" cy="24" rx="12" ry="15.5" fill="#f0821e"/>`);

/** The pumpkin's face on its own, so its candle can flicker */
export const pumpkinFace = art(46, 40,
  `<path d="M11 20L16 13L20 20ZM26 20L30 13L35 20ZM21 25L23 21.5L25 25ZM9 26Q23 31 37 26Q34 36 28 35.5V32.5H24V36H19V33H15V35Q11 33 9 26Z" fill="#ffe27a"/>`);

export const ghost = art(32, 40,
  `<path d="M3 37V16Q3 2 16 2Q29 2 29 16V37L24.7 33L20.3 38L16 33L11.7 38L7.3 33Z" fill="#fff" stroke="#b9a9cf" stroke-width="1"/><ellipse cx="11.5" cy="15" rx="2.2" ry="3" fill="#35243f"/><ellipse cx="20.5" cy="15" rx="2.2" ry="3" fill="#35243f"/><ellipse cx="16" cy="22.5" rx="2.5" ry="3.2" fill="#35243f"/>`);

const candy = (color: string) => art(28, 14,
  `<path d="M8 7L1 1.5V12.5ZM20 7L27 1.5V12.5Z" fill="${color}"/><circle cx="14" cy="7" r="6.5" fill="${color}"/>${line("M11 3Q15 7 11 11M15.5 2.5Q19.5 7 15.5 11.5", "#fff", 1.6)}`);
export const candies = ["#ff8f2e", "#8e5fd6", "#5fae4a"].map(candy);

// ── Lunar New Year ─────────────────────────────────────────

export const lantern = art(40, 62,
  `<rect x="13" y="4" width="14" height="5" rx="1" fill="#e9b13a"/><ellipse cx="20" cy="22" rx="18" ry="14.5" fill="#d3261c"/>
   ${line("M20 8V36M12 9.5Q4 22 12 34.5M28 9.5Q36 22 28 34.5", "#f0b840", 1.2)}<rect x="13" y="35" width="14" height="5" rx="1" fill="#e9b13a"/>${line("M17 41V56M20 41V60M23 41V56", "#e2453a", 1.5)}`);

export const dragonHead = art(56, 50,
  `${line("M22 12Q16 4 8 5M28 9Q26 1 18 0", "#f0b840", 3.2)}
   <path d="M4 20Q0 32 8 40Q12 36 16 40Q18 34 22 36V12Q8 10 4 20Z" fill="#f0b840"/>
   <path d="M12 26Q12 10 28 10Q36 10 40 17Q50 16 54 22Q54 27 46 28L30 30Q44 32 48 30Q48 40 34 40Q14 42 12 26Z" fill="#d3261c"/>
   <path d="M32 30L50 28L47 33.5Q40 35 32 30Z" fill="#7d120d"/><path d="M39 28.5L41 32L43 28.2ZM46 27.5L47.5 30.5L49.5 26.5Z" fill="#fff"/>
   <circle cx="31" cy="17" r="5" fill="#fff"/><circle cx="32.5" cy="17" r="2.4" fill="#222"/>${line("M25 11Q31 7 37 12", "#f0b840", 2.6)}<circle cx="50" cy="20.5" r="1.2" fill="#7d120d"/>
   ${line("M46 28Q54 34 51 42M40 40Q42 46 38 49", "#f0b840", 1.8)}`);

// ── Canada Day ─────────────────────────────────────────────

const leaf = (color: string) => art(24, 24, `<path d="${MAPLE_LEAF}" transform="translate(12 12) scale(0.0059)" fill="${color}"/>`);
export const leaves = ["#d52b1e", "#e4572e", "#b71c1c"].map(leaf);

// ── Toronto Winter ─────────────────────────────────────────

const windows = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => `<rect x="${from + i * 14}" y="9" width="11" height="9" rx="1.5" fill="#ffe7a3"/>`).join("");
export const streetcar = art(150, 36,
  `${line("M60 6L70 1H82", "#7b8790", 1.5)}<rect x="1" y="5" width="70" height="25" rx="4" fill="#d5241c"/><path d="M79 5H137Q147 6 149 22V26Q149 30 145 30H79Z" fill="#d5241c"/><rect x="70" y="8" width="10" height="20" fill="#565f66"/>
   ${windows(6, 4)}${windows(83, 3)}<path d="M126 9H137Q142 10 144 18H126Z" fill="#cfe8f5"/>
   <path d="M1 21.5H70V24H1ZM80 21.5H148.5L149 24H80Z" fill="#fff"/><circle cx="146" cy="26.5" r="1.6" fill="#fff6c9"/>
   <g fill="#2f363b"><circle cx="14" cy="31" r="4"/><circle cx="26" cy="31" r="4"/><circle cx="54" cy="31" r="4"/><circle cx="94" cy="31" r="4"/><circle cx="122" cy="31" r="4"/><circle cx="134" cy="31" r="4"/></g>`);

// ── Cherry Blossom ─────────────────────────────────────────

const blossom = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((turn) => `<ellipse cy="${-r * 0.62}" rx="${r * 0.46}" ry="${r * 0.6}" transform="rotate(${turn})" fill="${turn % 144 ? "#f9b8cd" : "#f7a6c1"}"/>`).join("")}<circle r="${r * 0.28}" fill="#d8527f"/></g>`;

/** Grows in from the right edge */
export const branch = art(230, 110,
  `${line("M230 14Q170 20 130 40T30 66", "#7a5240", 5)}${line("M150 32Q130 60 92 84M190 20Q180 48 160 70M80 57Q60 44 44 40", "#7a5240", 3)}
   ${line("M30 66L16 70M92 84L84 92M160 70L156 80", "#7a5240", 2)}
   <path d="M118 44Q110 32 98 34Q104 46 118 44ZM176 26Q172 12 160 10Q162 24 176 26ZM104 76Q112 88 124 86Q118 74 104 76Z" fill="#8bb866"/>
   ${blossom(30, 66, 13)}${blossom(48, 38, 11)}${blossom(74, 60, 12)}${blossom(92, 86, 13)}${blossom(126, 40, 12)}${blossom(142, 58, 10)}${blossom(160, 76, 13)}${blossom(182, 34, 11)}${blossom(206, 18, 13)}${blossom(14, 72, 8)}${blossom(110, 70, 8)}`);

// ── Space ──────────────────────────────────────────────────

export const rocket = art(64, 32,
  `<path d="M16 9L4 2Q3 9 9 13ZM16 23L4 30Q3 23 9 19Z" fill="#e0503f"/><path d="M8 11Q6 16 8 21L20 25Q46 28 62 16Q46 4 20 7Z" fill="#eceef8"/><path d="M47 9.5Q55 11.5 62 16Q55 20.5 47 22.5Q50 16 47 9.5Z" fill="#e0503f"/>
   <circle cx="35" cy="16" r="5" fill="#8a90b8"/><circle cx="35" cy="16" r="3.5" fill="#6fd0f5"/>${line("M19 8Q16 16 19 24", "#8a90b8", 1.5)}`);

export const planet = art(120, 80,
  `<path d="M12 56Q-4 72 24 68Q60 62 98 34Q126 12 104 14Q98 14 90 18" fill="none" stroke="#c9a2f5" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="40" r="27" fill="#8466d8"/>
   <path d="M35 30Q60 38 84 27L86.5 36Q60 48 33 39Z" fill="#9f85e8"/><path d="M40 58Q62 60 82 50Q78 58 73 63Q55 70 40 58Z" fill="#6f51c4"/>
   ${line("M14 60Q8 69 25 66.5Q60 60 97 33Q116 18 106 16.5", "#e2c9ff", 4)}`);
