// The footer's game: Runner swings from the R to the last A, held and let go
// by the visitor, against the AI on the same rules (lib/swing.ts). Everything
// here is in the rules' own units; `makeMap` lays them over the city. Loaded
// when the game is opened.

import trained from "../../data/swing-ai.json";
import { HIPS, LAST, STEP, WIDTH, letters, newRun, step, target, type Run } from "../../lib/swing";
import { EVERY, decide } from "../../lib/swingAi";
import type { City } from "./city";
import type { Moment } from "./runner";

export type Snapshot = { generation: number; across: boolean; time: number; falls: number; weights: number[] };
/** The network at real points of its training, first to last. */
export const snapshots: Snapshot[] = trained.snapshots.map((s) => ({ ...s, weights: s.weights.split(" ").map(Number) }));
/** How long the quickest had practised. */
export const { generation: generations, attempts } = trained.snapshots[trained.snapshots.length - 1];
/** Those that get across: the ones to race. */
export const rivals = snapshots.filter((s) => s.across);

export type Actor = {
  run: Run;
  /** The network that holds and lets go, or null for the visitor. */
  weights: number[] | null;
  hold: boolean;
  /** Race seconds when it got across, or 0. */
  time: number;
  /** Seconds since it let go, and whether that began a somersault. */
  aloft: number;
  flips: boolean;
  out: number;
  /** Seconds since it fell or got across, and where from. */
  after: number;
  from: { x: number; y: number };
  won: boolean | null;
};
const actor = (weights: number[] | null): Actor => ({ run: newRun(), weights, hold: false, time: 0, aloft: 9, flips: false, out: 0, after: 0, from: { x: 0, y: 0 }, won: null });

export type GameEvent =
  | { type: "ready" }
  | { type: "swing" }
  | { type: "over"; you: number; rival: number; falls: number }
  | { type: "try"; index: number }
  | { type: "tried"; index: number; across: boolean; time: number; falls: number; letter: string; moved: boolean }
  | { type: "watched" };

const HOP_S = 0.9;
const REST_S = 1.6;
/** Watching: how long one that won't get across is given. */
const PATIENCE = { still: 2.4, falls: 3, seconds: 9 };

export const makeGame = (kind: { race: number } | { watch: true }, from: { x: number; y: number }, tell: (e: GameEvent) => void) => {
  let phase: "hop" | "ready" | "run" | "over" | "leave" | "ended" = "hop";
  let hop = { t: 0, from };
  let spare = 0;
  let steps = 0;
  let rest = 0;
  let index = 0;
  let swung = false;
  const watching = "watch" in kind;
  let you = actor(watching ? snapshots[0].weights : null);
  let rival = watching ? null : actor(rivals[kind.race].weights);
  const home = { x: letters[0].hook, y: letters[0].top - HIPS };
  const end = { x: letters[LAST].hook, y: letters[LAST].top - HIPS };
  if (watching) tell({ type: "try", index: 0 });

  const play = (a: Actor) => {
    if (a.weights && steps % EVERY === 0) a.hold = decide(a.weights, a.run);
    const { hook, state } = a.run;
    step(a.run, a.hold);
    if (hook >= 0 && a.run.hook < 0) {
      a.aloft = 0;
      a.flips = a.run.vy < -45;
      a.out = 0;
    }
    if (a.run.state !== state) {
      a.after = 0;
      a.from = { x: a.run.x, y: a.run.y };
      if (state === "ready") {
        a.aloft = 0;
        a.flips = false;
      }
      if (a.run.state === "across") a.time = steps * STEP;
    }
  };

  const tick = (dt: number) => {
    for (const a of [you, rival]) {
      if (!a) continue;
      a.aloft += dt;
      a.after += dt;
      if (a.run.hook >= 0) a.out = Math.min(1, a.out + dt * 10);
    }
    if (phase === "hop" || phase === "leave") {
      hop.t += dt / HOP_S;
      if (hop.t < 1) return;
      if (phase === "leave") phase = "ended";
      else {
        phase = watching ? "run" : "ready";
        steps = 0;
        if (!watching) tell({ type: "ready" });
      }
      return;
    }
    // The clock starts with the visitor's first press, for both.
    if (phase === "ready" && you.hold) phase = "run";
    if (phase !== "run" && phase !== "over") return;
    spare = Math.min(0.1, spare + dt);
    for (; spare >= STEP; spare -= STEP) {
      steps++;
      play(you);
      if (rival) play(rival);
    }
    if (!swung && you.run.hook >= 0) {
      swung = true;
      tell({ type: "swing" });
    }
    if (phase === "run" && !watching && you.time) {
      phase = "over";
      you.won = !rival!.time || you.time < rival!.time;
      tell({ type: "over", you: you.time, rival: rival!.time, falls: you.run.falls });
    }
    if (watching && phase === "run") {
      const { run } = you;
      const stuck = run.state === "ready" && run.steps === 0 && steps * STEP > PATIENCE.still;
      if (you.time || stuck || (!snapshots[index].across && ((run.state === "fell" && run.falls >= PATIENCE.falls && you.after > 0.7) || steps * STEP > PATIENCE.seconds))) {
        phase = "over";
        rest = 0;
        you.won = you.time > 0;
        tell({ type: "tried", index, across: you.time > 0, time: you.time, falls: run.falls, letter: letters[run.on].name, moved: run.steps > 0 });
      }
    } else if (watching && phase === "over") {
      rest += dt;
      if (rest < REST_S) return;
      index++;
      if (index >= snapshots.length) {
        if (index === snapshots.length) tell({ type: "watched" });
        return;
      }
      const at = you.time ? end : { x: you.run.x, y: you.run.y };
      you = actor(snapshots[index].weights);
      hop = { t: 0, from: at };
      phase = "hop";
      tell({ type: "try", index });
    }
  };

  /** From one point to another in an arc. */
  const arc = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => {
    const s = t * t * (3 - 2 * t);
    return { x: a.x + (b.x - a.x) * s, y: Math.min(-HIPS, a.y + (b.y - a.y) * s - Math.sin(Math.PI * t) * (40 + Math.abs(b.x - a.x) * 0.09)) };
  };

  type Seen = { x: number; y: number; mode: Moment["mode"]; since?: number; flight?: number; tucked?: boolean; landing?: boolean; dir?: number; flip?: number; look?: number };
  const turn = (t: number) => Math.PI * 2 * (t * t * (3 - 2 * t));
  const hopping = (a: { x: number; y: number }, b: { x: number; y: number }, t: number, big = true): Seen => ({ ...arc(a, b, t), mode: "air", flight: t, tucked: big, landing: true, flip: big ? turn(Math.min(1, t * 1.1)) : 0, dir: b.x < a.x ? -1 : 1 });
  const seen = (a: Actor): Seen => {
    const { run } = a;
    if (a === you && phase === "hop") return hopping(hop.from, home, hop.t);
    if (a === you && phase === "leave") return hopping(hop.from, end, Math.min(1, hop.t));
    if (phase === "hop" || run.state === "ready") return { x: run.x, y: run.y, mode: phase === "ready" ? "ready" : "stand", since: a.after };
    if (run.state === "fell") {
      // Sits down hard, thinks about it, and climbs back.
      const x = Math.min(WIDTH - 20, Math.max(20, a.from.x));
      if (a.after < 0.75) return { x, y: -HIPS, mode: "sit", since: a.after, look: -30 + 14 * Math.sin(a.after * 22) };
      return hopping({ x, y: -HIPS }, { x: letters[run.on].hook, y: letters[run.on].top - HIPS }, Math.min(1, (a.after - 0.75) / 0.75), false);
    }
    if (run.state === "across") {
      if (a.after < 0.4) return hopping(a.from, end, a.after / 0.4, false);
      return { ...end, mode: a.won === false ? "sit" : a.after < 0.7 ? "stand" : a.after < 3.4 ? "wave" : "stand", since: a.after - 0.4, look: a.won === false ? -32 : 0 };
    }
    if (run.hook >= 0) return { x: run.x, y: run.y, mode: "swing" };
    const lost = run.vy > 70 && target(run) < 0 && run.x < letters[LAST].hook - 60;
    const t = Math.min(1, a.aloft / 0.62);
    return { x: run.x, y: run.y, mode: lost ? "fall" : "air", flight: t, tucked: a.flips, landing: run.x > letters[LAST].hook - 90, flip: a.flips ? turn(t) : 0 };
  };

  return {
    tick,
    press: (down: boolean) => {
      if (!watching) you.hold = down && phase !== "over";
    },
    leave: () => {
      const { x, y } = seen(you);
      hop = { t: 0, from: { x, y } };
      phase = "leave";
      rival = null;
    },
    get you() {
      return you;
    },
    get rival() {
      return rival;
    },
    get ended() {
      return phase === "ended";
    },
    get seconds() {
      return phase === "over" ? you.time : phase === "run" ? steps * STEP : 0;
    },
    /** Whether anything moves by itself just now. */
    get moving() {
      return phase === "hop" || phase === "leave" || phase === "run" || (phase === "over" && (watching ? index < snapshots.length : you.after < 3.6 || (rival !== null && !rival.time && steps * STEP < 40)));
    },
    /** The letter a press would catch, to mark it. */
    get next() {
      return !watching && (phase === "ready" || phase === "run") && you.run.state !== "fell" && you.run.hook < 0 ? target(you.run) : -1;
    },
    moment: (a: Actor, map: Map): Moment => {
      const s = seen(a);
      const at = map.at(s.x, s.y);
      const m: Moment = { mode: s.mode, ...at, feet: map.at(s.x, s.y + HIPS).y, hand: at, dir: s.dir ?? 1, lean: 0, flip: s.flip ?? 0, twist: 0, flight: s.flight ?? 0, swing: 0, tucked: s.tucked ?? false, landing: s.landing ?? false, since: s.since ?? 0, look: s.look ?? 0 };
      if (s.mode === "swing") {
        const h = letters[a.run.hook];
        const hook = map.at(h.hook, h.top);
        const dx = hook.x - at.x;
        const dy = hook.y - at.y;
        const d = Math.hypot(dx, dy) || 1;
        const arm = Math.min(d, map.tall * 0.58);
        m.hand = { x: at.x + (dx / d) * arm, y: at.y + (dy / d) * arm };
        m.lean = Math.atan2(dx, -dy) * 0.85;
        m.swing = Math.max(-1, Math.min(1, (s.x - h.hook) / 60));
      }
      return m;
    },
    /** The line in its hand, or null. */
    line: (a: Actor, map: Map) => (phase !== "leave" && a.run.hook >= 0 ? { ...map.at(letters[a.run.hook].hook, letters[a.run.hook].top), out: a.out } : null),
  };
};
export type Game = ReturnType<typeof makeGame>;

/** Lays the rules' world over the city as it's drawn at this size, so every
    hook is on its letter's top edge. */
export const makeMap = (city: City) => {
  const tall = letters.map((l, i) => (city.base - city.towers[i].top) / -l.top);
  const around = (x: number): [number, number] => {
    let i = 0;
    while (i < LAST - 1 && x > letters[i + 1].hook) i++;
    return [i, (x - letters[i].hook) / (letters[i + 1].hook - letters[i].hook)];
  };
  const at = (x: number, y: number) => {
    const [i, t] = around(x);
    const k = Math.min(1, Math.max(0, t));
    return { x: city.towers[i].perch + (city.towers[i + 1].perch - city.towers[i].perch) * t, y: city.base + y * (tall[i] + (tall[i + 1] - tall[i]) * k) };
  };
  return {
    at,
    /** His height while playing, so his feet are HIPS below his hips. */
    tall: (tall.reduce((a, b) => a + b, 0) / tall.length) * (HIPS / 0.44),
    /** The other way: a point of the city in the rules' units. */
    back: (x: number, y: number) => {
      let lo = -200;
      let hi = WIDTH + 200;
      for (let n = 0; n < 24; n++) {
        const mid = (lo + hi) / 2;
        if (at(mid, 0).x < x) lo = mid;
        else hi = mid;
      }
      return { x: lo, y: (y - city.base) / ((city.base - at(lo, -1).y) || 1) };
    },
  };
};
export type Map = ReturnType<typeof makeMap>;
