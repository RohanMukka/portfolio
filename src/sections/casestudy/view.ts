// A camera for the case studies' worlds, which are drawn on a plain 2D
// canvas: no graphics card needed, and nothing of three.js. The world is x
// to the right, y up and z towards the viewer; the camera looks down at a
// point of the floor from `dist` away.

import { HALF_D, HALF_W } from "./system";

export type Camera = {
  /** The point of the floor it looks at. */
  x: number;
  z: number;
  dist: number;
  /** Radians: round the world, and down at it. */
  yaw: number;
  pitch: number;
  /** Where on the canvas that point is, 0 to 1. */
  ox: number;
  oy: number;
  /** How long its lens is, in heights of the canvas; longer is flatter. */
  lens?: number;
};
export type Spot = { x: number; y: number; /** Pixels to a unit there. */ s: number; /** Distance from the camera. */ d: number };

const KEYS = ["x", "z", "dist", "yaw", "pitch", "ox", "oy"] as const;

export const between = (a: Camera, b: Camera, t: number): Camera => {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
};

/** Moves `cam` to another as if on a spring that never swings past: it sets
    off gently and comes in gently. `going` keeps its speed; `pull` is how
    soon it's there. True while it moves. */
export const steer = (cam: Camera, going: Partial<Camera>, to: Camera, pull: number, dt: number) => {
  let moving = false;
  for (const key of KEYS) {
    const by = to[key] - cam[key];
    const old = going[key] ?? 0;
    // Solved for the end of the step, so a long frame can't make it swing.
    const speed = (old + pull * pull * dt * by) / (1 + pull * dt) ** 2;
    going[key] = speed;
    cam[key] += speed * dt;
    if (Math.abs(by) > 0.003 || Math.abs(speed) > 0.01) moving = true;
    else {
      cam[key] = to[key];
      going[key] = 0;
    }
  }
  return moving;
};

export type Eye = (x: number, y: number, z: number) => Spot;

export const eyeOf = (cam: Camera, width: number, height: number): Eye => {
  const [cy, sy, cp, sp] = [Math.cos(cam.yaw), Math.sin(cam.yaw), Math.cos(cam.pitch), Math.sin(cam.pitch)];
  const lens = height * (cam.lens ?? 1.75);
  return (x, y, z) => {
    const dx = x - cam.x;
    const dz = z - cam.z;
    const rx = dx * cy + dz * sy;
    const rz = dz * cy - dx * sy;
    const up = y * cp - rz * sp;
    const near = y * sp + rz * cp;
    const d = Math.max(0.5, cam.dist - near);
    const s = lens / d;
    return { x: width * cam.ox + rx * s, y: height * cam.oy - up * s, s, d };
  };
};

/** As near as shows all of the blocks in the `room` there is (pixels), round
    the point of the canvas the camera has them at. */
export const fitted = (blocks: { x: number; z: number }[], view: Camera, width: number, height: number, room: { x: number; y: number }): Camera => {
  const eye = eyeOf(view, width, height);
  const spots = blocks.flatMap((p) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [eye(p.x + a * HALF_W, 0, p.z + b * HALF_D), eye(p.x + a * HALF_W, 1.7, p.z + b * HALF_D)])));
  const xs = spots.map((p) => p.x);
  const ys = spots.map((p) => p.y);
  const [left, right, top, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fit = Math.min(1.7, room.x / (right - left), room.y / (low - top));
  return { ...view, dist: view.dist / fit, ox: view.ox - ((left + right) / 2 / width - view.ox) * fit, oy: view.oy - ((top + low) / 2 / height - view.oy) * fit };
};
