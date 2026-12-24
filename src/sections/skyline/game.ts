// The footer's game: Runner swings from the R to the last A, held and let go
// by the visitor, against the AI on the same rules (lib/swing.ts). Everything
// here is in the rules' own units; `makeMap` lays them over the city. Loaded
// when the game is opened.

import trained from "../../data/swing-ai.json";
import { HIPS, LAST, STEP, WIDTH, letters, newRun, step, target, type Run } from "../../lib/swing";
import { EVERY, decide } from "../../lib/swingAi";
import { FLOP, LOST, WAITED, WON, at as actAt, type ActMoment } from "./acts";
import type { City } from "./city";
import type { Moment } from "./runner";

export type Snapshot = { generation: number; across: boolean; time: number; falls: number; weights: number[] };
/** The network at real points of its training, first to last. */
export const snapshots: Snapshot[] = trained.snapshots.map((s) => ({ ...s, weights: s.weights.split(" ").map(Number) }));
/** The whole training run: how long it was, how big the network is, and how
    each generation did, first to last (`time` 0: it didn't get across). */
export const { generations, attempts, weights: size } = trained;
export const curve = trained.curve.split(",").map((g) => {
  const [progress, time, falls] = g.split(" ").map(Number);
  return { progress, time, falls };
});
/** Those that get across, the slowest first: the ones to race. */
export const rivals = snapshots.filter((s) => s.across).sort((a, b) => b.time - a.time);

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
  /** The AI's, once both are over: gone in a burst of dots. */
  popped: boolean;
};
const actor = (weights: number[] | null): Actor => ({ run: newRun(), weights, hold: false, time: 0, aloft: 9, flips: false, out: 0, after: 0, from: { x: 0, y: 0 }, won: null, popped: false });

export type GameEvent =
  | { type: "ready" }
  | { type: "swing" }
  | { type: "over"; you: number; rival: number; falls: number }
  | { type: "watched"; runs: Outcome[] };
/** How one of the networks did while they were watched. */
export type Outcome = { generation: number; time: number; falls: number; letter: string };

const HOP_S = 0.9;
/** Watching ends this long after the quickest is across, or at the latest. */
const LINGER_S = 2.6;
const WATCH_S = Math.max(12, snapshots[snapshots.length - 1].time + 1);
/** At the start line each stands this far to its own side of the R's hook.
    Only the drawing: both play from the same point. */
const ASIDE = { you: 15, ai: -27 };
/** The networks' faces, from the untrained one on. */
const MOODS: Moment["face"][] = ["dizzy", "shocked", "effort", "happy"];

export const makeGame = (kind: { race: number } | { watch: true }, from: { x: number; y: number }, tell: (e: GameEvent) => void) => {
  let phase: "hop" | "ready" | "run" | "over" | "leave" | "ended" = "hop";
  let hop = { t: 0, from };
  let spare = 0;
  let steps = 0;
  let rest = 0;
  let swung = false;
  const watching = "watch" in kind;
  // Watching, the quickest network is Runner and the younger ones are ghosts.
  const you = actor(watching ? snapshots[snapshots.length - 1].weights : null);
  let ghosts = watching ? snapshots.slice(0, -1).map((s) => actor(s.weights)) : [actor(rivals[kind.race].weights)];
  const home = { x: letters[0].hook, y: letters[0].top - HIPS };
  const end = { x: letters[LAST].hook, y: letters[LAST].top - HIPS };

  const play = (a: Actor) => {
    if (a.weights && (steps - 1) % EVERY === 0) a.hold = decide(a.weights, a.run);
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
    for (const a of [you, ...ghosts]) {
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
    if (watching && phase === "over") {
      rest += dt;
      return;
    }
    spare = Math.min(0.1, spare + dt);
    for (; spare >= STEP; spare -= STEP) {
      steps++;
      play(you);
      ghosts.forEach(play);
    }
    if (!swung && you.run.hook >= 0) {
      swung = true;
      tell({ type: "swing" });
    }
    // Whoever is waiting on the last A makes room for the other.
    if (!watching && you.time && ghosts[0].time && you.after > 0.35 && ghosts[0].after > 0.12) ghosts[0].popped = true;
    if (phase === "run" && !watching && you.time) {
      phase = "over";
      const [rival] = ghosts;
      you.won = !rival.time || you.time < rival.time;
      tell({ type: "over", you: you.time, rival: rival.time, falls: you.run.falls });
    }
    if (phase === "run" && watching && (you.time ? you.after > LINGER_S : steps * STEP > WATCH_S)) {
      phase = "over";
      tell({ type: "watched", runs: [...ghosts, you].map((a, i) => ({ generation: snapshots[i].generation, time: a.time, falls: a.run.falls, letter: letters[a.run.on].name })) });
    }
  };

  /** From one point to another in an arc. */
  const arc = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => {
    const s = t * t * (3 - 2 * t);
    return { x: a.x + (b.x - a.x) * s, y: Math.min(-HIPS, a.y + (b.y - a.y) * s - Math.sin(Math.PI * t) * (40 + Math.abs(b.x - a.x) * 0.035)) };
  };

  type Seen = { x: number; y: number; mode: Moment["mode"]; since?: number; flight?: number; tucked?: boolean; landing?: boolean; dir?: number; flip?: number; look?: number; act?: ActMoment; face?: Moment["face"]; mark?: Moment["mark"] };
  const turn = (t: number) => Math.PI * 2 * (t * t * (3 - 2 * t));
  const hopping = (a: { x: number; y: number }, b: { x: number; y: number }, t: number, big = true): Seen => ({ ...arc(a, b, t), mode: "air", flight: t, tucked: big, landing: true, flip: big ? turn(Math.min(1, t * 1.1)) : 0, dir: b.x < a.x ? -1 : 1 });
  /** Watching, each network looks as clever as it is; racing, it's about who's ahead. */
  const mood = (a: Actor): Moment["face"] => {
    if (watching) return a === you ? "cool" : MOODS[Math.min(MOODS.length - 1, ghosts.indexOf(a))];
    const ahead = a.run.x - (a === you ? ghosts[0] : you).run.x;
    if (a === you) return ahead > -40 ? "happy" : "effort";
    return ahead > 90 ? "cool" : ahead < -90 ? "angry" : "effort";
  };
  const seen = (a: Actor): Seen => {
    const { run } = a;
    if (a === you && phase === "hop") return hopping(hop.from, home, hop.t);
    if (a === you && phase === "leave") return hopping(hop.from, end, Math.min(1, hop.t));
    if (phase === "hop" || run.state === "ready") return { face: a !== you && !watching ? "angry" : watching ? mood(a) : undefined,  x: run.x, y: run.y, mode: phase === "ready" ? "ready" : "stand", since: a.after };
    if (run.state === "fell") {
      // Folds up on the ground, sees stars, and hops back.
      const x = Math.min(WIDTH - 20, Math.max(20, a.from.x));
      if (a.after < 0.75) return { x, y: -HIPS, mode: "act", act: actAt(FLOP, a.after) };
      return { ...hopping({ x, y: -HIPS }, { x: letters[run.on].hook, y: letters[run.on].top - HIPS }, Math.min(1, (a.after - 0.75) / 0.75), false), face: "dizzy" };
    }
    if (run.state === "across") {
      if (a.after < 0.4) return hopping(a.from, end, a.after / 0.4, false);
      return { ...end, mode: "act", act: actAt(a !== you ? WAITED : a.won === false ? LOST : WON, a.after - 0.4) };
    }
    if (run.hook >= 0) return { x: run.x, y: run.y, mode: "swing", face: mood(a) };
    const lost = run.vy > 70 && target(run) < 0 && run.x < letters[LAST].hook - 60;
    const t = Math.min(1, a.aloft / 0.62);
    return { x: run.x, y: run.y, mode: lost ? "fall" : "air", flight: t, tucked: a.flips, landing: run.x > letters[LAST].hook - 90, flip: a.flips ? turn(t) : 0, face: lost ? "shocked" : mood(a), mark: lost ? "!" : null };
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
      ghosts = [];
    },
    get you() {
      return you;
    },
    /** The AI's runners: one to race, or the younger networks to watch. */
    get ghosts() {
      return ghosts;
    },
    /** How plainly to draw one: fainter the younger, gone once it's across. */
    faint: (i: number) => (ghosts[i].popped ? 0 : watching ? 0.45 + (0.45 * (i + 1)) / ghosts.length : 0.92) * (watching && ghosts[i].time ? Math.max(0, 1 - ghosts[i].after / 0.9) : 1) * (watching ? Math.max(0, 1 - rest / 0.5) : 1),
    /** How big to draw one: the networks grow up as they learn. */
    size: (i: number) => (watching ? 0.6 + (0.4 * i) / ghosts.length : 1),
    /** Who is who, for as long as they move. */
    get names(): { of: Actor; text: string }[] {
      if (phase === "leave" || phase === "ended") return [];
      if (watching) return rest > 0.2 ? [] : [...ghosts, you].map((of, i) => ({ of, text: `Gen ${snapshots[i].generation}` })).filter(({ of }) => (of === you ? phase !== "hop" : !of.time));
      const ai = ghosts[0].time ? [] : [{ of: ghosts[0], text: "AI" }];
      return phase === "over" || phase === "hop" ? ai : [...ai, { of: you, text: "You" }];
    },
    /** Whether the networks are being watched, rather than raced. */
    watching,
    /** Whether to mark where it ends. */
    get racing() {
      return phase === "ready" || phase === "run";
    },
    get ended() {
      return phase === "ended";
    },
    get seconds() {
      return phase === "over" ? you.time : phase === "run" ? steps * STEP : 0;
    },
    /** Whether anything moves by itself just now. */
    get moving() {
      return phase === "hop" || phase === "leave" || phase === "run" || (phase === "over" && (watching ? rest < 1.2 : you.after < 4.6 || (!ghosts[0].time && steps * STEP < 40)));
    },
    /** The letter a press would catch, to mark it. */
    get next() {
      return !watching && (phase === "ready" || phase === "run") && you.run.state !== "fell" && you.run.hook < 0 ? target(you.run) : -1;
    },
    moment: (a: Actor, map: Map): Moment => {
      const s = seen(a);
      if (!watching && phase !== "hop" && phase !== "leave") s.x += (a === you ? ASIDE.you : ASIDE.ai) * Math.max(0, 1 - (steps * STEP) / 0.6);
      else if (!watching && a !== you) s.x += ASIDE.ai;
      const at = map.at(s.x, s.y);
      const m: Moment = { mode: s.mode, ...at, feet: map.at(s.x, s.y + HIPS).y, hand: at, dir: s.dir ?? 1, lean: 0, flip: s.flip ?? 0, twist: 0, flight: s.flight ?? 0, swing: 0, tucked: s.tucked ?? false, landing: s.landing ?? false, since: s.since ?? 0, look: s.look ?? 0, act: s.act, face: s.face, mark: s.act ? s.act.mark : s.mark };
      if (s.act) {
        m.x += s.act.x * map.tall;
        m.y -= s.act.y * map.tall;
        m.feet -= s.act.y * map.tall;
      }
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
    line: (a: Actor, map: Map) => (phase !== "leave" && a.run.hook >= 0 && a.run.state !== "across" ? { ...map.at(letters[a.run.hook].hook, letters[a.run.hook].top), out: a.out } : null),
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
