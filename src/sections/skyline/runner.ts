// Runner in the footer's city: turns what he's doing there into a pose of
// the shared figure (src/runner) and where to set it among the letters.

import { makeRunner, mix, POSES, swingAt, type Pose } from "../../runner/figure";
import { motionPaused } from "../../lib/motion";
import type { Theme } from "../../lib/theme";
import type { Mark } from "../../runner/extras";
import type { Face, PropUse } from "../../runner/figure";
import type { ActMoment } from "./acts";

/** What he's doing, in the city's pixels. */
export type Moment = {
  mode: "away" | "stand" | "ready" | "air" | "swing" | "zip" | "fall" | "act";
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
  /** What he's playing at, in mode "act": x and feet are where he began. */
  act?: ActMoment;
  face?: Face;
  mark?: Mark | null;
  /** 1 as he is; stretched above it, squashed below. */
  squash?: number;
};

const TURNED = 0.96; // how far he faces the way he's going (radians)

/** The pose for a moment, and how quickly he gets into it. */
const poseFor = (m: Moment): [Pose, number] => {
  if (m.mode === "swing") return [swingAt(m.swing), 12];
  if (m.mode === "zip") return [swingAt(-1), 18];
  if (m.mode === "ready") return [POSES.land, 26];
  if (m.mode === "stand") return m.since < 0.3 ? [POSES.land, 30] : [POSES.stand, 7];
  if (m.mode === "fall") return [mix(POSES.fall, POSES.fly, 0.35 + 0.35 * Math.sin(m.y * 0.12)), 10];
  if (m.act) return [m.act.pose, 40];
  if (m.tucked && m.flight > 0.12 && m.flight < 0.72) return [POSES.tuck, 17];
  if (m.flight < 0.4) return [POSES.fly, 13];
  return m.landing ? [POSES.land, 14] : [POSES.reach, 14];
};

export const makeCityRunner = async (tall: number, ratio: number, theme: Theme, ai = false) => {
  const figure = await makeRunner(ratio, theme, ai, ai ? ["antenna", "stars"] : ["stars"]);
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
  /** Over his head, for a sign. */
  const over = { x: 0, y: 0 };
  /** The AI's antenna bends back as he goes, and springs. */
  let bent = 0;
  let bend = 0;
  let was = { x: 0, y: 0 };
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
    /** This tall at once. */
    be: (tall: number) => {
      height = tall;
    },
    get height() {
      return height;
    },
    /** His hips and his grip, in the city's pixels. */
    at,
    hand,
    over,
    /** Brings him to this moment; true while he's still moving. */
    update: (m: Moment, dt: number) => {
      const near = (rate: number) => 1 - Math.exp(-rate * dt);
      const { act } = m;
      const [pose, rate] = poseFor(m);
      const moved = figure.set(pose, near(rate));
      const down = m.mode === "stand" || m.mode === "ready" || !!act;
      // Out of an act the short way round, however often he spun in it.
      if (!act) yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      const turn = ((act ? act.yaw : m.dir * (m.mode === "stand" && m.since > 0.5 ? 0.6 : TURNED)) - yaw) * near(act ? 30 : 8);
      yaw += turn;
      figure.squash(act?.squash ?? m.squash ?? 1);
      figure.turn(yaw + m.twist * m.dir, act ? act.pitch : Math.abs(m.flip), act ? act.roll : m.lean);
      figure.face(act?.face ?? m.face ?? "calm");
      const props = (act?.props ?? []) as PropUse[];
      if (ai) {
        const speed = Math.hypot(m.x - was.x, m.y - was.y) / Math.max(dt, 0.001) / tall;
        bend += ((Math.min(1.1, speed * 0.13) - bent) * 260 - bend * 9) * dt;
        bent += bend * dt;
        figure.props([...props, { id: "antenna", at: "head", offset: [0, 0.225, 0], t: bent }]);
      } else figure.props(props);
      was = { x: m.x, y: m.y };
      const hang = m.mode === "swing" || m.mode === "zip";
      const nodUp = ((act ? 0 : hang ? -0.05 : (m.look * Math.PI) / 180) - up) * near(rate);
      const nodSide = ((act ? 0 : m.dir * (hang ? -0.5 : m.mode === "air" ? -0.3 : 0)) - across) * near(rate);
      up += nodUp;
      across += nodSide;
      figure.nod(up, across);
      const swinging = figure.weigh(motionPaused() ? 0 : dt, at.x / height, at.y / height, { legs: down ? (act?.sitting ? "sit" : "stand") : undefined, hanging: hang });
      const h = ((hang ? 1 : 0) - hanging) * near(m.mode === "swing" ? 14 : 9);
      const s = ((down || (m.landing && m.flight > 0.8) ? 1 : 0) - standing) * near(down ? 40 : 14);
      hanging += h;
      standing += s;
      const grip = figure.grip();
      at.x = m.x + hanging * (m.hand.x - grip.x - m.x);
      // On his feet, or on his head, whichever is lower.
      const low = act?.sitting ? figure.seat() : Math.max(figure.sole(), act ? figure.spot("head", [0, 0.2, 0]).y : -Infinity);
      const y = m.y + standing * (m.feet - low - m.y);
      at.y = y + hanging * (m.hand.y - grip.y - y);
      hand.x = at.x + grip.x;
      hand.y = at.y + grip.y;
      const top = figure.spot("head", [0, 0.24, 0]);
      over.x = at.x + top.x;
      over.y = at.y + top.y;
      figure.draw();
      return swinging || Math.max(moved, Math.abs(nodUp), Math.abs(nodSide)) > 0.0015 || Math.abs(turn) > 0.0008 || Math.abs(h) + Math.abs(s) > 0.0008 || (ai && Math.abs(bend) > 0.02);
    },
    dispose: figure.dispose,
  };
};
export type CityRunner = Awaited<ReturnType<typeof makeCityRunner>>;
