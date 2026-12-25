// Skills' floors as Runner meets them: where a point on one is in the window,
// and how they give under him and spring back (sections/skills/place.ts).

import { motionPaused } from "../lib/motion";
import { dipAt, FLOORS, heightOf, tower, towerPoint } from "../sections/skills/place";
import type { Point } from "./director";

export const RINGS = FLOORS;
const TURN = Math.PI / 180;
/** He keeps this far from the middle: outside everything that stands there. */
const PATH = 1.72;

/** A place on a floor: 90° is the front, 180° the left, 270° the back.
    `to` and `across` cut the corner: that far along the straight line to
    another angle of the same floor. */
export type Spot = { layer: number; deg: number; to?: number; across?: number };

/** A spot in the window, pressed down and lifted as the floor is now, and
    whether what stands on the floor is in front of it. */
export const ringPoint = ({ layer, deg, to = deg, across = 0 }: Spot): Point & { px: number; back: boolean } => {
  const a = deg * TURN;
  const b = to * TURN;
  const x = (Math.cos(a) + (Math.cos(b) - Math.cos(a)) * across) * PATH;
  const z = (Math.sin(a) + (Math.sin(b) - Math.sin(a)) * across) * PATH;
  return { ...towerPoint(x, heightOf(layer) - dipAt(layer, Math.atan2(z, x), Math.hypot(x, z)), z), back: z < -0.35 };
};

// ---- how they give ----

// Each floor is two springs: the dip under a foot and the whole ring's hop.
const STIFF = 420;
const DAMP = 9;
const springs = tower.floors.map(() => ({ dip: 0, lift: 0, load: 0 }));

/** The weight on a ring this frame: how deep it would come to rest there, in
    the tower's units (its floors are 1.45 apart). Below 0 pushes it up. */
export const loadRing = (layer: number, deg: number, depth: number) => {
  tower.floors[layer].at = deg * TURN;
  springs[layer].load = depth;
};
/** A knock down (or up, below 0), in units a second. */
export const knockRing = (layer: number, deg: number, speed: number) => {
  tower.floors[layer].at = deg * TURN;
  springs[layer].dip += speed;
};
/** Sends the whole ring up, in units a second. */
export const hopRing = (layer: number, speed: number) => {
  springs[layer].lift += speed;
};
/** Holds a ring's dip where it's put, 0 to 1 of a full stretch and a little
    below 0 for the spring back: for a move that draws it like a bow. */
export const drawRing = (layer: number, deg: number, amount: number) => {
  const depth = amount * 0.6;
  loadRing(layer, deg, depth);
  tower.floors[layer].dip = depth;
  springs[layer].dip = 0;
  tower.wake();
};

/** Moves the rings on by dt, under what was loaded since the last call.
    True while they're still moving. */
export const swayRings = (dt: number): boolean => {
  let moving = false;
  let changed = false;
  tower.floors.forEach((bend, i) => {
    const s = springs[i];
    const dip = bend.dip;
    const lift = bend.lift;
    for (let left = dt; left > 1e-6; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      s.dip += (STIFF * (s.load - bend.dip) - DAMP * s.dip) * step;
      bend.dip += s.dip * step;
      s.lift += (-STIFF * bend.lift - DAMP * s.lift) * step;
      bend.lift += s.lift * step;
    }
    // Close enough: exactly there, so the stage can sleep.
    if (Math.abs(s.load - bend.dip) + Math.abs(bend.lift) + (Math.abs(s.dip) + Math.abs(s.lift)) / 20 < 0.004) {
      bend.dip = s.load;
      bend.lift = s.dip = s.lift = 0;
    } else moving = true;
    changed ||= dip !== bend.dip || lift !== bend.lift;
    s.load = 0;
  });
  if (changed) tower.wake();
  return moving;
};

/** He's gone: whatever still moves comes to rest by itself. */
export const releaseRings = () => {
  if (motionPaused()) return restRings();
  let before = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, now - before) / 1000);
    before = now;
    if (swayRings(dt)) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

/** Straight to rest, under what was loaded since the last call (paused). */
export const restRings = () => {
  let changed = false;
  tower.floors.forEach((bend, i) => {
    const s = springs[i];
    changed ||= bend.dip !== s.load || bend.lift !== 0;
    bend.dip = s.load;
    bend.lift = s.dip = s.lift = s.load = 0;
  });
  if (changed) tower.wake();
};
