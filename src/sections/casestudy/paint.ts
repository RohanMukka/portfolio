import type { Theme } from "../../lib/theme";
import { HALF_D, HALF_W, TALL, type Kind, type Part, type System } from "./system";
import type { Eye, Spot } from "./view";

// Draws a system (system.ts) on a 2D canvas: a floor of lights, roads with
// packets on them, and a block for each part with a small model of what it
// does on top.

type RGB = [number, number, number];
type Ink = { floor: RGB; top: RGB; inlay: RGB; side: RGB; edge: RGB; road: RGB; pale: RGB; warm: RGB; hot: RGB };
const INKS: Record<Theme, Ink> = {
  dark: { floor: [92, 118, 190], top: [198, 180, 236], inlay: [178, 158, 222], side: [30, 28, 78], edge: [226, 214, 255], road: [52, 48, 98], pale: [169, 204, 255], warm: [255, 206, 170], hot: [255, 126, 46] },
  light: { floor: [90, 110, 170], top: [232, 222, 248], inlay: [214, 201, 238], side: [30, 30, 86], edge: [255, 255, 255], road: [203, 194, 226], pale: [74, 116, 238], warm: [255, 224, 200], hot: [226, 98, 30] },
};
const TEXT: RGB = [250, 247, 255];
const QUIET: RGB = [196, 190, 236];
const NIGHT: RGB = [28, 27, 84];
const IVORY: RGB = [255, 246, 230];
const SHADOW: RGB = [96, 74, 160];
/** What each model is made of: its own colour, and a lighter one. The same
    ones as in Skills' tower. */
const MADE: Record<Kind, [RGB, RGB]> = {
  docs: [[120, 150, 246], IVORY],
  screen: [[74, 116, 238], [143, 182, 255]],
  store: [[74, 116, 238], [143, 182, 255]],
  cloud: [[138, 108, 255], [255, 176, 120]],
  mind: [[242, 106, 22], [255, 208, 138]],
  words: [[63, 174, 134], IVORY],
  bars: [[242, 184, 75], [242, 106, 22]],
  fork: [[63, 174, 134], [143, 240, 200]],
  gate: [[74, 116, 238], IVORY],
  queue: [[255, 127, 166], [242, 184, 75]],
  people: [[242, 106, 22], [255, 214, 178]],
  loop: [[63, 174, 134], [143, 240, 200]],
};
const blend = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = ([r, g, b]: RGB, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

type Corner = [x: number, z: number];
const round = (hw: number, hd: number, r: number): Corner[] => {
  const out: Corner[] = [];
  const corners: [number, number, number][] = [[hw - r, hd - r, 0], [-hw + r, hd - r, 1], [-hw + r, -hd + r, 2], [hw - r, -hd + r, 3]];
  for (const [x, z, q] of corners) for (let i = 0; i <= 4; i++) out.push([x + r * Math.cos((q + i / 4) * (Math.PI / 2)), z + r * Math.sin((q + i / 4) * (Math.PI / 2))]);
  return out;
};
const disc = (r: number, n = 20): Corner[] => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]);
const BLOCK = round(HALF_W, HALF_D, 0.2);
const INLAY = round(HALF_W - 0.13, HALF_D - 0.13, 0.12);
const DISC = disc(0.46);
const HEAD = disc(0.15, 12);
const BODY = disc(0.2, 12);

/** Points spread evenly over a ball. */
const BALL = Array.from({ length: 90 }, (_, i): [number, number, number] => {
  const y = 1 - (2 * (i + 0.5)) / 90;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963;
  return [r * Math.cos(a), y, r * Math.sin(a)];
});
const CLOUD = BALL.map(([x, y, z], i): [number, number, number] => {
  const r = 0.35 + 0.65 * ((i * 0.618) % 1);
  return [x * r, y * r, z * r];
});

export type Look = {
  system: System;
  eye: Eye;
  theme: Theme;
  width: number;
  height: number;
  /** 0 to 1 for each part: out of the floor, and lit. */
  built: number[];
  lit: number[];
  /** 0 to 1 for each road: how far it's lit. */
  roadLit: number[];
  /** 0 to 1 for a road that's there without its blocks: he's on it. */
  trod?: number[];
  time: number;
  /** Only the parts' names, larger: seen from further away. */
  names?: boolean;
  /** Someone standing in it, drawn at his depth. */
  figure?: { d: number; draw: () => void } | null;
};

export const paint = (c: CanvasRenderingContext2D, look: Look) => {
  const { system, eye, theme, width, height, built, lit, roadLit, trod, time, names } = look;
  const ink = INKS[theme];
  const dark = theme === "dark";

  const trace = (points: Spot[]) => {
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  };
  /** An upright solid: its outline on the floor round (x, z), from y0 to y1. */
  const prism = (shape: Corner[], x: number, z: number, y0: number, y1: number, top: RGB, side: RGB, edge: string | null) => {
    const low = shape.map(([a, b]) => eye(x + a, y0, z + b));
    const high = shape.map(([a, b]) => eye(x + a, y1, z + b));
    for (let i = 0; i < shape.length; i++) {
      const j = (i + 1) % shape.length;
      const [a, b, d] = [low[i], low[j], high[j]];
      if ((b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) <= 0) continue; // faces away
      const nx = shape[j][1] - shape[i][1];
      const nz = shape[i][0] - shape[j][0];
      const face = blend(side, top, 0.06 + 0.22 * Math.max(0, (nx * 0.55 + nz * 0.35) / (Math.hypot(nx, nz) || 1)));
      c.fillStyle = c.strokeStyle = css(face);
      c.lineWidth = 0.7;
      trace([a, b, d, high[i]]);
      c.fill();
      c.stroke();
    }
    trace(high);
    c.fillStyle = css(top);
    c.fill();
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = 1.1;
      c.stroke();
    }
    return high;
  };
  const dot = (p: Spot, r: number, colour: string) => {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(p.x, p.y, Math.max(0.5, r * p.s), 0, 7);
    c.fill();
  };

  // ---- the floor ----
  const { middle, reach } = system;
  const wide = reach + 7;
  const GAP = 0.62;
  for (let x = middle.x - wide; x < middle.x + wide; x += GAP)
    for (let z = middle.z - wide; z < middle.z + wide; z += GAP) {
      const p = eye(x, 0, z);
      if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) continue;
      const fade = 1 - Math.hypot(x - middle.x, z - middle.z) / wide;
      if (fade <= 0.02) continue;
      const r = Math.max(1.3, p.s * 0.022);
      c.fillStyle = css(ink.floor, fade * (dark ? 0.75 : 0.5));
      c.fillRect(p.x - r / 2, p.y - r / 2, r, r);
    }

  // ---- the roads ----
  const builtOf = (id: string) => built[system.parts.findIndex((p) => p.id === id)];
  system.roads.forEach((road, i) => {
    const there = Math.max(Math.min(builtOf(road.from), builtOf(road.to)), trod?.[i] ?? 0);
    if (there <= 0.02) return;
    const line = road.points.map((p) => eye(p.x, 0, p.z));
    const stroke = (colour: string, w: number) => {
      c.beginPath();
      line.forEach((p, k) => (k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.strokeStyle = colour;
      c.lineWidth = w;
      c.stroke();
    };
    const s = line.reduce((n, p) => n + p.s, 0) / line.length;
    const on = roadLit[i];
    c.lineJoin = c.lineCap = "round";
    stroke(css(ink.road, there), s * 0.34);
    stroke(css(blend(ink.pale, ink.hot, on), there * (0.3 + 0.6 * on)), Math.max(1, s * 0.022));
    // Packets, the way the data goes.
    const long = road.points.slice(1).map((p, k) => Math.hypot(p.x - road.points[k].x, p.z - road.points[k].z));
    const all = long.reduce((a, b) => a + b, 0);
    const n = Math.max(2, Math.round(all / 1.1));
    for (let k = 0; k < n; k++) {
      let far = (((k / n + time * 0.16 + i * 0.13) % 1) + 1) % 1;
      far *= all;
      let leg = 0;
      while (leg < long.length - 1 && far > long[leg]) far -= long[leg++];
      const [a, b] = [road.points[leg], road.points[leg + 1]];
      const t = far / long[leg];
      const p = eye(a.x + (b.x - a.x) * t, 0.04, a.z + (b.z - a.z) * t);
      if (on > 0.05 && dark) dot(p, 0.13, css(ink.hot, 0.16 * on * there));
      dot(p, 0.045 + 0.02 * on, css(blend(ink.pale, ink.hot, on), there * (0.55 + 0.45 * on)));
    }
  });

  // ---- the blocks, far to near ----
  const model = (part: Part, y: number) => {
    const x = part.x + 0.42;
    const z = part.z - 0.12;
    const [blue, pale] = MADE[part.kind];
    const deep = blend(blue, NIGHT, 0.5);
    const line = css(IVORY, 0.35);
    const t = time;
    const kinds: Record<Kind, () => void> = {
      docs: () => {
        for (let i = 0; i < 4; i++) prism(round(0.4, 0.3, 0.05), x + (i % 2 ? 0.05 : -0.04), z + (i % 2 ? -0.03 : 0.04), y + 0.02 + i * 0.15, y + 0.1 + i * 0.15, i === 3 ? pale : blend(blue, pale, 0.3), deep, line);
        for (let i = 0; i < 3; i++) {
          const [a, b] = [eye(x - 0.24, y + 0.56, z - 0.12 + i * 0.13), eye(x + (i === 2 ? 0.05 : 0.28), y + 0.56, z - 0.12 + i * 0.13)];
          c.strokeStyle = css(deep, 0.9);
          c.lineWidth = a.s * 0.035;
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          c.stroke();
        }
      },
      screen: () => {
        prism(round(0.22, 0.12, 0.04), x, z, y, y + 0.12, blue, deep, null);
        prism(round(0.62, 0.05, 0.02), x, z, y + 0.12, y + 0.95, IVORY, NIGHT, null);
        const at = (a: number, b: number) => eye(x + a, y + b, z + 0.055);
        const bar = (a: number, b: number, w: number, colour: RGB) => {
          trace([at(a, b), at(a + w, b), at(a + w, b - 0.1), at(a, b - 0.1)]);
          c.fillStyle = css(colour);
          c.fill();
        };
        bar(-0.5, 0.84, 0.55, IVORY);
        bar(-0.12, 0.66, 0.62, blue);
        bar(-0.5, 0.48, 0.75, IVORY);
        bar(-0.5, 0.32, 0.2 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.6)), [255, 138, 61]);
      },
      store: () => {
        for (let i = 0; i < 3; i++) prism(DISC, x, z, y + 0.03 + i * 0.27, y + 0.24 + i * 0.27, i === 2 ? pale : blue, deep, line);
      },
      cloud: () => ball(CLOUD, 0.55, 0.32),
      mind: () => {
        ball(BALL, 0.44, 0.7);
        dot(eye(x, y + 0.6, z), 0.13, css(pale));
        dot(eye(x, y + 0.6, z), 0.3, css(blue, 0.25));
      },
      words: () => {
        // Word tiles; the ones that match stand up.
        for (let r = 0; r < 3; r++)
          for (let k = 0; k < 4; k++) {
            const hit = (r * 4 + k) % 5 === 1;
            prism(round(0.12, 0.09, 0.03), x - 0.45 + k * 0.3, z - 0.28 + r * 0.28, y, y + (hit ? 0.42 : 0.1), hit ? pale : blue, hit ? blend(pale, NIGHT, 0.35) : deep, null);
          }
      },
      bars: () => {
        // A ranking, tallest first.
        [0.95, 0.72, 0.54, 0.36].forEach((h, i) => prism(round(0.12, 0.2, 0.04), x - 0.48 + i * 0.32, z, y, y + h, i ? blue : pale, blend(i ? blue : pale, NIGHT, 0.4), line));
      },
      fork: () => {
        prism(disc(0.16, 12), x, z, y, y + 0.5, blue, deep, null);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * 2 * Math.PI + 0.5;
          const [p, q] = [eye(x, y + 0.5, z), eye(x + 0.48 * Math.cos(a), y + 0.86, z + 0.4 * Math.sin(a))];
          c.strokeStyle = css(blue);
          c.lineWidth = p.s * 0.09;
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(q.x, q.y);
          c.stroke();
          dot(q, 0.12, css(pale));
        }
      },
      gate: () => {
        prism(round(0.09, 0.14, 0.03), x - 0.42, z, y, y + 0.8, blue, deep, null);
        prism(round(0.09, 0.14, 0.03), x + 0.42, z, y, y + 0.8, blue, deep, null);
        prism(round(0.56, 0.17, 0.04), x, z, y + 0.8, y + 0.95, pale, deep, line);
        const [a, b] = [eye(x - 0.33, y + 0.38, z), eye(x + 0.33, y + 0.38, z)];
        c.strokeStyle = css(ink.hot);
        c.lineWidth = a.s * 0.06;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.stroke();
      },
      queue: () => {
        for (let r = 0; r < 3; r++)
          for (let k = 0; k < 4; k++) {
            const f = (((k / 4 + t * (0.12 + r * 0.05)) % 1) + 1) % 1;
            const size = Math.min(1, f * 6, (1 - f) * 6);
            if (size > 0.05) prism(round(0.1 * size, 0.09 * size, 0.02 * size), x - 0.55 + f * 1.1, z - 0.3 + r * 0.29, y, y + 0.22 * size, r % 2 ? blue : pale, blend(r % 2 ? blue : pale, NIGHT, 0.45), null);
          }
      },
      people: () => {
        for (const [dx, dz, h] of [[-0.32, -0.12, 0.42], [0.1, 0.14, 0.5], [0.44, -0.16, 0.4]]) {
          prism(BODY, x + dx, z + dz, y, y + h, blue, deep, null);
          prism(HEAD, x + dx, z + dz, y + h + 0.05, y + h + 0.3, pale, blend(pale, deep, 0.6), null);
        }
      },
      loop: () => {
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * 2 * Math.PI + t * 0.5;
          const p = eye(x + 0.45 * Math.cos(a), y + 0.55 + 0.42 * Math.sin(a), z);
          dot(p, 0.03 + (0.05 * i) / 22, css(blend(blue, pale, i / 22), 0.3 + (0.7 * i) / 22));
        }
      },
    };
    const ball = (points: [number, number, number][], r: number, links: number) => {
      const [cs, sn] = [Math.cos(t * 0.35), Math.sin(t * 0.35)];
      const spots = points.map(([a, b, d]) => eye(x + r * (a * cs + d * sn), y + 0.62 + r * b, z + r * (d * cs - a * sn)));
      const near = eye(x, y + 0.6, z).d;
      c.strokeStyle = css(blue, links * 0.6);
      c.lineWidth = 0.8;
      c.beginPath();
      for (let i = 0; i + 8 < spots.length; i += 3) {
        c.moveTo(spots[i].x, spots[i].y);
        c.lineTo(spots[i + 8].x, spots[i + 8].y);
      }
      c.stroke();
      spots.forEach((p, i) => dot(p, p.d < near ? 0.035 : 0.022, css(i % 6 ? blue : pale, p.d < near ? 1 : 0.5)));
    };
    // Its shadow on the block.
    trace(round(0.52, 0.3, 0.2).map(([a, b]) => eye(x + a + 0.06, y, z + b + 0.05)));
    c.fillStyle = css(SHADOW, 0.3);
    c.fill();
    kinds[part.kind]();
  };

  /** Lettering on the block's front face, lying in its plane. */
  const sign = (part: Part, y: number, on: number) => {
    const z = part.z + HALF_D + 0.002;
    const left = part.x - HALF_W + (names ? 0.12 : 0.18);
    const o = eye(left, y, z);
    const right = eye(left + 1, y, z);
    const up = eye(left, y + 0.5, z);
    c.save();
    // One unit of the face to 100 of the text's own.
    c.transform((right.x - o.x) / 100, (right.y - o.y) / 100, (o.x - up.x) / 50, (o.y - up.y) / 50, o.x, o.y);
    c.textBaseline = "alphabetic";
    c.fillStyle = css(TEXT);
    c.font = `700 ${names ? 40 : 24}px "Inter Tight", "Inter Tight Fallback", system-ui, sans-serif`;
    c.fillText(part.label, 0, names ? -17 : -32, names ? 236 : 224);
    if (part.sub && !names) {
      c.fillStyle = css(blend(QUIET, [255, 170, 110], on));
      c.font = `500 15.5px "Inter", "Inter Fallback", system-ui, sans-serif`;
      c.fillText(part.sub, 0, -11.5, 224);
    }
    c.restore();
  };

  const things = system.parts.map((part, i) => {
    const b = built[i];
    return {
      d: eye(part.x, 0, part.z).d,
      draw: () => {
        if (b <= 0.01) return;
        const on = lit[i];
        const y = -1.6 * (1 - b);
        c.globalAlpha = Math.min(1, b * 1.6);
        // Light on the floor round a lit block.
        if (on > 0.02) {
          const p = eye(part.x, 0, part.z);
          c.save();
          c.translate(p.x, p.y);
          c.scale(1, 0.55);
          const glow = c.createRadialGradient(0, 0, p.s * 0.6, 0, 0, p.s * 2.6);
          glow.addColorStop(0, css(ink.hot, (dark ? 0.34 : 0.22) * on));
          glow.addColorStop(1, css(ink.hot, 0));
          c.fillStyle = glow;
          c.fillRect(-p.s * 2.6, -p.s * 2.6, p.s * 5.2, p.s * 5.2);
          c.restore();
        }
        prism(BLOCK, part.x, part.z, y, y + TALL, blend(ink.top, ink.warm, on), ink.side, css(blend(ink.edge, ink.hot, on), 0.7 + 0.3 * on));
        trace(INLAY.map(([a, b]) => eye(part.x + a, y + TALL, part.z + b)));
        c.fillStyle = css(blend(ink.inlay, ink.warm, on * 0.75));
        c.fill();
        sign(part, y, on);
        model(part, y + TALL);
        c.globalAlpha = 1;
      },
    };
  });
  if (look.figure) things.push(look.figure);
  things.sort((a, b) => b.d - a.d).forEach((thing) => thing.draw());
};
