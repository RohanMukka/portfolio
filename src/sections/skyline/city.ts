// The footer's city: where the letters of ROHAN MUKKA stand, as towers. The
// graphics card builds them (buildings.ts); without one they're drawn here as
// dots, once per size and theme, into sprites the scene moves.

import type { Theme } from "../../lib/theme";

const NAME = "ROHAN MUKKA";
// How tall each letter stands, so the name has a skyline.
const RISE = [0.88, 1, 0.8, 0.94, 0.84, 0, 0.92, 0.78, 1, 0.86, 0.96];
const COLOURS: Record<Theme, { tower: string; back: string; lit: string; strength: number }> = {
  dark: { tower: "#5b86ff", back: "#6f7fc0", lit: "#ff9a4d", strength: 1 },
  light: { tower: "#1d3fbf", back: "#6d7fb5", lit: "#c45c26", strength: 0.9 },
};

export type Tower = {
  left: number;
  right: number;
  top: number;
  /** A solid spot on the letter's top edge, to land on or hook. */
  perch: number;
  /** Every window, for when the letter lights up. */
  windows: [number, number][];
  sprite: HTMLCanvasElement;
  at: [number, number];
};

export type City = {
  name: string;
  width: number;
  height: number;
  base: number;
  /** The dots' spacing. */
  pitch: number;
  towers: Tower[];
  behind: HTMLCanvasElement;
  lit: string;
  tower: string;
};

const random = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const layer = (width: number, height: number, ratio: number, read = false) => {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.ceil(width * ratio));
  el.height = Math.max(1, Math.ceil(height * ratio));
  const ctx = el.getContext("2d", { willReadFrequently: read })!;
  ctx.scale(ratio, ratio);
  return { el, ctx };
};

// The more strokes a letter has, the lighter it's cut, so they stay apart;
// lighter again on a phone, where a letter is a dozen dots across.
export const cut = (letter: string, small: boolean) => `${(small ? 560 : 780) - (letter === "M" ? 260 : letter === "N" ? 160 : 0)} 200px "Inter Tight", Inter, sans-serif`;

/** Where a letter's dots go: a grid of `cols` by `rows`, filled or not. */
const rasterise = (letter: string, cols: number, rows: number, font: string) => {
  const { ctx } = layer(cols, rows, 1, true);
  ctx.font = font;
  const m = ctx.measureText(letter);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  ctx.setTransform(cols / w, 0, 0, rows / h, 0, 0);
  ctx.fillText(letter, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  const data = ctx.getImageData(0, 0, cols, rows).data;
  return (x: number, y: number) => x >= 0 && y >= 0 && x < cols && y < rows && data[(y * cols + x) * 4 + 3] > 120;
};

/** `dots`: draws it all as dots too, for where buildings.ts can't. */
export const buildCity = (width: number, height: number, ratio: number, theme: Theme, dots: boolean): City => {
  const colours = COLOURS[theme];
  const small = width < 700;
  const pitch = small ? 2.2 : Math.max(4, width / 380);
  const dot = pitch * (small ? 0.66 : 0.56);
  const base = height - 10;
  const tallest = height * (small ? 0.45 : 0.56);
  const centre = { x: width / 2, y: base - height * 0.2 };
  /** A point pushed back into the picture. */
  const back = (x: number, y: number, depth: number): [number, number] => {
    const s = 1 / (1 + depth);
    return [centre.x + (x - centre.x) * s, centre.y + (y - centre.y) * s];
  };
  const next = random(20240801);

  // The floor's near rows and the plain blocks, behind everything.
  const { el: behind, ctx: far } = dots ? layer(width, height, ratio) : layer(1, 1, 1);
  far.fillStyle = colours.back;
  for (let row = 0; dots && row < 7; row++) {
    far.globalAlpha = 0.34 * (1 - row / 8) * colours.strength;
    for (let x = -width; x < width * 2; x += pitch * 6) {
      const [px, py] = back(x, base, row * 0.28);
      if (px > 0 && px < width) far.fillRect(px, py, dot * 1.6 / (1 + row * 0.2), dot * 0.8);
    }
  }
  for (let x = width * 0.02; dots && x < width * 0.97; ) {
    const w = width * (small ? 0.07 : 0.035) * (0.7 + next() * 0.9);
    const h = tallest * (0.35 + next() * 0.72);
    const [, floor] = back(0, base, 0.7);
    for (let i = 0; i < w / pitch - 1; i++) {
      for (let j = 0; j < h / pitch; j++) {
        const window = i % 3 === 1 && j % 4 === 2;
        far.globalAlpha = (window && next() < 0.12 ? 0.5 : 0.13) * colours.strength * (0.5 + 0.5 * (j / (h / pitch)));
        far.fillStyle = far.globalAlpha > 0.2 ? colours.lit : colours.back;
        far.fillRect(x + i * pitch, floor - j * pitch, dot, dot);
      }
    }
    x += w + width * 0.012 * next() + pitch;
  }

  // The letters, as wide as they naturally are.
  const { ctx: ruler } = layer(1, 1, 1);
  const natural = [...NAME].map((c) => {
    ruler.font = cut(c, small);
    const m = ruler.measureText(c);
    return c === " " ? 70 : (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * (c === "M" ? 1.12 : 1);
  });
  const gap = small ? 34 : 26;
  const margin = small ? 20 : 56;
  const unit = (width - margin * 2) / (natural.reduce((a, b) => a + b, 0) + gap * (NAME.length - 1));

  let x = margin;
  const towers: Tower[] = [];
  [...NAME].forEach((letter, i) => {
    const w = natural[i] * unit;
    if (letter !== " ") {
      const cols = Math.max(5, Math.round(w / pitch));
      const rows = Math.round((tallest * RISE[i]) / pitch);
      const on = rasterise(letter, cols, rows, cut(letter, small));
      const top = base - rows * pitch;
      const spot = (c: number, r: number): [number, number] => [x + c * pitch, top + r * pitch];

      const depth = small ? 0.12 : 0.2;
      const [bl] = back(x, base, depth);
      const [br] = back(x + w, base, depth);
      const from = Math.min(x, bl) - 2;
      const { el: sprite, ctx } = dots ? layer(Math.max(x + w, br) + 2 - from, rows * pitch + pitch, ratio) : layer(1, 1, 1);
      ctx.translate(-from, -top);

      // The sides, going back from the letter's outline.
      ctx.fillStyle = colours.tower;
      const steps = small ? 5 : 9;
      for (let k = steps; dots && k > 0; k--) {
        ctx.globalAlpha = (small ? 0.2 : 0.25) * (1 - k / (steps + 2)) * colours.strength;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (!on(c, r) || (on(c - 1, r) && on(c + 1, r) && on(c, r - 1) && on(c, r + 1))) continue;
            const [px, py] = back(...spot(c, r), (depth * k) / steps);
            ctx.fillRect(px, py, dot * 0.8, dot * 0.8);
          }
        }
      }
      // The front: bright at its edges and towards the top, windows inside.
      const windows: [number, number][] = [];
      for (let r = 0; dots && r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!on(c, r)) continue;
          const edge = !(on(c - 1, r) && on(c + 1, r) && on(c, r - 1) && on(c, r + 1));
          const window = !edge && c % 2 === 1 && r % 3 === 1;
          if (window) windows.push(spot(c, r));
          const lit = window && next() < 0.2;
          ctx.globalAlpha = lit ? 0.95 : (edge ? 0.95 : 0.62 - 0.3 * (r / rows)) * colours.strength;
          ctx.fillStyle = lit ? colours.lit : colours.tower;
          ctx.fillRect(...spot(c, r), dot, dot);
        }
      }

      // The solid part of the top edge nearest the middle.
      let perch = cols / 2;
      let best = Infinity;
      for (let c = 0; c < cols; c++) {
        if (!on(c, 1)) continue;
        let end = c;
        while (on(end + 1, 1)) end++;
        const mid = (c + end + 1) / 2;
        if (Math.abs(mid - cols / 2) < best) [best, perch] = [Math.abs(mid - cols / 2), mid];
        c = end;
      }
      towers.push({ left: x, right: x + w, top, perch: x + perch * pitch, windows, sprite, at: [from, top] });
    }
    x += w + gap * unit;
  });

  return { name: NAME, width, height, base, pitch, towers, behind, lit: colours.lit, tower: colours.tower };
};
