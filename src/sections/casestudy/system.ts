import type { Diagram } from "../../data/diagrams";

// A project's system diagram (data/diagrams.ts) laid out as a place: each
// part a block on the floor, the lines between them roads, and the way
// Runner takes from one stop of the walk to the next.

export const COL = 3.7;
export const ROW = 3.6;
/** Half of a block, across and deep, and how tall it stands. */
export const HALF_W = 1.3;
export const HALF_D = 0.85;
export const TALL: number = 0.62;
/** He keeps to the left and the front of the roads and of what's on a block. */
export const BESIDE = { x: -0.72, z: 0.4 };

/** What stands on a block, from what it does. */
export type Kind = "docs" | "screen" | "store" | "cloud" | "words" | "bars" | "fork" | "mind" | "gate" | "queue" | "people" | "loop";

export type Part = { id: string; label: string; sub?: string; x: number; z: number; kind: Kind };
export type Road = { from: string; to: string; points: { x: number; z: number }[] };
export type System = { parts: Part[]; roads: Road[]; middle: { x: number; z: number }; reach: number };

export const layOut = (diagram: Diagram, kinds: Record<string, Kind>, row = ROW, col = COL): System => {
  const parts = diagram.nodes.map((n): Part => ({ id: n.id, label: n.label, sub: n.sub, x: n.col * col, z: n.row * row, kind: kinds[n.id] ?? "queue" }));
  const part = (id: string) => parts.find((p) => p.id === id)!;
  const roads = diagram.edges.map(({ from, to, route }): Road => {
    const [a, b] = [part(from), part(to)];
    const corner = a.x === b.x || a.z === b.z ? [] : [route === "hv" ? { x: b.x, z: a.z } : { x: a.x, z: b.z }];
    return { from, to, points: [{ x: a.x, z: a.z }, ...corner, { x: b.x, z: b.z }] };
  });
  const xs = parts.map((p) => p.x);
  const zs = parts.map((p) => p.z);
  const [left, right, back, front] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { parts, roads, middle: { x: (left + right) / 2, z: (back + front) / 2 }, reach: Math.max((right - left) / 2 + HALF_W, (front - back) / 2 + HALF_D) };
};

/** The roads from one part to another, by the fewest of them; either way along each. */
const roadsBetween = (system: System, from: string, to: string) => {
  const seen = new Map<string, { x: number; z: number }[]>([[from, []]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift()!;
    if (at === to) break;
    for (const road of system.roads) {
      const next = road.from === at ? road.to : road.to === at ? road.from : null;
      if (!next || seen.has(next)) continue;
      seen.set(next, [...seen.get(at)!, ...(road.from === at ? road.points : [...road.points].reverse())]);
      queue.push(next);
    }
  }
  return seen.get(to) ?? [];
};

const STEP = 0.05;
/** How far before and after a block's edge he's in the air, and how high he goes. */
const HOP = 0.42;
const HOP_UP = 0.34;

export type Route = {
  /** How far along it each stop is. */
  stops: number[];
  length: number;
  at: (far: number) => { x: number; y: number; z: number; /** The way he's heading. */ dx: number; dz: number; air: boolean };
  /** The blocks he steps on between two places along it (as places in the
      system's list), and with `ends` both ends of a road he's on. */
  under: (from: number, to: number, ends?: boolean) => Set<number>;
};

/** The whole walk as one line, sampled evenly. */
export const makeRoute = (system: System, ids: string[]): Route => {
  const part = (id: string) => system.parts.find((p) => p.id === id)!;
  const line: { x: number; z: number }[] = [];
  const stopAt: number[] = [];
  const go = (p: { x: number; z: number }) => {
    const to = { x: p.x + BESIDE.x, z: p.z + BESIDE.z };
    const from = line[line.length - 1];
    if (!from) return void line.push(to);
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.round(far / STEP);
    for (let i = 1; i <= steps; i++) line.push({ x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps });
  };
  ids.forEach((id, i) => {
    if (i) roadsBetween(system, ids[i - 1], id).forEach(go);
    go(part(id));
    stopAt.push(line.length - 1);
  });

  const blocks = line.map(({ x, z }) => system.parts.findIndex((p) => Math.abs(p.x - x) < HALF_W && Math.abs(p.z - z) < HALF_D));
  const floor = blocks.map((b) => (b >= 0 ? TALL : 0));
  const high = [...floor];
  const air = line.map(() => false);
  const reach = Math.round(HOP / STEP);
  floor.forEach((y, i) => {
    if (!i || y === floor[i - 1]) return;
    const before = floor[i - 1];
    for (let k = -reach; k <= reach; k++) {
      const j = i + k;
      if (j < 0 || j >= line.length) continue;
      const u = (k + reach) / (2 * reach);
      high[j] = Math.max(before + (y - before) * u + HOP_UP * 4 * u * (1 - u), floor[j]);
      air[j] = true;
    }
  });

  const last = line.length - 1;
  return {
    stops: stopAt.map((i) => i * STEP),
    length: last * STEP,
    under: (from, to, ends = false) => {
      let i = Math.max(0, Math.floor(Math.min(from, to) / STEP));
      let j = Math.min(last, Math.ceil(Math.max(from, to) / STEP));
      while (ends && i > 0 && blocks[i] < 0) i--;
      while (ends && j < last && blocks[j] < 0) j++;
      return new Set(blocks.slice(i, j + 1).filter((b) => b >= 0));
    },
    at: (far) => {
      const f = Math.min(last, Math.max(0, far / STEP));
      const i = Math.min(Math.max(0, last - 1), Math.floor(f));
      const j = Math.min(last, i + 1);
      const t = f - i;
      // Turns are taken over a few steps, not on the spot.
      const [a, b] = [line[Math.max(0, i - 3)], line[Math.min(last, j + 3)]];
      return { x: line[i].x + (line[j].x - line[i].x) * t, y: high[i] + (high[j] - high[i]) * t, z: line[i].z + (line[j].z - line[i].z) * t, dx: b.x - a.x, dz: b.z - a.z, air: air[i] };
    },
  };
};
