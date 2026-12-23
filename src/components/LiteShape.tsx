import React, { useEffect, useRef } from "react";
import { useTheme } from "../lib/theme";
import type { LiteShapeName } from "./LiteStill";

// Lite mode's stills (LiteStill.tsx): the 3D stage's shapes
// (src/stage/particles.ts) as dots on a square canvas, painted once.

type Vec = [number, number, number];
type Dot = { at: Vec; hue: number; alpha: number; size: number };

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const onSphere = (random: () => number): Vec => {
  const z = random() * 2 - 1;
  const a = random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), r * Math.sin(a), z];
};
const add = (a: Vec, b: Vec, by = 1): Vec => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const mix = (a: Vec, b: Vec, t: number): Vec => add(a, add(b, a, -1), t);
const turn = ([x, y, z]: Vec, tilt: number, spin: number): Vec => {
  const [u, w] = [x * Math.cos(spin) + z * Math.sin(spin), -x * Math.sin(spin) + z * Math.cos(spin)];
  return [u, y * Math.cos(tilt) - w * Math.sin(tilt), y * Math.sin(tilt) + w * Math.cos(tilt)];
};

// Points joined by lines of dots: the network of projects and the crystal.
const lattice = (random: () => number, points: Vec[], edges: number[][], perPoint: number, perEdge: number, glow: number): Dot[] => [
  ...points.flatMap((p) =>
    Array.from({ length: perPoint }, () => {
      const out = random() ** 1.6;
      return { at: add(p, onSphere(random), glow * out), hue: 0.15 + random() * 0.25, alpha: 0.95 - out * 0.6, size: 1.2 };
    }),
  ),
  ...edges.flatMap(([a, b]) =>
    Array.from({ length: perEdge }, () => ({ at: add(mix(points[a], points[b], random()), onSphere(random), 0.03), hue: 0.05 + random() * 0.6, alpha: 0.45, size: 0.9 })),
  ),
];

const P = (1 + Math.sqrt(5)) / 2;
const ICO: Vec[] = [[-1, P, 0], [1, P, 0], [-1, -P, 0], [1, -P, 0], [0, -1, P], [0, 1, P], [0, -1, -P], [0, 1, -P], [P, 0, -1], [P, 0, 1], [-P, 0, -1], [-P, 0, 1]];
const ICO_EDGES = ICO.flatMap((a, i) => ICO.map((b, j) => [i, j, Math.hypot(...add(a, b, -1))]).filter(([, j, d]) => j > i && d < 2.1));

// Each shape's dots, and how far it reaches from its middle.
const SHAPES: Record<LiteShapeName, (random: () => number) => { dots: Dot[]; reach: number }> = {
  network: (random) => ({
    reach: 2.5,
    dots: lattice(
      random,
      [[-1.7, 1.15, 0.3], [0.15, 1.75, -0.6], [1.75, 0.95, 0.35], [-0.55, 0.15, 1], [1.05, -0.25, -0.95], [-1.85, -0.85, -0.45], [0.25, -1.6, 0.55]],
      [[0, 1], [1, 2], [0, 3], [3, 4], [1, 4], [2, 4], [3, 5], [5, 6], [3, 6], [4, 6], [0, 5]],
      110, 190, 0.24,
    ),
  }),
  crystal: (random) => ({
    reach: 2.3,
    dots: [
      ...lattice(random, ICO, ICO_EDGES, 60, 80, 0.16),
      ...Array.from({ length: 260 }, () => {
        const out = random() ** 2;
        return { at: add([0, 0, 0], onSphere(random), 0.6 * out), hue: 0.95, alpha: 0.85 - out * 0.5, size: 1.1 };
      }),
    ].map((d) => ({ ...d, at: turn(d.at, 0.35, 0.4) })),
  }),
  rings: (random) => ({
    reach: 2.5,
    dots: Array.from({ length: 3000 }, () => {
      const layer = Math.floor(random() * 4);
      const a = random() * Math.PI * 2;
      if (random() < 0.87) {
        const r = 1.9 + (random() - 0.5) * 0.14;
        return { at: turn([Math.cos(a) * r, (1.5 - layer) * 0.95, Math.sin(a) * r], 0.42, 0), hue: (layer / 3) * 0.75 + random() * 0.15, alpha: 0.4 + random() * 0.4, size: 1 };
      }
      const post = (Math.floor(random() * 6) / 6) * Math.PI * 2;
      return { at: turn([Math.cos(post) * 1.9, (random() - 0.5) * 2.85, Math.sin(post) * 1.9], 0.42, 0), hue: 0.92, alpha: 0.5, size: 0.8 };
    }),
  }),
  ring: (random) => ({
    reach: 2.5,
    dots: Array.from({ length: 2600 }, () => {
      const a = random() * Math.PI * 2;
      const out = random() ** 1.8;
      const r = 2.2 + Math.cos(random() * Math.PI * 2) * 0.28 * out;
      return { at: [Math.cos(a) * r, Math.sin(a) * r, 0] as Vec, hue: 0.5 + 0.5 * Math.sin(a), alpha: 0.8 - out * 0.55, size: 1 };
    }),
  }),
};

// The stage's colours (PALETTES in src/stage/particles.ts).
const COLOURS = { dark: ["#3b6cff", "#e0457b", "#ff7a3d"], light: ["#1d3fbf", "#b83266", "#c45c26"] };

const LiteShape = ({ shape }: { shape: LiteShapeName }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const { dots, reach } = SHAPES[shape](mulberry32(20240801));
    // Twenty steps of the gradient are as smooth as the eye needs.
    const stops = COLOURS[theme].map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    const shades = Array.from({ length: 21 }, (_, k) => {
      const i = k < 10 ? 0 : 1;
      return `rgb(${stops[i].map((c, n) => Math.round(c + (stops[i + 1][n] - c) * (k / 10 - i))).join(" ")})`;
    });
    const draw = () => {
      const ctx = el.getContext("2d");
      const side = Math.round(el.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (!ctx || !side || el.width === side) return;
      el.width = el.height = side;
      for (const { at, hue, alpha, size } of dots) {
        const near = 10 / (10 - at[2]); // nearer dots are larger, as in the 3D
        const unit = (side / 2 / reach) * near;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = shades[Math.round(Math.min(1, Math.max(0, hue)) * 20)];
        ctx.beginPath();
        ctx.arc(side / 2 + at[0] * unit, side / 2 - at[1] * unit, (size * near * side) / 420, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    el.width = 0;
    const watch = new ResizeObserver(draw);
    watch.observe(el);
    return () => watch.disconnect();
  }, [shape, theme]);
  return <canvas ref={canvas} className="block w-full aspect-square" />;
};

export default LiteShape;
