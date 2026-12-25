// Weight: when Runner moves off, stops or lands, the loose parts of him come
// along late, swing past and settle. Every loose bone is a weight on a
// spring at the end of its bone, pushed by how his hips move in the window.
// It goes on top of whatever pose he's in, so no scene has to think of it.

import { Quaternion, Vector3 } from "three";

/** Parts that hang off him, beside the bones his poses name (model.ts). */
export type Loose = "pack" | "stringL" | "stringR";

export type Weighing = {
  /** His feet or seat are on something, so his legs stay as posed. */
  legs?: "stand" | "sit";
  /** His hips are already where his weight takes them. */
  planted?: boolean;
  /** His right hand holds the line. */
  hanging?: boolean;
  /** Where someone has hold of him: "palmL", "footR"... That limb stays as posed. */
  held?: string;
  /** 0 to 1: how far his own weight takes over from the pose. */
  limp?: number;
};

// How often it swings (a second), how soon that dies down (1: at once), how
// far it can go (radians), and how far when he's limp.
type Spring = [often: number, damp: number, far: number, limpFar: number];
const SPRINGS: Record<string, Spring> = {
  spine: [6.5, 0.6, 0.1, 0.25],
  chest: [5.5, 0.5, 0.16, 0.3],
  head: [4, 0.38, 0.34, 0.7],
  uarm: [4.4, 0.45, 0.42, 1.5],
  farm: [3.6, 0.4, 0.6, 1.3],
  hand: [4.2, 0.35, 0.6, 0.9],
  thigh: [5.5, 0.55, 0.3, 1],
  shin: [4.4, 0.45, 0.5, 1.2],
  foot: [5, 0.4, 0.45, 0.7],
  pack: [2.7, 0.2, 0.6, 1],
  string: [2.3, 0.15, 1.15, 1.6],
};
const kind = (name: string) => name.replace(/[LR]$/, "");
const LEG = /^(thigh|shin|foot)/;

/** In the model's units a second a second: what the scenes fall with. */
const GRAVITY = 41;
/** Faster than this (units a second) he's being put somewhere, not moving. */
const QUICK = 22;
/** How much a change of pose shakes him, beside a move of his hips. */
const POSED = 0.45;
/** What the air holds back. */
const AIR = 1.5;
const STEP = 1 / 180;

type Part = { bone: number; name: string; spring: Spring; long: number; off: Vector3; speed: Vector3; was: Vector3; going: Vector3; seen: boolean };

export const makeWeight = (names: string[], parents: number[], rest: Vector3[], lengths: number[]) => {
  const parts: Part[] = [];
  names.forEach((name, bone) => {
    const spring = SPRINGS[kind(name)];
    if (spring) parts.push({ bone, name, spring, long: lengths[bone], off: new Vector3(), speed: new Vector3(), was: new Vector3(), going: new Vector3(), seen: false });
  });
  const of = new Map(parts.map((p) => [p.bone, p]));
  const bent = names.map(() => new Quaternion());
  const hips = new Vector3();
  const going = new Vector3();
  const [v, w, dir, push, side, fall] = Array.from({ length: 6 }, () => new Vector3());
  const back = new Quaternion();
  let begun = false;
  let bob = 0; // how much taller he is for a moment
  let bobbing = 0;
  let quiet = 0; // frames in a row with nothing to see

  const clear = () => {
    begun = false;
    bob = bobbing = quiet = 0;
    for (const p of parts) {
      p.off.set(0, 0, 0);
      p.speed.set(0, 0, 0);
      p.seen = false;
    }
  };

  /** Some joints only bend one way, and nothing swings into his body. */
  const allow = (p: Part, posed: Quaternion, over: Quaternion, d: Vector3, limp: number) => {
    const keep = (way: Vector3, least: number) => {
      const by = d.dot(way);
      if (by < least) d.addScaledVector(way, least - by).normalize();
    };
    const chest = (x: number, z: number) => side.set(x, 0, z).applyQuaternion(over);
    const out = p.name.endsWith("L") ? 1 : -1;
    if (p.name === "pack") {
      v.copy(rest[p.bone]).applyQuaternion(posed);
      keep(chest(0, -1), v.dot(side) - 0.02);
    } else if (p.name.startsWith("string")) {
      v.copy(rest[p.bone]).applyQuaternion(posed);
      keep(chest(0, 1), v.dot(side) - 0.01);
    } else if (limp > 0) {
      if (p.name.startsWith("uarm")) keep(chest(out, 0), 0.25);
      if (p.name.startsWith("thigh")) keep(chest(out, 0), 0.05);
      if (p.name.startsWith("shin")) keep(chest(0, -1), -0.05);
      if (p.name.startsWith("farm")) keep(chest(0, 1), -0.1);
    }
  };

  return {
    clear,
    /** How much taller he is for a moment, in his heights. */
    get bob() {
      return bob;
    },
    /** `world`: each bone's turn as posed, before the turn of all of him
        (`root`); left as it comes out. `x`, `y`: his hips in the window, y up,
        in the model's units. True while anything still swings. */
    step: (dt: number, x: number, y: number, root: Quaternion, world: Quaternion[], { legs, planted, hanging, held: by, limp = 0 }: Weighing): boolean => {
      const limb = by && /^(palm|foot)/.test(by) ? new RegExp(`^(${by.startsWith("palm") ? "uarm|farm|hand" : "thigh|shin|foot"})${by.at(-1)}$`) : null;
      if (dt <= 0) {
        clear();
        return false;
      }
      push.set(0, 0, 0);
      if (begun) {
        v.set(x, y, 0).sub(hips).divideScalar(dt);
        // Put somewhere else altogether: that isn't a move.
        if (v.length() > QUICK * 4) v.copy(going);
        else if (v.length() > QUICK) v.setLength(QUICK);
        w.copy(going);
        going.lerp(v, 1 - Math.exp(-45 * dt));
        push.copy(going).sub(w);
      } else going.set(0, 0, 0);
      hips.set(x, y, 0);
      const steps = Math.max(1, Math.ceil(dt / STEP));
      const h = dt / steps;

      // All of him gives a little as he lands or takes off.
      if (planted) bob = bobbing = 0;
      else bobbing -= push.y * 0.16;
      for (let i = 0; i < steps; i++) {
        bobbing += (-900 * bob - 22 * bobbing) * h;
        bob += bobbing * h;
      }
      bob = Math.min(0.07, Math.max(-0.1, bob));
      let most = Math.abs(bob) * 4 + Math.abs(bobbing) * 0.2;

      back.copy(root).invert();
      names.forEach((name, i) => {
        const parent = parents[i];
        const p = of.get(i);
        const held = p && ((legs === "stand" && LEG.test(name)) || (legs === "sit" && name.startsWith("thigh")) || (hanging && /^(uarm|farm|hand)R/.test(name)) || limb?.test(name));
        if (!p || held) {
          if (p) {
            p.off.set(0, 0, 0);
            p.speed.set(0, 0, 0);
            p.seen = false;
          }
          // Legs that stand and a hand that holds on don't follow what's above them.
          if (held || parent < 0) bent[i].identity();
          else bent[i].copy(bent[parent]);
          return;
        }
        const [often, damp, far, limpFar] = p.spring;
        const loose = p.name === "pack" || p.name.startsWith("string");
        // Where the pose has it; what hangs off his chest goes with his chest.
        if (loose) world[i].premultiply(bent[parent]);
        dir.copy(rest[i]).applyQuaternion(world[i]).applyQuaternion(root);
        // The pose itself moving shakes him too.
        if (p.seen && begun) {
          v.copy(dir).sub(p.was).multiplyScalar(p.long / dt);
          if (v.length() > QUICK) v.setLength(QUICK);
          w.copy(p.going);
          p.going.lerp(v, 1 - Math.exp(-45 * dt));
          p.speed.addScaledVector(w.sub(p.going), POSED).sub(push);
        } else p.going.set(0, 0, 0);
        p.was.copy(dir);
        p.seen = true;
        const stiff = (often * 2 * Math.PI) ** 2 * (loose ? 1 : 1 - 0.93 * limp);
        const drag = 2 * damp * Math.sqrt(stiff) + (loose ? 0 : 3.5 * limp);
        // His own weight is in the pose already, unless he's limp; what hangs
        // off him only feels it once he isn't upright.
        fall.set(0, -GRAVITY * (loose ? 0.5 : limp), 0);
        if (loose) fall.sub(v.set(0, -GRAVITY * 0.5, 0).applyQuaternion(world[parent]).applyQuaternion(root));
        for (let s = 0; s < steps; s++) {
          p.speed.addScaledVector(p.off, -stiff * h);
          p.speed.addScaledVector(going, -AIR * h * (loose ? 2 : 1));
          p.speed.addScaledVector(fall, h);
          p.speed.multiplyScalar(Math.exp(-drag * h));
          p.off.addScaledVector(p.speed, h);
          // Along the bone nothing gives.
          v.copy(dir).multiplyScalar(p.long).add(p.off).normalize();
          const reach = far + (limpFar - far) * (loose ? 0 : limp);
          const angle = dir.angleTo(v);
          if (angle > reach) {
            v.lerp(dir, 1 - reach / angle).normalize();
            p.speed.multiplyScalar(0.6);
          }
          p.off.copy(v).sub(dir).multiplyScalar(p.long);
          p.speed.addScaledVector(v, -p.speed.dot(v));
        }
        v.applyQuaternion(back);
        w.copy(v);
        allow(p, world[i], parent >= 0 ? world[parent] : world[i], w, limp);
        most = Math.max(most, p.speed.length() / p.long / 6);
        dir.applyQuaternion(back);
        bent[i].setFromUnitVectors(dir, w);
      });
      bent.forEach((turn, i) => world[i].premultiply(turn));
      begun = true;
      quiet = most < 0.01 ? quiet + 1 : 0;
      return quiet < 5;
    },
  };
};
export type Weight = ReturnType<typeof makeWeight>;
