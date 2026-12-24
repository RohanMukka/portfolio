// A gag as a list of beats: what he's like at each moment, and everything
// between worked out. A scene keeps the time and says where he is.

import type { Drawn } from "./director";
import { mix, type Pose } from "./poses";

export type Ease = (k: number) => number;
export const linear: Ease = (k) => k;
export const smooth: Ease = (k) => k * k * (3 - 2 * k);
/** Gathers speed; then the same but slowing. */
export const into: Ease = (k) => k * k;
export const outOf: Ease = (k) => 1 - (1 - k) * (1 - k);
/** Goes past and comes back. */
export const over: Ease = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** Arrives like something on a spring. */
export const spring: Ease = (k) => 1 - Math.exp(-6 * k) * Math.cos(11 * k) * (1 - k);
/** Stays, then is there at once. */
export const snap: Ease = (k) => (k < 1 ? 0 : 1);

type Numbers = {
  /** From where the scene puts him, in heights: right and up. */
  x?: number;
  y?: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  squash?: number;
};
export type Beat = Numbers &
  Pick<Drawn, "face" | "mark" | "props"> & {
    /** Seconds from the start. */
    at: number;
    /** How he gets here from the beat before; smooth if left out. */
    ease?: Ease;
    pose?: Pose;
  };
/** What isn't given stays as it was in the beat before; a mark and props
    are only for the beat they're in. */
export type Moment = Required<Numbers> & Pick<Drawn, "face" | "mark" | "props"> & { pose: Pose; done: boolean };

/** What he still has at the next beat gets there little by little too. */
const between = (a: Drawn["props"], b: Drawn["props"], k: number) =>
  a?.map((p) => {
    const next = b?.find((o) => (o.key ?? o.id) === (p.key ?? p.id));
    if (!next) return p;
    const mid = (x = 0, y = 0) => x + (y - x) * k;
    return { ...p, t: mid(p.t, next.t), scale: mid(p.scale ?? 1, next.scale ?? 1), offset: p.offset && next.offset ? (p.offset.map((v, i) => mid(v, next.offset![i])) as typeof p.offset) : p.offset } as typeof p;
  });

const START: Required<Numbers> = { x: 0, y: 0, yaw: 0, pitch: 0, roll: 0, squash: 1 };
const NUMBERS = Object.keys(START) as (keyof Numbers)[];

export const play = (beats: Beat[], t: number): Moment => {
  let was: Moment = { ...START, pose: beats[0].pose ?? {}, face: beats[0].face, done: false };
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    const to: Moment = { ...was, pose: b.pose ?? was.pose, face: b.face ?? was.face, mark: b.mark, props: b.props };
    for (const n of NUMBERS) to[n] = b[n] ?? was[n];
    if (t < b.at) {
      const before = beats[i - 1];
      const k = (b.ease ?? smooth)((t - (before?.at ?? 0)) / (b.at - (before?.at ?? 0)));
      const now: Moment = { ...was, pose: mix(was.pose, to.pose, k), props: between(was.props, to.props, k) };
      for (const n of NUMBERS) now[n] = was[n] + (to[n] - was[n]) * k;
      return now;
    }
    was = to;
  }
  return { ...was, done: true };
};
