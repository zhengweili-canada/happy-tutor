/**
 * @file theme-scenes.ts
 * @description The moving scene of each theme (lib/themes.ts), drawn on the canvas behind the page
 * by components/ThemeScene.tsx. The browser downloads this file only once a theme is on.
 *
 * A scene is a function that moves everything on by some seconds and draws it. Most have the same
 * three layers: something still, many small things that drift, and a character that crosses now and
 * then. Things are drawn softer where the text is (stage.soft), so the page stays easy to read.
 */
import type { ThemeId } from "./themes";
import * as pictures from "./theme-art";
import type { Art } from "./theme-art";

export interface Stage {
  pen: CanvasRenderingContext2D;
  /** The canvas, in CSS pixels: the window, less the chat's sidebar */
  width: number;
  height: number;
  /** Under the page's own top bar, or 0 when it has none */
  top: number;
  /** What things stand on: the bottom of the window */
  ground: number;
  /** Seconds since the scene began */
  time: number;
  /** Colors from app/themes.css */
  scene: string;
  speck: string;
  glow: string;
  /** Where the column of text is */
  left: number;
  right: number;
  /** The text fills the width, as on a phone, so there are no empty margins to use */
  narrow: boolean;
  /** How strongly to draw at x: 1 in the empty margins, less where the text is */
  soft: (x: number) => number;
  /** How strongly to draw what's at the top: 1 while that strip is empty, less once a chat or the page's text is in it */
  clear: number;
}

export type Scene = (stage: Stage, seconds: number) => void;

const TURN = Math.PI * 2;
const between = (from: number, to: number) => from + Math.random() * (to - from);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

// ── Pictures ───────────────────────────────────────────────

/** Each picture is drawn from its SVG once, at three times its size, so it's sharp and quick to draw */
const ready = new Map<Art, HTMLCanvasElement>();

async function load(art: Art) {
  if (ready.has(art)) return;
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(art.svg)}`;
  await image.decode();
  const copy = document.createElement("canvas");
  copy.width = art.width * 3;
  copy.height = art.height * 3;
  copy.getContext("2d")!.drawImage(image, 0, 0, copy.width, copy.height);
  ready.set(art, copy);
}

interface Look { scale?: number; turn?: number; alpha?: number; squash?: number }

/** Draws a picture with its middle at x, y */
function put({ pen }: Stage, art: Art, x: number, y: number, { scale = 1, turn = 0, alpha = 1, squash = 1 }: Look = {}) {
  const image = ready.get(art);
  if (!image) return;
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.scale(scale * squash, scale);
  pen.globalAlpha = alpha;
  pen.drawImage(image, -art.width / 2, -art.height / 2, art.width, art.height);
  pen.restore();
}

function dot({ pen }: Stage, x: number, y: number, size: number, color: string, alpha = 1) {
  pen.globalAlpha = alpha;
  pen.fillStyle = color;
  pen.beginPath();
  pen.arc(x, y, size, 0, TURN);
  pen.fill();
  pen.globalAlpha = 1;
}

/** What's in the strip at the top is drawn here first, so all of it can be faded as one */
let strip: CanvasRenderingContext2D | null = null;
const STRIP = 260;

function inStrip(stage: Stage, draw: (stage: Stage) => void) {
  if (stage.clear === 1) return draw(stage);
  const sharp = stage.pen.getTransform().a;
  strip ??= document.createElement("canvas").getContext("2d");
  if (!strip) return;
  // Setting the size also clears it
  strip.canvas.width = Math.round(stage.width * sharp);
  strip.canvas.height = STRIP * sharp;
  strip.setTransform(sharp, 0, 0, sharp, 0, 0);
  draw({ ...stage, pen: strip });
  stage.pen.globalAlpha = stage.clear;
  stage.pen.drawImage(strip.canvas, 0, 0, stage.width, STRIP);
  stage.pen.globalAlpha = 1;
}

/** A scene's character: a scene of its own, drawn in the strip */
const character = (draw: Scene): Scene => (stage, seconds) => inStrip(stage, (inside) => draw(inside, seconds));

// ── Shared parts ───────────────────────────────────────────

interface Speck { x: number; y: number; size: number; pace: number; phase: number; kind: number }

/** Things that drift down over the whole window, more of them on a bigger one */
function drifting(most: number, fall: number, wind: number, draw: (stage: Stage, speck: Speck, x: number, y: number) => void): Scene {
  // Places are parts of the window, from 0 to 1, so they still fit after it's resized
  const specks: Speck[] = Array.from({ length: most }, () => ({
    x: Math.random(), y: Math.random(), size: Math.random(), pace: between(0.6, 1.4), phase: between(0, TURN), kind: Math.random(),
  }));
  return (stage, seconds) => {
    const { width, height, time } = stage;
    const count = Math.min(most, Math.ceil((width * height) / 1_300_000 * most));
    for (const speck of specks.slice(0, count)) {
      speck.y += (fall * speck.pace * seconds) / height;
      speck.x += (wind * speck.pace * seconds) / width;
      if (speck.y > 1.05) [speck.x, speck.y] = [Math.random(), -0.05];
      if (speck.x > 1.05) speck.x = -0.05;
      draw(stage, speck, speck.x * width + Math.sin(time * speck.pace + speck.phase) * 18, speck.y * height);
    }
  };
}

const snow = (most: number) => drifting(most, 38, 8, (stage, { size, kind }, x, y) =>
  dot(stage, x, y, 1.2 + size * 2.2, stage.speck, (0.45 + kind * 0.5) * stage.soft(x)));

/** Something that travels from left to right, waits off screen, and comes again. Gives where its front is. */
function crossing(speed: number, length: number, rest: number, first = 1) {
  let x = 0;
  let wait = first;
  return ({ width }: Stage, seconds: number): number | undefined => {
    if (wait > 0) {
      wait -= seconds;
      return undefined;
    }
    x += speed * seconds;
    if (x > width + length) [x, wait] = [0, rest];
    return x;
  };
}

/** Things that fall from a character until they leave the window */
function falling(speed: number, draw: (stage: Stage, x: number, y: number, art: Art, swing: number) => void) {
  let things: { x: number; y: number; art: Art; phase: number }[] = [];
  return {
    drop: (x: number, y: number, art: Art) => things.push({ x, y, art, phase: between(0, TURN) }),
    run(stage: Stage, seconds: number) {
      things = things.filter((thing) => thing.y < stage.height + 40);
      for (const thing of things) {
        thing.y += speed * seconds;
        const swing = Math.sin(stage.time * 1.6 + thing.phase);
        draw(stage, thing.x + swing * 10, thing.y, thing.art, swing);
      }
    },
  };
}

function fireworks(rest: number): Scene {
  let sparks: { x: number; y: number; dx: number; dy: number; age: number; color: number }[] = [];
  let rockets: { x: number; y: number; to: number }[] = [];
  let next = 0.5;
  return (stage, seconds) => {
    const { pen, width, height, ground } = stage;
    next -= seconds;
    if (next <= 0) {
      next = between(rest * 0.6, rest * 1.4);
      rockets.push({ x: between(0.08, 0.92) * width, y: ground, to: between(0.15, 0.5) * height });
    }
    for (const rocket of rockets) {
      rocket.y -= height * 0.6 * seconds;
      dot(stage, rocket.x, rocket.y, 2, stage.glow, stage.soft(rocket.x));
      if (rocket.y > rocket.to) continue;
      const force = between(70, 120);
      const color = Math.random();
      for (let i = 0; i < 44; i++) {
        const angle = (i / 44) * TURN;
        const push = force * (i % 2 ? 1 : 0.6);
        sparks.push({ x: rocket.x, y: rocket.y, dx: Math.cos(angle) * push, dy: Math.sin(angle) * push, age: 0, color });
      }
    }
    rockets = rockets.filter((rocket) => rocket.y > rocket.to);
    sparks = sparks.filter((spark) => spark.age < 1.8);
    pen.lineWidth = 2;
    pen.lineCap = "round";
    sparks.forEach((spark, i) => {
      spark.age += seconds;
      spark.dx *= 1 - 1.1 * seconds;
      spark.dy += 26 * seconds - 1.1 * spark.dy * seconds;
      spark.x += spark.dx * seconds;
      spark.y += spark.dy * seconds;
      pen.globalAlpha = (1 - spark.age / 1.8) * stage.soft(spark.x);
      pen.strokeStyle = (spark.color < 0.5) === (i % 2 === 0) ? stage.speck : stage.glow;
      pen.beginPath();
      pen.moveTo(spark.x, spark.y);
      pen.lineTo(spark.x - spark.dx * 0.09, spark.y - spark.dy * 0.09);
      pen.stroke();
    });
    pen.globalAlpha = 1;
  };
}

/** A small flying shape made of two wings, such as a bat or a goose */
function wings(stage: Stage, x: number, y: number, size: number, flap: number, color: string, alpha: number) {
  const { pen } = stage;
  pen.save();
  pen.translate(x, y);
  pen.globalAlpha = alpha;
  pen.fillStyle = color;
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(0, -size * 0.12);
    pen.quadraticCurveTo(side * size * 0.45, -size * (0.25 + flap * 0.35), side * size, -size * flap * 0.55);
    pen.quadraticCurveTo(side * size * 0.75, size * 0.05, side * size * 0.62, size * 0.22 - size * flap * 0.2);
    pen.quadraticCurveTo(side * size * 0.45, size * 0.02, side * size * 0.3, size * 0.26);
    pen.quadraticCurveTo(side * size * 0.15, size * 0.08, 0, size * 0.26);
    pen.fill();
  }
  pen.beginPath();
  pen.ellipse(0, size * 0.05, size * 0.13, size * 0.24, 0, 0, TURN);
  pen.moveTo(-size * 0.12, -size * 0.12);
  pen.lineTo(-size * 0.09, -size * 0.34);
  pen.lineTo(0, -size * 0.18);
  pen.lineTo(size * 0.09, -size * 0.34);
  pen.lineTo(size * 0.12, -size * 0.12);
  pen.fill();
  pen.restore();
}

/** How high characters fly: just under the top bar, above the page's first line. Never so high that the window cuts them off. */
const sky = (stage: Stage) => Math.max(44, stage.top + 30);

// ── The scenes ─────────────────────────────────────────────

/** Snow, and Santa's sleigh dropping food by parachute */
function christmas(): Scene {
  const flakes = snow(110);
  const fly = crossing(95, 260, 12);
  const food = falling(42, (stage, x, y, art, swing) => {
    const alpha = stage.soft(x) ** 1.2;
    put(stage, pictures.parachute, x, y - 26, { turn: swing * 0.12, alpha });
    put(stage, art, x - swing * 2, y, { turn: swing * 0.2, alpha });
  });
  let next = 0;

  const santa = character((stage, seconds) => {
    const { pen, time, width } = stage;
    const front = fly(stage, seconds);
    if (front === undefined) return;
    const height = (behind: number) => sky(stage) + Math.sin(time * 1.4 - behind / 90) * 7;
    const sack = front - 190;
    next -= seconds;
    if (next <= 0 && sack > 20 && sack < width - 20) {
      food.drop(sack, sky(stage) + 40, pick(pictures.food));
      next = between(1.1, 1.9);
    }
    // Reins, then the three reindeer, then the sleigh
    pen.strokeStyle = "#c62828";
    pen.lineWidth = 1.4;
    pen.beginPath();
    pen.moveTo(front - 24, height(24));
    for (const behind of [64, 104, 146]) pen.lineTo(front - behind, height(behind));
    pen.stroke();
    for (const [i, behind] of [24, 64, 104].entries()) {
      const step = Math.floor(time * 5 + i * 0.5) % 2;
      put(stage, (i === 0 ? pictures.leaders : pictures.reindeers)[step], front - behind, height(behind), { turn: Math.cos(time * 1.4 - behind / 90) * 0.08 });
    }
    put(stage, pictures.sleigh, front - 172, height(172), { turn: Math.cos(time * 1.4 - 1.9) * 0.06 });
  });

  return (stage, seconds) => {
    flakes(stage, seconds);
    food.run(stage, seconds);
    santa(stage, seconds);
  };
}

/** A big moon, bats, ghosts and lit pumpkins, and a witch who drops candy */
function halloween(): Scene {
  const bats = Array.from({ length: 9 }, () => ({ x: Math.random(), y: between(0.1, 0.75), size: between(9, 17), pace: between(0.7, 1.3), phase: between(0, TURN) }));
  const ghosts = [{ x: 0.12, y: 0.62, phase: 0 }, { x: 0.93, y: 0.42, phase: 2.6 }];
  const patch = [{ x: 0.03, scale: 1.1 }, { x: 0.075, scale: 0.75 }, { x: 0.9, scale: 0.8 }, { x: 0.955, scale: 1.25 }];
  const fly = crossing(110, 100, 11);
  const candy = falling(75, (stage, x, y, art, swing) => put(stage, art, x, y, { turn: swing * 1.6, alpha: stage.soft(x) }));
  let next = 0;

  const rider = character((stage, seconds) => {
    const { time, width } = stage;
    const front = fly(stage, seconds);
    if (front === undefined) return;
    const y = sky(stage) + Math.sin(time * 1.7) * 9;
    next -= seconds;
    if (next <= 0 && front > 70 && front < width) {
      candy.drop(front - 40, y + 24, pick(pictures.candies));
      next = between(0.7, 1.3);
    }
    put(stage, pictures.witch, front - 42, y, { turn: Math.cos(time * 1.7) * 0.1 });
  });

  return (stage, seconds) => {
    const { width, height, time, ground } = stage;
    dot(stage, width * 0.78, height * 0.34, Math.min(width, height) * 0.2, stage.scene);
    for (const bat of bats) {
      bat.x += (34 * bat.pace * seconds) / width;
      if (bat.x > 1.05) [bat.x, bat.y] = [-0.05, between(0.1, 0.75)];
      const x = bat.x * width;
      wings(stage, x, bat.y * height + Math.sin(time * 1.3 + bat.phase) * 24, bat.size, Math.sin(time * 11 * bat.pace + bat.phase), stage.speck, 0.85 * stage.soft(x));
    }
    for (const { x, y, phase } of ghosts) {
      const at = x * width + Math.sin(time * 0.35 + phase) * 40;
      put(stage, pictures.ghost, at, y * height + Math.sin(time * 0.9 + phase) * 22, { alpha: 0.8 * stage.soft(at), turn: Math.sin(time * 0.7 + phase) * 0.1 });
    }
    for (const [i, { x, scale }] of patch.entries()) {
      const at = x * width;
      const flicker = 0.72 + 0.28 * Math.sin(time * 9 + i * 2) * Math.sin(time * 5.3 + i);
      const alpha = 0.3 + stage.soft(at) * 0.7;
      put(stage, pictures.pumpkin, at, ground - 19 * scale, { scale, alpha });
      put(stage, pictures.pumpkinFace, at, ground - 19 * scale, { scale, alpha: alpha * flicker });
    }
    candy.run(stage, seconds);
    rider(stage, seconds);
  };
}

/** Swaying lanterns, small fireworks, and a dragon chasing its pearl */
function lunarNewYear(): Scene {
  const bursts = fireworks(3.4);
  const fly = crossing(80, 360, 9);

  const dragon = character((stage, seconds) => {
    const { pen, time } = stage;
    const front = fly(stage, seconds);
    if (front === undefined) return;
    const height = (behind: number) => sky(stage) + 6 + Math.sin((front - behind) / 42 + time * 1.2) * 13;
    // From the tail to the neck, so each part covers the one behind it
    for (let i = 26; i >= 0; i--) {
      const behind = 74 + i * 9.5;
      const size = 11 * (1 - (i / 26) ** 2 * 0.75);
      const [x, y] = [front - behind, height(behind)];
      if (i % 2 === 0) {
        pen.fillStyle = "#f0b840";
        pen.beginPath();
        pen.moveTo(x - 6, y - size * 0.7);
        pen.lineTo(x - 5, y - size - 7);
        pen.lineTo(x + 5, y - size * 0.7);
        pen.fill();
      }
      dot(stage, x, y, size, i % 2 ? "#d3261c" : "#b91d15");
      dot(stage, x, y + size * 0.35, size * 0.5, "#f0b840");
    }
    put(stage, pictures.dragonHead, front - 50, height(50) - 4, { turn: Math.cos((front - 50) / 42 + time * 1.2) * 0.22 });
    dot(stage, front - 6, height(6) - 2, 9, "#fff3c4", 0.35);
    dot(stage, front - 6, height(6) - 2, 5.5, "#ffe9a0");
  });

  return (stage, seconds) => {
    const { pen, time, width, top, left, right, narrow } = stage;
    bursts(stage, seconds);
    // They hang where the page is empty: in the margins beside the text
    const places = narrow ? [[width - 26, 26], [width - 66, 10]] : [[left - 28, 60], [right + 28, 34], [left - 84, 20], [right + 84, 90], [left - 146, 90], [right + 146, 40]];
    for (const [i, [x, drop]] of places.entries()) {
      if (x < 20 || x > width - 16) continue;
      const turn = Math.sin(time * 1.1 + i * 1.7) * 0.1;
      const scale = narrow ? 0.7 : 0.9;
      pen.save();
      pen.translate(x, top);
      pen.rotate(turn);
      // The string comes from the window's edge: the top bar here has no solid edge to hang from
      pen.strokeStyle = "#e9b13a";
      pen.lineWidth = 1.5;
      pen.beginPath();
      pen.moveTo(0, -top);
      pen.lineTo(0, drop);
      pen.stroke();
      put(stage, pictures.lantern, 0, drop + 26 * scale, { scale, alpha: narrow ? 0.7 : 1 });
      pen.restore();
    }
    dragon(stage, seconds);
  };
}

/** Fireworks, falling maple leaves, and geese flying in a V */
function canadaDay(): Scene {
  const bursts = fireworks(1.9);
  const maple = drifting(20, 30, 12, (stage, { size, kind, pace, phase }, x, y) =>
    put(stage, pictures.leaves[Math.floor(kind * 3)], x, y, {
      scale: 0.55 + size * 0.6, turn: stage.time * 0.5 * pace + phase, squash: Math.cos(stage.time * pace + phase), alpha: 0.9 * stage.soft(x),
    }));
  const fly = crossing(75, 240, 10);

  const geese = character((stage, seconds) => {
    const { pen, time } = stage;
    const front = fly(stage, seconds);
    if (front === undefined) return;
    for (const row of [3, 2, 1, 0]) {
      for (const side of row === 0 ? [0] : [-1, 1]) {
        const x = front - 24 - row * 38;
        const y = sky(stage) + 2 + side * row * 7 + Math.sin(time * 1.2 + row) * 3;
        const flap = Math.sin(time * 6 + row * 0.9 + side);
        // Body, black neck and head with a white cheek, then the wing
        pen.strokeStyle = pen.fillStyle = "#8a7462";
        pen.lineCap = "round";
        pen.beginPath();
        pen.ellipse(x, y, 11, 4.2, 0, 0, TURN);
        pen.fill();
        dot(stage, x - 9, y, 2.6, "#f3ece4");
        pen.strokeStyle = "#3a3432";
        pen.lineWidth = 3;
        pen.beginPath();
        pen.moveTo(x + 9, y - 1);
        pen.lineTo(x + 19, y - 4);
        pen.stroke();
        dot(stage, x + 20, y - 4.5, 2.6, "#3a3432");
        dot(stage, x + 19, y - 3.6, 1.2, "#fff");
        pen.fillStyle = "#6b5848";
        pen.beginPath();
        pen.moveTo(x + 5, y - 1);
        pen.quadraticCurveTo(x + 1, y - 12 * flap, x - 8, y - 17 * flap);
        pen.quadraticCurveTo(x - 7, y - 6 * flap, x - 6, y);
        pen.fill();
      }
    }
  });

  return (stage, seconds) => {
    bursts(stage, seconds);
    maple(stage, seconds);
    geese(stage, seconds);
  };
}

/** Snow over the Toronto skyline, with a streetcar going by */
function torontoWinter(): Scene {
  const flakes = snow(130);
  const ride = crossing(70, 170, 9);
  // Buildings: left edge and width as parts of the window, and height before scaling
  const buildings = [
    [0, 0.05, 60], [0.045, 0.045, 105], [0.1, 0.05, 80], [0.155, 0.035, 135], [0.2, 0.055, 95], [0.27, 0.04, 70],
    [0.42, 0.05, 90], [0.475, 0.05, 165], [0.53, 0.04, 200], [0.575, 0.05, 150], [0.63, 0.045, 215], [0.68, 0.05, 130],
    [0.735, 0.04, 175], [0.78, 0.055, 110], [0.84, 0.04, 140], [0.885, 0.05, 85], [0.94, 0.06, 115],
  ];
  return (stage, seconds) => {
    const { pen, width, ground, time } = stage;
    const tall = Math.min(1.25, Math.max(0.7, width / 1200));
    const up = (high: number) => ground - high * tall;
    pen.fillStyle = stage.scene;
    for (const [x, wide, high] of buildings) pen.fillRect(x * width, up(high), wide * width, high * tall);
    // The dome beside the CN Tower
    pen.beginPath();
    pen.ellipse(width * 0.295, ground, 74 * tall, 52 * tall, 0, Math.PI, TURN);
    pen.fill();
    const tower = width * 0.375;
    pen.beginPath();
    pen.moveTo(tower - 15 * tall, ground);
    pen.quadraticCurveTo(tower - 5 * tall, up(110), tower - 4 * tall, up(238));
    for (const [x, y] of [[-15, 246], [-17, 254], [-12, 264], [-5, 268], [-3.5, 312], [-5, 315], [-4, 320], [-1.5, 324], [-0.7, 382], [0.7, 382], [1.5, 324], [4, 320], [5, 315], [3.5, 312], [5, 268], [12, 264], [17, 254], [15, 246], [4, 238]]) {
      pen.lineTo(tower + x * tall, up(y));
    }
    pen.quadraticCurveTo(tower + 5 * tall, up(110), tower + 15 * tall, ground);
    pen.fill();
    // Lit windows, the same ones every time
    for (const [b, [x, wide, high]] of buildings.entries()) {
      const across = Math.max(1, Math.floor((wide * width - 8) / 12));
      for (let i = 0; i < across * Math.floor(high / 16); i++) {
        if ((i * 7 + b * 5) % 11 > 2) continue;
        const wx = x * width + 6 + (i % across) * 12;
        pen.globalAlpha = 0.6 * stage.soft(wx) * (0.75 + 0.25 * Math.sin(time * 0.8 + i + b));
        pen.fillStyle = stage.glow;
        pen.fillRect(wx, up(high - 8 - Math.floor(i / across) * 16), 4, 5);
      }
    }
    pen.globalAlpha = 1;
    dot(stage, tower, up(384), 2.4, "#ff5a4f", 0.5 + 0.5 * Math.sin(time * 2.5));
    const front = ride(stage, seconds);
    // Softer while it passes the note under the message box
    if (front !== undefined) put(stage, pictures.streetcar, front - 75, ground - 16, { alpha: 1.6 * stage.soft(front - 75) - 0.6 });
    flakes(stage, seconds);
  };
}

/** Falling petals, a branch in flower, and two butterflies */
function cherryBlossom(): Scene {
  const petals = drifting(60, 34, 22, (stage, { size, kind, pace, phase }, x, y) => {
    const { pen, time } = stage;
    const long = 4 + size * 4;
    pen.save();
    pen.translate(x, y);
    pen.rotate(time * 0.8 * pace + phase);
    pen.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(time * pace * 1.3 + phase)));
    pen.globalAlpha = (0.55 + kind * 0.4) * stage.soft(x);
    pen.fillStyle = stage.speck;
    // A petal with the small notch at its tip
    pen.beginPath();
    pen.moveTo(-long, 0);
    pen.bezierCurveTo(-long * 0.4, -long, long * 0.7, -long * 0.9, long, -long * 0.25);
    pen.lineTo(long * 0.7, 0);
    pen.lineTo(long, long * 0.25);
    pen.bezierCurveTo(long * 0.7, long * 0.9, -long * 0.4, long, -long, 0);
    pen.fill();
    pen.restore();
  });
  const butterflies = [{ color: "#e8a13c", phase: 0 }, { color: "#8f7be0", phase: 3.4 }];
  return (stage, seconds) => {
    const { pen, width, height, time, top, right, narrow } = stage;
    const scale = narrow ? 0.55 : Math.min(1.5, Math.max(0.85, (width - right) / 150));
    inStrip(stage, (inside) => put(inside, pictures.branch, width - 113 * scale, top + 50 * scale, { scale, turn: Math.sin(time * 0.7) * 0.015 }));
    petals(stage, seconds);
    for (const { color, phase } of butterflies) {
      const at = time * 0.13 + phase;
      const x = width * (0.5 + 0.47 * Math.sin(at));
      const y = height * (0.52 + 0.3 * Math.sin(at * 2.3 + phase)) + Math.sin(time * 3 + phase) * 6;
      const open = 0.25 + 0.75 * Math.abs(Math.sin(time * 8 + phase));
      pen.fillStyle = color;
      pen.globalAlpha = 0.4 + stage.soft(x) * 0.5;
      for (const side of [-1, 1]) {
        pen.beginPath();
        pen.ellipse(x + side * 5.5 * open, y - 3.5, 6 * open, 6.5, side * 0.5, 0, TURN);
        pen.ellipse(x + side * 4 * open, y + 5, 4 * open, 4.5, side * -0.4, 0, TURN);
        pen.fill();
      }
      pen.fillStyle = "#5a4650";
      pen.fillRect(x - 0.9, y - 6, 1.8, 13);
      pen.globalAlpha = 1;
    }
  };
}

function gear({ pen }: Stage, x: number, y: number, size: number, teeth: number, turn: number) {
  pen.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const angle = turn + ((i - 0.5) / (teeth * 4)) * TURN;
    const out = i % 4 < 2 ? size + 6 : size - 6;
    pen.lineTo(x + Math.cos(angle) * out, y + Math.sin(angle) * out);
  }
  pen.closePath();
  for (const ring of [size * 0.66, size * 0.2]) {
    pen.moveTo(x + ring, y);
    pen.arc(x, y, ring, 0, TURN);
  }
  for (let i = 0; i < 5; i++) {
    const angle = turn + (i / 5) * TURN;
    pen.moveTo(x + Math.cos(angle) * size * 0.2, y + Math.sin(angle) * size * 0.2);
    pen.lineTo(x + Math.cos(angle) * size * 0.66, y + Math.sin(angle) * size * 0.66);
  }
  pen.stroke();
}

/** Drawing paper, two turning gears, and a survey drone with its position */
function blueprint(): Scene {
  const fly = crossing(85, 60, 8);

  const drone = character((stage, seconds) => {
    const { pen, time } = stage;
    const front = fly(stage, seconds);
    if (front === undefined) return;
    const dx = front - 30;
    const dy = sky(stage) + Math.sin(time * 1.5) * 6;
    pen.strokeStyle = pen.fillStyle = stage.glow;
    pen.lineWidth = 1.8;
    pen.lineCap = "round";
    pen.beginPath();
    pen.rect(dx - 10, dy - 4, 20, 9);
    for (const side of [-1, 1]) {
      pen.moveTo(dx + side * 10, dy);
      pen.lineTo(dx + side * 26, dy - 5);
      pen.lineTo(dx + side * 26, dy - 10);
      const spin = 13 * Math.cos(time * 22 + side);
      pen.moveTo(dx + side * 26 - spin, dy - 10);
      pen.lineTo(dx + side * 26 + spin, dy - 10);
      pen.moveTo(dx + side * 7, dy + 5);
      pen.lineTo(dx + side * 11, dy + 12);
    }
    pen.stroke();
    dot(stage, dx, dy + 8, 2.4, stage.glow);
    // The scan below it, and its position as on a drawing
    pen.globalAlpha = 0.12;
    pen.beginPath();
    pen.moveTo(dx, dy + 10);
    pen.lineTo(dx - 34 + Math.sin(time * 3) * 14, dy + 110);
    pen.lineTo(dx + 34 + Math.sin(time * 3) * 14, dy + 110);
    pen.fill();
    pen.globalAlpha = 0.9;
    pen.font = "10px ui-monospace, Menlo, monospace";
    pen.fillText(`x ${String(Math.round(dx)).padStart(4, "0")}`, dx - 80, dy - 3);
    pen.fillText(`y ${String(Math.round(dy)).padStart(4, "0")}`, dx - 80, dy + 9);
    pen.globalAlpha = 1;
  });

  return (stage, seconds) => {
    const { pen, width, height, time, ground } = stage;
    pen.strokeStyle = stage.scene;
    pen.lineCap = "butt";
    for (const [gap, wide] of [[28, 1], [140, 2.5]]) {
      pen.lineWidth = wide;
      pen.beginPath();
      for (let x = gap; x < width; x += gap) pen.rect(x, 0, 0, height);
      for (let y = gap; y < height; y += gap) pen.rect(0, y, width, 0);
      pen.stroke();
    }

    // 16 and 10 teeth: the small gear turns 1.6 times as fast, the other way, so the teeth mesh
    pen.strokeStyle = stage.speck;
    pen.lineWidth = 1.5;
    const [x, y] = [width - 74, ground - 84];
    pen.globalAlpha = 0.35 + 0.4 * stage.soft(x);
    const turn = time * 0.25;
    gear(stage, x, y, 64, 16, turn);
    gear(stage, x - 104, y, 40, 10, Math.PI - turn * 1.6 + TURN / 20);
    pen.setLineDash([10, 4, 2, 4]);
    pen.beginPath();
    pen.moveTo(x - 160, y);
    pen.lineTo(x + 74, y);
    pen.moveTo(x, y - 80);
    pen.lineTo(x, y + 80);
    pen.moveTo(x - 104, y - 56);
    pen.lineTo(x - 104, y + 56);
    pen.stroke();
    pen.setLineDash([]);
    pen.globalAlpha = 1;

    drone(stage, seconds);
  };
}

/** Twinkling stars that slowly pass, a ringed planet, shooting stars and a rocket */
function space(): Scene {
  const stars = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), size: Math.random() ** 3, phase: between(0, TURN) }));
  const fly = crossing(120, 120, 10);
  const smoke: { x: number; y: number; age: number }[] = [];
  let shooting = { x: 0, y: 0, age: 9 };
  let next = 2;

  const ship = character((stage, seconds) => {
    const { pen, time } = stage;
    const front = fly(stage, seconds);
    const y = sky(stage) + Math.sin(time * 1.1) * 8;
    if (front !== undefined && seconds > 0) smoke.push({ x: front - 66, y: y + between(-2, 2), age: 0 });
    while (smoke[0]?.age > 1.4) smoke.shift();
    for (const puff of smoke) {
      puff.age += seconds;
      dot(stage, puff.x, puff.y, 2 + puff.age * 6, puff.age < 0.25 ? stage.glow : stage.speck, 0.3 * (1 - puff.age / 1.45));
    }
    if (front === undefined) return;
    const flame = 12 + Math.sin(time * 40) * 4;
    pen.fillStyle = stage.glow;
    pen.beginPath();
    pen.moveTo(front - 56, y - 5);
    pen.quadraticCurveTo(front - 60 - flame * 0.5, y - 5, front - 58 - flame, y);
    pen.quadraticCurveTo(front - 60 - flame * 0.5, y + 5, front - 56, y + 5);
    pen.fill();
    put(stage, pictures.rocket, front - 32, y, { turn: Math.cos(time * 1.1) * 0.06 });
  });

  return (stage, seconds) => {
    const { pen, width, height, time, top, right } = stage;
    const count = Math.min(stars.length, Math.ceil((width * height) / 8000));
    for (const { x, y, size, phase } of stars.slice(0, count)) {
      const at = ((x + time * 0.0012 * (1 + size * 3)) % 1) * width;
      dot(stage, at, y * height, 0.7 + size * 1.7, stage.speck, (0.5 + 0.45 * Math.sin(time * 1.4 + phase)) * (0.3 + 0.7 * stage.soft(at)));
    }
    const px = width - right > 110 ? right + (width - right) / 2 : width - 62;
    put(stage, pictures.planet, px, top + (height - top) * 0.84 + Math.sin(time * 0.4) * 6, { alpha: 0.25 + 0.6 * stage.soft(px), turn: Math.sin(time * 0.2) * 0.05 });

    next -= seconds;
    if (next <= 0) {
      shooting = { x: between(0.1, 0.8) * width, y: between(0.1, 0.45) * height, age: 0 };
      next = between(3, 7);
    }
    shooting.age += seconds;
    if (shooting.age < 0.9) {
      const [x, y] = [shooting.x + shooting.age * 420, shooting.y + shooting.age * 190];
      const tail = pen.createLinearGradient(x, y, x - 90, y - 41);
      tail.addColorStop(0, stage.glow);
      tail.addColorStop(1, "transparent");
      pen.strokeStyle = tail;
      pen.lineWidth = 2;
      pen.globalAlpha = Math.sin((shooting.age / 0.9) * Math.PI) * 0.9;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x - 90, y - 41);
      pen.stroke();
      pen.globalAlpha = 1;
    }

    ship(stage, seconds);
  };
}

/** Every theme's scene, and the pictures it needs loaded first */
export const scenes: Record<ThemeId, { make: () => Scene; art: Art[] }> = {
  christmas: { make: christmas, art: [pictures.sleigh, ...pictures.reindeers, ...pictures.leaders, pictures.parachute, ...pictures.food] },
  halloween: { make: halloween, art: [pictures.witch, pictures.pumpkin, pictures.pumpkinFace, pictures.ghost, ...pictures.candies] },
  "lunar-new-year": { make: lunarNewYear, art: [pictures.lantern, pictures.dragonHead] },
  "canada-day": { make: canadaDay, art: pictures.leaves },
  "toronto-winter": { make: torontoWinter, art: [pictures.streetcar] },
  "cherry-blossom": { make: cherryBlossom, art: [pictures.branch] },
  blueprint: { make: blueprint, art: [] },
  space: { make: space, art: [pictures.rocket, pictures.planet] },
};

export async function openScene(theme: ThemeId): Promise<Scene> {
  const { make, art } = scenes[theme];
  await Promise.all(art.map(load));
  return make();
}
