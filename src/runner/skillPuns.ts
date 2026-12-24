// Hover a tool in the Skills sentence and Runner acts its name out, wherever
// he's standing: body language only, nothing is claimed in words. One short
// bit per tool in the sentence, still well within the director's five seconds.

import { add, clamp, smooth, type Bit } from "./bit";
import * as B from "./body";
import { wakeRunner } from "./director";
import { knockRing, type Spot } from "./rings";
import * as S from "./moves/skills";
import type { Vec3 } from "./poses";

type Act = { seconds: number; at: (t: number, hit: (when: number, speed: number) => void) => Bit };
const arc = (s: number) => 4 * clamp(s) * (1 - clamp(s));
/** Rises, holds and falls again between two times. */
const during = (t: number, a: number, b: number, ease = 0.2) => smooth(a, a + ease, t) * (1 - smooth(b - ease, b, t));
const stand = (...more: Parameters<typeof add>[1][]) => more.reduce(add, B.STAND);
/** Small hops on the spot: the height at `t`, one every `beat` seconds. */
const hops = (t: number, from: number, count: number, beat: number, high: number) => (t < from || t > from + count * beat ? 0 : arc(((t - from) % beat) / beat) * high);

/** By the tool's name in data/skills.ts. */
export const ACTS: Record<string, Act> = {
  // A snake goes by; he'd rather be up on tiptoe.
  Python: {
    seconds: 2.7,
    at: (t, hit) => {
      hit(0.45, 4);
      const scared = t > 0.12 && t < 2.2;
      const shiver = Math.sin(t * 55) * 0.05;
      return {
        pose: scared ? stand(S.arms([0.55 + shiver, -0.3, 0.75], [-0.6, 0.7, 0.35]), { thighL: [0.12, -0.3, 0.95], shinL: [-0.2, -0.95, -0.2], head: [shiver, 0.85, 0.5] }) : B.STAND,
        yaw: 0.3,
        up: 0.55 * arc((t - 0.12) / 0.33),
        face: scared ? "shocked" : "calm",
        mark: t > 0.1 && t < 1 ? "!" : undefined,
        props: [{ id: "snake", at: "world", offset: [0.62 - 0.72 * t, -0.47, 0.35], scale: during(t, 0.05, 2.5, 0.3), t }],
      };
    },
  },
  // One coffee too many.
  Java: {
    seconds: 2.7,
    at: (t, hit) => {
      const sip = during(t, 0.15, 1.05, 0.25);
      const wired = smooth(1.05, 1.2, t) * (1 - smooth(2.3, 2.6, t));
      const buzz = Math.sin(t * 70) * wired;
      [1.35, 1.6, 1.85, 2.1].forEach((when) => hit(when, 2.5));
      return {
        pose: stand(
          sip > 0.3 ? { ...S.left([0.45, -0.45, 0.75], [-0.55, 0.75, 0.35], [-0.6, 0.6, -0.2]), head: [0, 0.94, -0.35] } : S.left([0.4, -0.8, 0.45], [0, 0.1, 1]),
          wired > 0.1 ? { chest: [0.12 * buzz, 0.99, 0.05], ...S.right([-0.7 + 0.2 * buzz, 0.4, 0.3], [-0.5, 0.8, 0.3 * buzz]), head: [0.1 * buzz, 1, 0] } : {},
        ),
        yaw: 0.35,
        up: hops(t, 1.1, 4, 0.25, 0.14 * wired),
        face: wired > 0.1 ? "dizzy" : sip > 0.3 ? "happy" : "calm",
        props: [{ id: "mug", at: "world", offset: [0.2 - 0.1 * sip, 0.07 + 0.34 * sip, 0.3 - 0.06 * sip], turn: [-0.9 * sip + 0.12 * buzz, 0.35, 0.2 * buzz], t }],
      };
    },
  },
  // Strict.
  TypeScript: {
    seconds: 2.2,
    at: (t, hit) => {
      hit(0.2, 3);
      const stiff = t > 0.15 && t < 1.85;
      return {
        pose: stiff ? stand(S.back(1, -0.06), S.legs([0.04, -1, 0], [0.02, -1, -0.02], [0.2, -0.4, 0.88]), S.right([-0.1, -1, 0], [-0.02, -1, 0.02]), t > 0.4 ? S.left([0.85, 0.25, 0.3], [-0.75, 0.62, 0.05], [-0.9, 0.35, 0.05]) : S.left([0.1, -1, 0], [0.02, -1, 0.02])) : B.STAND,
        yaw: 0.05,
        up: 0.1 * arc((t - 0.05) / 0.15),
        face: stiff ? "angry" : "calm",
      };
    },
  },
  // C, plus one, plus one more.
  "C/C++": {
    seconds: 2.4,
    at: (t, hit) => {
      hit(0.75, 5);
      hit(1.75, 8);
      const up = t < 0.75 ? 0.35 * arc((t - 0.25) / 0.5) : 0.9 * arc((t - 0.95) / 0.8);
      const air = up > 0.03;
      return { pose: air ? stand(S.arms([0.35, 0.93, 0.1], [0.1, 0.99, 0.1]), S.legs([0.12, -0.9, 0.35], [0.05, -0.75, -0.65])) : t < 1.95 ? B.CROUCH : S.TADA, yaw: 0.3, up, face: "happy" };
    },
  },
  // Well, he does.
  "React.js": {
    seconds: 2.2,
    at: (t, hit) => {
      hit(0.45, 6);
      const gasp = t > 0.05 && t < 1.8;
      return {
        pose: t < 0.45 && gasp ? S.FLAIL : gasp ? stand(S.back(0.98, -0.18), S.arms([0.62, -0.35, 0.65], [-0.55, 0.82, 0.1], [-0.3, 0.95, 0])) : B.STAND,
        yaw: 0.2,
        up: 0.6 * arc((t - 0.05) / 0.4),
        face: gasp ? "shocked" : "calm",
        mark: gasp ? "!" : undefined,
      };
    },
  },
  // On to the next: a big wave through.
  "Next.js": {
    seconds: 2.2,
    at: (t) => {
      const go = during(t, 0.1, 1.95);
      const a = t * 9;
      return {
        pose: go > 0.2 ? stand(S.left([0.75, 0.1, 0.55], [0.25 - 0.8 * Math.sin(a), 0.55 + 0.4 * Math.cos(a), 0.35]), S.right([-0.7, -0.1, 0.6], [-0.85, 0.05, 0.5], [-1, 0, 0.2]), { chest: [-0.15, 0.98, 0.05] }) : B.STAND,
        yaw: 0.25,
        face: "happy",
      };
    },
  },
  // Right angles only.
  Angular: {
    seconds: 2.6,
    at: (t) => {
      const beat = Math.floor((t - 0.1) / 0.45);
      const L: Vec3[] = [[1, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]];
      const F: Vec3[] = [[0, 1, 0], [0, -1, 0], [-1, 0, 0], [0, 1, 0], [0, 1, 0]];
      const K: Vec3[] = [[1, 0, 0], [1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 0, 1]];
      const G: Vec3[] = [[0, -1, 0], [0, 1, 0], [0, -1, 0], [1, 0, 0], [0, -1, 0]];
      if (beat < 0 || beat > 4) return { pose: B.STAND, yaw: 0.1 };
      const m = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
      return { pose: stand(S.back(1, 0), S.left(L[beat], F[beat]), S.right(m(K[beat]), m(G[beat]))), yaw: beat === 4 ? Math.PI / 2 : 0, face: "calm" };
    },
  },
  // Yes. Yes. Yes.
  "Node.js": {
    seconds: 2,
    at: (t) => {
      const nod = Math.max(0, Math.sin(t * 11)) * during(t, 0.05, 1.8);
      return { pose: stand({ neck: [0, 0.98, 0.1 + 0.6 * nod], head: [0, 0.98, 0.75 * nod], chest: [0, 0.99, 0.12 * nod] }, S.left([0.45, -0.75, 0.5], [-0.1, 0.45, 0.88], [-0.1, 0.9, 0.4])), yaw: 0.25, face: "happy" };
    },
  },
  // The floor is hot.
  Firebase: {
    seconds: 2.6,
    at: (t, hit) => {
      const hot = t > 0.1 && t < 2.2;
      const a = t * 15;
      if (hot) for (let i = 1; i < 10; i++) hit(0.1 + i * 0.21, 1.6);
      const lift = (o: number) => Math.max(0, Math.sin(a + o));
      return {
        pose: hot
          ? stand(S.arms([0.85, 0.3 + 0.3 * Math.sin(a), 0.2], [0.6, 0.75, 0.1]), {
              thighL: [0.15, -0.95 + 0.9 * lift(0), 0.1 + 0.9 * lift(0)],
              shinL: [0.05, -0.95, -0.3],
              thighR: [-0.15, -0.95 + 0.9 * lift(Math.PI), 0.1 + 0.9 * lift(Math.PI)],
              shinR: [-0.05, -0.95, -0.3],
            })
          : B.STAND,
        yaw: 0.2,
        up: hot ? 0.06 + 0.08 * Math.abs(Math.sin(a)) : 0,
        face: hot ? "shocked" : "calm",
        mark: hot ? "sweat" : undefined,
        props: hot ? [{ id: "embers", at: "world", offset: [0, -0.52, 0], t, scale: during(t, 0.1, 2.2) }] : undefined,
      };
    },
  },
  // DROP. And, after a moment, ROLLBACK.
  SQL: {
    seconds: 2.9,
    at: (t, hit) => {
      hit(2.3, 6);
      const down = t < 0.45 ? 0 : t < 0.95 ? ((t - 0.45) / 0.5) ** 2 : 1;
      const again = smooth(1.5, 2.1, t);
      const up = t < 1.5 ? -1.25 * down : -1.25 * (1 - again) + 0.3 * arc((t - 1.8) / 0.5);
      return { pose: t < 0.2 ? B.STAND : t < 0.45 ? stand(S.arms([0.8, -0.5, 0.3], [0.7, 0.2, 0.6])) : t < 1.5 ? S.FLAIL : t < 2.3 ? B.PULL : B.PROUD, yaw: 0.15, up, face: t > 0.25 && t < 1.5 ? "shocked" : "happy", mark: t > 0.2 && t < 0.6 ? "?" : undefined, hoist: t > 1.4 && t < 2.2 };
    },
  },
  // It ships in a container.
  Docker: { seconds: 2.7, at: (t, hit) => lifting(t, hit, "crate") },
  // Greek for helmsman.
  Kubernetes: {
    seconds: 2.6,
    at: (t) => {
      const turn = 1.3 * Math.sin(t * 3.6) * (1 - smooth(1.9, 2.4, t));
      const hand = (side: number): Vec3 => [side * 0.5, 0.35 * -side * Math.sin(turn) - 0.05, 0.85];
      return {
        pose: stand(S.back(0.99, 0.1), { ...S.left([0.45, -0.45, 0.75], hand(1)), ...S.right([-0.45, -0.45, 0.75], hand(-1)) }, S.legs([0.4, -0.9, 0.1], [0.15, -0.98, -0.1])),
        yaw: 0.55,
        roll: 0.16 * Math.sin(turn),
        face: "happy",
        props: [{ id: "helm", at: "world", offset: [0.26, 0.2, 0.42], turn: [0, 0.55, -turn], scale: during(t, 0, 2.6, 0.25), t }],
      };
    },
  },
  // Somebody's cloud: he sits on it.
  AWS: { seconds: 2.8, at: (t, hit) => riding(t, hit, false) },
  "Google Cloud": { seconds: 2.8, at: (t, hit) => riding(t, hit, true) },
  // At your service.
  Jenkins: {
    seconds: 2.4,
    at: (t) => {
      const bow = during(t, 0.25, 1.9, 0.4);
      return {
        pose: stand(S.back(1 - 0.35 * bow, 0.85 * bow), { neck: [0, 1 - 0.4 * bow, bow], head: [0, 1 - 0.5 * bow, bow] }, S.legs([0.06, -1, 0], [0.02, -1, -0.03]), S.left([0.35, -0.6, 0.7], [-0.9, 0.05, 0.4]), S.right([-0.6, -0.7, -0.4], [0.7, -0.4, -0.55])),
        yaw: 0.6,
        face: "calm",
      };
    },
  },
  // Push.
  GitHub: {
    seconds: 2.7,
    at: (t) => {
      const push = during(t, 0.15, 2.3, 0.3);
      const a = t * 9;
      const slide = 0.42 * smooth(0.6, 1.9, t);
      return {
        pose: push > 0.3 ? stand(S.back(0.72, 0.7), S.arms([0.2, -0.4, 0.9], [0.05, -0.1, 1], [0, 0.9, 0.3]), { thighL: [0.12, -0.75, 0.5 * Math.sin(a)], shinL: [0.05, -0.8, -0.55], thighR: [-0.12, -0.75, -0.5 * Math.sin(a)], shinR: [-0.05, -0.8, -0.55] }) : B.STAND,
        yaw: -1.35,
        over: 0.3 - slide * push,
        face: "effort",
        mark: push > 0.5 ? "sweat" : undefined,
        props: [{ id: "crate", at: "world", offset: [-0.74, -0.2, 0], scale: 1.35 * push }],
      };
    },
  },
  // It flows: a wave from one hand to the other.
  TensorFlow: {
    seconds: 2.8,
    at: (t) => {
      const go = during(t, 0.05, 2.5, 0.3);
      const w = (o: number) => 0.55 * Math.sin(t * 7 - o) * go;
      return {
        pose: stand({ uarmL: [1, w(0.6), 0.05], farmL: [1, w(1.4), 0.05], handL: [1, w(2.4) * 1.3, 0.05], uarmR: [-1, -w(0) + 0, 0.05], farmR: [-1, -w(-0.8), 0.05], handR: [-1, -w(-1.8) * 1.3, 0.05], hips: [0.16 * Math.sin(t * 7) * go, 1, 0], chest: [-0.2 * Math.sin(t * 7 - 0.8) * go, 1, 0], head: [0.15 * Math.sin(t * 7 - 1.6) * go, 1, 0] }),
        yaw: 0.05,
        face: "happy",
        mark: "♪",
      };
    },
  },
  // Nose in a book until it clicks.
  "Scikit-learn": {
    seconds: 2.8,
    at: (t) => {
      const got = t > 1.7 && t < 2.6;
      const scan = Math.sin(t * 9) * 0.18;
      return {
        pose: got ? stand(S.left([0.35, -0.75, 0.55], [-0.3, 0.1, 0.95]), S.right([-0.35, 0.9, 0.2], [-0.05, 1, 0.1])) : stand(S.arms([0.3, -0.75, 0.6], [-0.3, 0.3, 0.9]), { neck: [0, 0.85, 0.5], head: [scan, 0.8, 0.6] }),
        yaw: 0.35,
        face: got ? "happy" : "calm",
        mark: got ? "!" : undefined,
        props: [{ id: "book", at: "world", offset: got ? [0.12, 0.05, 0.3] : [0.1, 0.17, 0.27], turn: [-0.55, 0.35, 0] }],
      };
    },
  },
  // Blah blah blah.
  NLP: {
    seconds: 2.4,
    at: (t) => {
      const go = during(t, 0.05, 2.1);
      const a = Math.sin(t * 11) * go;
      const b = Math.sin(t * 8 + 1) * go;
      return { pose: stand(S.left([0.5, -0.5, 0.6], [0.2 + 0.4 * a, 0.5 + 0.4 * b, 0.6]), S.right([-0.5, -0.5, 0.6], [-0.2 + 0.4 * b, 0.5 - 0.4 * a, 0.6]), { head: [0.12 * b, 0.99, 0.1 * a] }), yaw: 0.2, face: "happy", mark: go > 0.3 ? "…" : undefined };
    },
  },
  // Lovely hands. How many?
  "Gen AI": {
    seconds: 3,
    at: (t) => {
      const grown = during(t, 0.5, 2.6, 0.25);
      const seen = t > 0.95 && t < 2.6;
      const w = Math.sin(t * 12);
      return {
        pose: t < 0.5 ? stand(S.left([0.35, -0.7, 0.6], [-0.35, 0.85, 0.4])) : seen ? stand(S.arms([0.55, -0.5, 0.65], [0.15, 0.75, 0.65], [0, 1, 0.1]), { head: [0.3 * Math.sign(Math.sin(t * 5)), 0.93, 0.25] }) : B.STAND,
        yaw: 0.1,
        face: seen ? "shocked" : "calm",
        mark: t < 0.5 ? "…" : seen && t < 1.8 ? "!" : undefined,
        props: [{ id: "arms", at: "chest", scale: grown, turn: [0, 0, 0.16 * w * grown], t }],
      };
    },
  },
  // Heavy lifting.
  "AI Infra": { seconds: 2.7, at: (t, hit) => lifting(t, hit, "barbell") },
};

// Clicked on: three answers in turn, each less patient than the last.
export const POKES: Act[] = [
  { seconds: 1.5, at: (t, hit) => (hit(0.5, 6), { pose: t < 0.5 ? S.FLAIL : t < 1.3 ? B.PEER : B.STAND, yaw: 0.2, up: 0.5 * arc(t / 0.5), face: "shocked", mark: "!" }) },
  {
    seconds: 1.9,
    at: (t, hit) => {
      [0.3, 0.6, 0.9, 1.2].forEach((when) => hit(when, 3));
      const shake = Math.sin(t * 24) * 0.25;
      return { pose: t < 1.6 ? stand(S.left([0.6, 0.45, 0.5], [0.1 + shake, 0.9, 0.35]), S.right([-0.88, -0.45, -0.15], [0.72, -0.66, 0.2]), { thighR: [-0.15, t % 0.3 < 0.15 ? -0.6 : -1, t % 0.3 < 0.15 ? 0.75 : 0], shinR: [-0.05, -1, -0.1] }) : B.PROUD, yaw: 0.05, face: "angry" };
    },
  },
  // Stamps too hard: the ring sends him up, and he comes down dizzy.
  {
    seconds: 2.9,
    at: (t, hit) => {
      hit(0.3, 10);
      hit(1.7, 9);
      if (t < 0.45) return { pose: B.CROUCH, yaw: 0.1, face: "angry", squash: 0.85 };
      if (t < 1.7) return { pose: S.FLAIL, yaw: 0.1, pitch: Math.PI * 4 * smooth(0.45, 1.65, t), up: 1.9 * arc((t - 0.45) / 1.25), face: "shocked" };
      const w = Math.sin(t * 9) * (1 - smooth(2.4, 2.8, t));
      return { pose: stand(S.back(0.98, 0.15), S.arms([0.8, -0.5, 0.2], [0.75, -0.4, 0.4]), { chest: [0.25 * w, 0.95, 0.15], head: [-0.2 * w, 0.97, 0.1] }), yaw: 0.2, roll: 0.12 * w, face: "dizzy", squash: t < 1.85 ? 0.75 : 1 };
    },
  },
];
// Nobody has done anything for a while: he has a yo-yo.
export const YOYO: Act = {
  seconds: 4,
  at: (t) => {
    const out = Math.abs(Math.sin(t * 3.4)) * during(t, 0.3, 3.7);
    return { pose: stand(S.left([0.45, -0.5, 0.7], [0.1, -0.1 - 0.35 * out, 0.95]), { head: [0.05, 0.93, 0.3 + 0.12 * out] }), yaw: 0.45, face: "calm", props: [{ id: "yoyo", at: "palmL", t: out * 0.42, scale: during(t, 0, 4, 0.2) }] };
  },
};

function lifting(t: number, hit: (when: number, speed: number) => void, id: string): Bit {
  hit(0.95, 3);
  hit(2.3, 6);
  const shake = Math.sin(t * 45) * 0.04;
  const [pose, up]: [Bit["pose"], number] =
    t < 0.45
      ? [stand(S.back(0.6, 0.8), S.arms([0.25, -0.6, 0.75], [0.05, -0.95, 0.3]), S.legs([0.35, -0.4, 0.85], [0.05, -0.85, -0.5])), -0.32]
      : t < 0.95
        ? [stand(S.arms([0.5, -0.6, 0.6], [0.05, 0.85, 0.5]), S.legs([0.3, -0.75, 0.6], [0.06, -0.85, -0.52])), 0.2]
        : t < 2.1
          ? [stand(S.arms([0.42 + shake, 0.9, 0.08], [0.06 + shake, 1, 0.05]), S.legs([0.32, -0.94, 0.12 + shake], [0.1, -0.99, -0.08]), { head: [0, 0.98, -0.15] }), 0.63]
          : [t < 2.3 ? S.TADA : B.PROUD, -0.4];
  return {
    pose,
    yaw: 0.15,
    face: t < 2.1 ? "effort" : "happy",
    mark: t > 0.95 && t < 2.1 ? "sweat" : undefined,
    props: t < 2.35 ? [{ id, at: "world", offset: [0, t < 2.1 ? up : 0.63 - ((t - 2.1) / 0.2) ** 2, t < 0.95 ? 0.25 : t < 2.1 ? 0.03 : 0.35], t, scale: 1 - smooth(2.25, 2.35, t) }] : undefined,
  };
}

function riding(t: number, hit: (when: number, speed: number) => void, standing: boolean): Bit {
  hit(2.45, 5);
  const on = during(t, 0.1, 2.45, 0.45);
  const sway = Math.sin(t * 4) * on;
  return {
    pose: on < 0.15 ? B.STAND : standing ? stand(S.arms([0.95, 0.15 + 0.2 * sway, 0.1], [0.95, 0.1 + 0.2 * sway, 0.2]), { ...S.legs([0.35, -0.85, 0.35], [0.1, -0.85, -0.5]), chest: [0.15 * sway, 0.99, 0.1] }) : add(B.LOUNGE, S.right([-0.6, -0.75, -0.2], [-0.4, -0.7, 0.5])),
    yaw: standing ? 1.1 : 0.5,
    roll: 0.1 * sway,
    up: 0.42 * on,
    over: 0.22 * sway,
    face: standing ? "love" : "happy",
    props: [{ id: "cloud", at: "world", offset: [0, standing ? -0.5 : -0.18, 0], scale: on, t }],
  };
}

// ---- which one ----

let act: Act = YOYO;
let word: HTMLElement | null = null;
/** Seconds into the act; below 0 while the pointer may only be passing. */
let since = 0;
const DWELL = 0.09;
let acting = false;

/** The word he looks at while the pointer is on it, but not during his act:
    then his face is for the visitor. */
export const lookingAt = () => {
  if (!word || (acting && since >= 0)) return null;
  const r = word.getBoundingClientRect();
  return { x: r.right, y: r.top + r.height / 2 };
};
const begin = (next: Act, from = 0) => {
  act = next;
  since = from;
  acting = true;
};
let pokes = 0;
export const poked = () => begin(POKES[pokes++ % POKES.length]);
export const fidget = () => begin(YOYO);
/** Hears which tool of the sentence the pointer is on. */
export const watchWords = () => {
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const over = (e.target as Element).closest?.<HTMLElement>("#skills [data-tool]") ?? null;
    if (over === word) return;
    word = over;
    if (over && ACTS[over.dataset.tool!]) {
      begin(ACTS[over.dataset.tool!], -DWELL);
    } else if (since < 0) acting = false;
    wakeRunner();
  });
};
export const stopPun = () => {
  acting = false;
};

/** The act under way, `dt` further on, or null; `where` is the ring he's on. */
export const pun = (dt: number, where: Spot | null): Bit | null => {
  if (!acting) return null;
  const before = since;
  since += dt;
  if (since < 0) return null;
  if (since > act.seconds) {
    acting = false;
    return null;
  }
  const hit = (when: number, speed: number) => {
    if (where && before < when && since >= when) knockRing(where.layer, where.deg, speed);
  };
  return { ...act.at(since, hit), busy: true };
};
