// The Skills stack as Runner meets it: where a point on a ring is in the
// window, and how the rings give under him and spring back.

import { motionPaused } from "../lib/motion";
import { bendRings, onStageLabels, RING_GRIP, ringBends } from "../stage/store";
import { clamp } from "./bit";
import { wakeRunner, type Point } from "./director";

export const RINGS = 4;
const TURN = Math.PI / 180;

// The stack as the stage draws it (stack() in stage/particles.ts, seen from
// its rest view in stage/world.ts). Change them together.
const RADIUS = 1.9;
const SPACING = 0.95;
const TILT = 0.42;
const TAN_HALF = Math.tan((20 * Math.PI) / 180);
const VIEW = 10;
/** The furthest a layer moves on screen as the camera leans, in pixels. */
const LEAN = 70;

/** A place on a ring: 90° is the front, 180° the left, 270° the back.
    `to` and `across` cut the corner: that far along the straight line to
    another angle of the same ring. */
export type Spot = { layer: number; deg: number; to?: number; across?: number };

/** In the window, with how many pixels one of the stack's units is there. */
const project = (x: number, y: number, z: number) => {
  const px = innerHeight / 2 / (TAN_HALF * (VIEW - (y * Math.sin(TILT) + z * Math.cos(TILT) - 1)));
  return {
    x: innerWidth / 2 + (x + 0.55 * VIEW * TAN_HALF * (innerWidth / innerHeight)) * px,
    y: innerHeight / 2 - (y * Math.cos(TILT) - z * Math.sin(TILT)) * px,
    px,
  };
};
const heightOf = (layer: number) => (1.5 - layer) * SPACING;

// The camera leans with the pointer: the front points the stage reports.
const front: Point[] = [];

/** A spot in the window, pressed down and lifted as the ring is now. */
export const ringPoint = ({ layer, deg, to = deg, across = 0 }: Spot): Point & { px: number } => {
  const a = deg * TURN;
  const b = to * TURN;
  const x = (Math.cos(a) + (Math.cos(b) - Math.cos(a)) * across) * RADIUS;
  const z = (Math.sin(a) + (Math.sin(b) - Math.sin(a)) * across) * RADIUS;
  const bend = ringBends[layer];
  const dip = bend.dip * Math.exp((Math.cos((across > 0.5 ? b : a) - bend.at) - 1) * RING_GRIP);
  const p = project(x, heightOf(layer) - dip + bend.lift, z);
  const seen = front[layer];
  if (!seen) return p;
  // Not off after them as the camera flies to the next section.
  const f = project(0, heightOf(layer), RADIUS);
  return { x: p.x + clamp(seen.x - f.x, -LEAN, LEAN), y: p.y + clamp(seen.y - f.y, -LEAN, LEAN), px: p.px };
};

export const followRings = () =>
  onStageLabels((set, points, visible) => {
    if (set !== "skills") return;
    if (visible < 0.05) {
      front.length = 0;
      return;
    }
    const moved = points.some((p, i) => !front[i] || Math.abs(p.x - front[i].x) + Math.abs(p.y - front[i].y) > 0.2);
    points.forEach((p, i) => (front[i] = { x: p.x, y: p.y }));
    if (moved) wakeRunner();
  });

// ---- how they give ----

// Each ring is two springs: the dip under a foot and the whole ring's hop.
const STIFF = 420;
const DAMP = 9;
const springs = ringBends.map(() => ({ dip: 0, lift: 0, load: 0 }));

/** The weight on a ring this frame: how deep it would come to rest there, in
    the stack's units (a ring's spacing is 0.95). Below 0 pushes it up. */
export const loadRing = (layer: number, deg: number, depth: number) => {
  ringBends[layer].at = deg * TURN;
  springs[layer].load = depth;
};
/** A knock down (or up, below 0), in units a second. */
export const knockRing = (layer: number, deg: number, speed: number) => {
  ringBends[layer].at = deg * TURN;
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
  ringBends[layer].dip = depth;
  springs[layer].dip = 0;
  bendRings();
};

/** Moves the rings on by dt, under what was loaded since the last call.
    True while they're still moving. */
export const swayRings = (dt: number): boolean => {
  let moving = false;
  let changed = false;
  ringBends.forEach((bend, i) => {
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
  if (changed) bendRings();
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
  ringBends.forEach((bend, i) => {
    const s = springs[i];
    changed ||= bend.dip !== s.load || bend.lift !== 0;
    bend.dip = s.load;
    bend.lift = s.dip = s.lift = s.load = 0;
  });
  if (changed) bendRings();
};
