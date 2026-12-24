import { ball, onStageLabels, setBall } from "../stage/store";
import { wakeRunner } from "./director";

// Credentials' crystal as Runner's ball: where its rim is on the screen, and
// how it rolls, sinks and springs back. The stage draws it (crystal() in
// stage/particles.ts) and reports its corners; between reports they're
// turned here, so his feet stay on it while it spins.

type Point = { x: number; y: number };

const corners: Point[] = [];
const middle: Point = { x: 0, y: 0 };
let visible = 0;

/** How much of the crystal is there (0 → 1): it gathers as Credentials comes
    up and flies apart as it goes. */
export const crystalThere = () => visible;

let watching = false;
export const watchCrystal = () => {
  if (watching) return;
  watching = true;
  onStageLabels((set, points, seen) => {
    if (set !== "creds") return;
    const last = points.length - 1;
    const moved = Math.abs(points[last].x - middle.x) + Math.abs(points[last].y - middle.y) > 0.2 || Math.abs(seen - visible) > 0.01;
    visible = seen;
    middle.x = points[last].x;
    middle.y = points[last].y;
    for (let i = 0; i < last; i++) corners[i] = { x: points[i].x - middle.x, y: points[i].y - middle.y };
    if (moved) wakeRunner();
  });
};

export const crystalMiddle = (): Point => ({ x: middle.x, y: middle.y + ball.dip - ball.sentDip });

/** From the middle to the outline, in pixels, along a direction: 0 is
    straight up, clockwise from there (radians). */
export const rim = (angle: number) => {
  const from = angle - (ball.roll - ball.sentRoll);
  const dx = Math.sin(from);
  const dy = -Math.cos(from);
  // The outline is the hull of the corners: the furthest edge that way.
  let far = 0;
  for (const a of corners)
    for (const b of corners) {
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const cross = dx * ey - dy * ex;
      if (Math.abs(cross) < 1e-6) continue;
      const along = (a.x * ey - a.y * ex) / cross;
      const on = (a.x * dy - a.y * dx) / cross;
      if (on >= -1e-6 && on <= 1 + 1e-6 && along > far) far = along;
    }
  return far;
};

// ---- its own motion ----

/** Radians a second, clockwise. */
export const spin = { speed: 0 };
let dip = 0;
let dipSpeed = 0;
const FASTEST = 11;
const SLOWS = 1.5;

/** Something came down on it, or kicked off it (pixels a second, down). */
export const thump = (speed: number) => {
  dipSpeed += speed;
};
export const push = (speed: number) => {
  spin.speed = Math.min(FASTEST, Math.max(-FASTEST, spin.speed + speed));
};

/** One frame; true while it's still moving. */
export const rollOn = (dt: number) => {
  for (let left = dt; left > 0; left -= 1 / 120) {
    const step = Math.min(left, 1 / 120);
    // Slower the slower it goes, and then it stops.
    spin.speed -= Math.sign(spin.speed) * Math.min(Math.abs(spin.speed), (SLOWS * Math.abs(spin.speed) + 0.25) * step);
    ball.roll += spin.speed * step;
    dipSpeed += (-190 * dip - 11 * dipSpeed) * step;
    dip += dipSpeed * step;
  }
  const moving = Math.abs(spin.speed) > 0.01 || Math.abs(dip) > 0.15 || Math.abs(dipSpeed) > 3;
  if (!moving) spin.speed = dip = dipSpeed = 0;
  const roll = ball.roll;
  ball.roll = Number.NaN; // written straight above: let the stage hear of it
  setBall(roll, dip, Math.max(-0.12, Math.min(0.2, dip / 160)));
  return moving;
};

export const stillCrystal = () => {
  spin.speed = dip = dipSpeed = 0;
  setBall(ball.roll, 0, 0);
};
