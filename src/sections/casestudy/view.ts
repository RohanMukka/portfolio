// A camera for the case studies' worlds, which are drawn on a plain 2D
// canvas: no graphics card needed, and nothing of three.js. The world is x
// to the right, y up and z towards the viewer; the camera looks down at a
// point of the floor from `dist` away.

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
};
export type Spot = { x: number; y: number; /** Pixels to a unit there. */ s: number; /** Distance from the camera. */ d: number };

const KEYS = ["x", "z", "dist", "yaw", "pitch", "ox", "oy"] as const;

export const between = (a: Camera, b: Camera, t: number): Camera => {
  const out = { ...a };
  for (const k of KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
};

/** Moves `cam` part of the way to another; returns how far there was to go. */
export const ease = (cam: Camera, to: Camera, k: number) => {
  let far = 0;
  for (const key of KEYS) {
    const by = to[key] - cam[key];
    far = Math.max(far, Math.abs(by));
    cam[key] += by * k;
  }
  return far;
};

export type Eye = (x: number, y: number, z: number) => Spot;

export const eyeOf = (cam: Camera, width: number, height: number): Eye => {
  const [cy, sy, cp, sp] = [Math.cos(cam.yaw), Math.sin(cam.yaw), Math.cos(cam.pitch), Math.sin(cam.pitch)];
  const lens = height * 1.75;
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
