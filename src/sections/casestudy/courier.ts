import type { Theme } from "../../lib/theme";
import { PEER, PROUD, STAND } from "../../runner/body";
import { makeRunner, mix, POSES, type Face, type Pose, type PropUse } from "../../runner/figure";
import { RUN } from "../../runner/moves/work";
import type { Stop } from "./walks";
import type { Camera, Spot } from "./view";

// Runner in a case study's world: the shared figure (src/runner), turned the
// way the world's camera sees him and drawn into its canvas.

/** His height, in the world's units. */
const HEIGHT = 1.55;
/** One stride, in the world's units. */
const STRIDE = 1.5;

const add = (pose: Pose, more: Pose): Pose => ({ ...pose, ...more });
const HOLDS = add(STAND, { uarmR: [-0.42, -0.62, 0.62], farmR: [0.12, 0.5, 0.86], handR: [0.05, 0.9, 0.4] });
const POINTS = add(STAND, { uarmL: [0.75, 0.2, 0.6], farmL: [0.8, 0.35, 0.45], handL: [0.8, 0.35, 0.45], chest: [0.05, 0.99, 0.05] });
const SHRUG = add(STAND, { uarmL: [0.65, -0.65, 0.35], farmL: [0.75, 0.35, 0.55], handL: [0.85, 0.3, 0.4], uarmR: [-0.65, -0.65, 0.35], farmR: [-0.75, 0.35, 0.55], handR: [-0.85, 0.3, 0.4], head: [0.14, 0.97, 0.1] });

const PAGE: PropUse = { id: "page", at: "palmR", scale: 0.5 };
const GLASS: PropUse = { id: "magnifier", at: "palmR" };
type Act = { pose: Pose; face?: Face; props?: PropUse[] };
const ACTS: Record<NonNullable<Stop["act"]>, Act> = {
  waits: { pose: HOLDS, props: [PAGE] },
  searches: { pose: add(PEER, { uarmR: HOLDS.uarmR, farmR: HOLDS.farmR, handR: HOLDS.handR }), props: [GLASS] },
  reads: { pose: add(HOLDS, { neck: [0, 0.8, 0.6], head: [0, 0.75, 0.66] }), props: [PAGE] },
  shows: { pose: add(HOLDS, { uarmR: [-0.4, 0.5, 0.6], farmR: [-0.1, 0.95, 0.2] }), face: "happy", props: [PAGE] },
  proud: { pose: PROUD, face: "happy" },
  caught: { pose: SHRUG, face: "wink" },
  points: { pose: POINTS, face: "happy" },
};
export const KIT = ["page", "magnifier"];

export type Going = {
  /** World heading and how fast he's going, in units a second. */
  dx: number;
  dz: number;
  speed: number;
  /** How far along the walk he is, for his stride. */
  far: number;
  air: boolean;
  act: Stop["act"];
};

const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export const makeCourier = async (theme: Theme, ratio: number) => {
  const figure = await makeRunner(ratio, theme, false, KIT);
  figure.canvas.style.cssText = "display:none";
  let yaw = 0.3;
  let running = 0;
  let side = 0;
  return {
    theme: figure.theme,
    dispose: figure.dispose,
    /** Brings him to this moment; true while he's still moving. */
    update: (going: Going, cam: Camera, foot: Spot, dt: number): boolean => {
      const k = (rate: number) => 1 - Math.exp(-rate * dt);
      const runs = going.speed > 0.25;
      const act = going.act ? ACTS[going.act] : null;
      running += ((runs ? 1 : 0) - running) * k(12);
      const target = runs ? Math.atan2(going.dx, going.dz) + cam.yaw : 0.35;
      const turn = near(target - yaw) * k(runs ? 11 : 7);
      yaw = near(yaw + turn);
      const legs = going.air ? POSES.fly : RUN((going.far / STRIDE) * 2 * Math.PI);
      const rest = act?.pose ?? STAND;
      const pose = running > 0.98 ? legs : running < 0.02 ? rest : mix(rest, legs, running);
      const moved = figure.set(pose, k(runs ? 26 : 10));
      figure.face(runs ? "calm" : (act?.face ?? "calm"));
      figure.props(runs ? [PAGE] : (act?.props ?? []));
      // Seen from above: his turn, tipped the way the camera looks down.
      const [c, s, C, S] = [Math.cos(yaw), Math.sin(yaw), Math.cos(cam.pitch * 0.8), Math.sin(cam.pitch * 0.8)];
      figure.turn(Math.asin(Math.max(-1, Math.min(1, C * s))), Math.atan2(S, C * c), -Math.atan2(S * s, c));
      const height = HEIGHT * foot.s;
      const want = Math.ceil((height * 2.5) / 60) * 60;
      if (want > side || want < side - 120) side = want;
      figure.size(side, height);
      figure.draw();
      return moved > 0.002 || Math.abs(turn) > 0.001 || Math.abs((runs ? 1 : 0) - running) > 0.01;
    },
    /** Stands him with his soles on a point of the canvas. */
    draw: (c: CanvasRenderingContext2D, foot: Spot) => {
      c.drawImage(figure.canvas, foot.x - side / 2, foot.y - figure.sole() - side / 2, side, side);
    },
  };
};
export type Courier = Awaited<ReturnType<typeof makeCourier>>;
