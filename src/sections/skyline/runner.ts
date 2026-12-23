// Runner in the footer's city: turns what he's doing there into a pose of
// the shared figure (src/runner) and where to set it among the letters.

import { makeRunner, mix, POSES, swingAt, type Pose } from "../../runner/figure";
import type { Theme } from "../../lib/theme";

/** What he's doing, in the city's pixels. */
export type Moment = {
  mode: "away" | "stand" | "ready" | "air" | "swing" | "zip" | "fall" | "sit" | "wave";
  x: number;
  y: number;
  /** Where his feet should be when he stands. */
  feet: number;
  /** Where his hand should be when he hangs. */
  hand: { x: number; y: number };
  dir: number;
  /** How the whole body lies (radians, clockwise). */
  lean: number;
  /** How far round a somersault and a twist he is, in radians. */
  flip: number;
  twist: number;
  /** Through the flight, 0 to 1; through the swing, -1 (falling) to 1. */
  flight: number;
  swing: number;
  tucked: boolean;
  landing: boolean;
  /** Seconds in this mode. */
  since: number;
  /** Degrees up (or down) he looks while standing. */
  look: number;
};

const TURNED = 0.96; // how far he faces the way he's going (radians)

/** The pose for a moment, and how quickly he gets into it. */
const poseFor = (m: Moment): [Pose, number] => {
  if (m.mode === "swing") return [swingAt(m.swing), 12];
  if (m.mode === "zip") return [swingAt(-1), 18];
  if (m.mode === "ready") return [POSES.land, 26];
  if (m.mode === "stand") return m.since < 0.3 ? [POSES.land, 30] : [POSES.stand, 7];
  if (m.mode === "fall") return [mix(POSES.fall, POSES.fly, 0.35 + 0.35 * Math.sin(m.y * 0.12)), 10];
  if (m.mode === "sit") return [POSES.sit, 22];
  if (m.mode === "wave") return [mix(POSES.wave, POSES.wave2, 0.5 + 0.5 * Math.sin(m.since * 12)), 14];
  if (m.tucked && m.flight > 0.12 && m.flight < 0.72) return [POSES.tuck, 17];
  if (m.flight < 0.4) return [POSES.fly, 13];
  return m.landing ? [POSES.land, 14] : [POSES.reach, 14];
};

export const makeCityRunner = async (tall: number, ratio: number, theme: Theme) => {
  const figure = await makeRunner(ratio, theme);
  const side = Math.ceil(tall * 2.26);
  let height = tall;
  figure.size(side, tall);
  let yaw = TURNED;
  let hanging = 0;
  let standing = 0;
  let up = 0;
  let across = 0;
  const at = { x: 0, y: 0 };
  const hand = { x: 0, y: 0 };
  return {
    canvas: figure.canvas,
    side,
    /** Eases him to another height; true while he changes. */
    grow: (to: number, dt: number) => {
      const by = (Math.min(to, tall) - height) * (1 - Math.exp(-6 * dt));
      height += by;
      figure.size(side, height);
      return Math.abs(by) > 0.05;
    },
    get height() {
      return height;
    },
    /** His hips and his grip, in the city's pixels. */
    at,
    hand,
    /** Brings him to this moment; true while he's still moving. */
    update: (m: Moment, dt: number) => {
      const near = (rate: number) => 1 - Math.exp(-rate * dt);
      const [pose, rate] = poseFor(m);
      const moved = figure.set(pose, near(rate));
      const down = m.mode === "stand" || m.mode === "ready" || m.mode === "sit" || m.mode === "wave";
      const turn = (m.dir * (m.mode === "wave" ? 0.25 : m.mode === "stand" && m.since > 0.5 ? 0.6 : TURNED) - yaw) * near(8);
      yaw += turn;
      figure.turn(yaw + m.twist * m.dir, Math.abs(m.flip), m.lean);
      const hang = m.mode === "swing" || m.mode === "zip";
      const nodUp = ((hang ? -0.05 : (m.look * Math.PI) / 180) - up) * near(rate);
      const nodSide = (m.dir * (hang ? -0.5 : m.mode === "air" ? -0.3 : 0) - across) * near(rate);
      up += nodUp;
      across += nodSide;
      figure.nod(up, across);
      const h = ((hang ? 1 : 0) - hanging) * near(m.mode === "swing" ? 14 : 9);
      const s = ((down || (m.landing && m.flight > 0.8) ? 1 : 0) - standing) * near(down ? 40 : 14);
      hanging += h;
      standing += s;
      const grip = figure.grip();
      at.x = m.x + hanging * (m.hand.x - grip.x - m.x);
      const y = m.y + standing * (m.feet - (m.mode === "sit" ? figure.seat() : figure.sole()) - m.y);
      at.y = y + hanging * (m.hand.y - grip.y - y);
      hand.x = at.x + grip.x;
      hand.y = at.y + grip.y;
      figure.draw();
      return Math.max(moved, Math.abs(nodUp), Math.abs(nodSide)) > 0.0015 || Math.abs(turn) > 0.0008 || Math.abs(h) + Math.abs(s) > 0.0008;
    },
    dispose: figure.dispose,
  };
};
export type CityRunner = Awaited<ReturnType<typeof makeCityRunner>>;
