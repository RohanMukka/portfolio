import { HALF_D, HALF_W, TALL, type Part, type System } from "./system";
import { eyeOf, type Camera, type Eye } from "./view";

// How a stop of the walk is framed beside its words: moved over or up,
// turned the other way or seen from a little further, until the blocks the
// words are about stand clear of them and whole.
// What still has no room goes into the floor. Worked out once for where he
// ends up, so nothing goes up and down on the way.

/** Where the words end, as a part of the width (.world in index.css). */
const WORDS_END = 0.405;
/** The lowest a named block's front may reach, and the highest his head, as
    parts of the height: whole labels, and him clear of the header. */
const LOWEST = 0.965;
const HEADROOM = 0.15;
const HIS_TOP = TALL + 1.75;
/** How far the picture moves over for a neighbour nobody mentions. */
const SOFT = 0.1;

export type Frame = { camera: Camera; /** Which blocks have room. */ room: boolean[] };

const edges = (eye: Eye, { x, z }: Part) => {
  const xs = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [0, TALL].map((y) => eye(x + a * HALF_W, y, z + b * HALF_D).x)));
  return [Math.min(...xs), Math.max(...xs)];
};

/** How many pixels a block reaches over the end of the words, as the camera is now. */
export const overWords = (eye: Eye, part: Part, width: number) => WORDS_END * width - 3 - edges(eye, part)[0];

/** How far down the front of a block reaches, with its label. */
const foot = (eye: Eye, { x, z }: Part) => Math.max(...[-1, 1].map((a) => eye(x + a * HALF_W, 0, z + HALF_D).y));

/** `view` is the usual camera with him at the stop `at`; `about` are the other blocks its words name. */
export const frameStop = (system: System, view: Camera, at: string, about: string[], width: number, height: number): Frame => {
  const part = (id: string) => system.parts.find((p) => p.id === id)!;
  const start = WORDS_END * width;
  const me = part(at);
  const named = [me, ...about.map(part)];
  // The ones a road leads to.
  const near = system.roads.flatMap((r) => (r.from === at ? [part(r.to)] : r.to === at ? [part(r.from)] : []));
  let best: { cost: number; camera: Camera } | null = null;
  for (const turn of [1, -1])
    for (const away of [1, 1.1, 1.2, 1.3]) {
      const camera = { ...view, yaw: view.yaw * turn, dist: view.dist * away };
      const eye = eyeOf(camera, width, height);
      const most = width * 0.97 - edges(eye, me)[1];
      const need = start - Math.min(...named.map((p) => edges(eye, p)[0]));
      let over = Math.max(0, Math.min(need, most));
      // A neighbour gets its room as far as that's cheap.
      for (const p of near) {
        const by = start - edges(eye, p)[0];
        if (by > over && by <= Math.min(most, SOFT * width)) over = by;
      }
      // Up, for the ones that would stand half out of the window below.
      const low = Math.max(...named.map((p) => foot(eye, p))) - LOWEST * height;
      const room = Math.max(0, eye(me.x, HIS_TOP, me.z).y - HEADROOM * height);
      const up = Math.max(0, Math.min(low, room));
      const cut = Math.max(...named.map((p) => edges(eye, p)[1])) + over - width * 0.985;
      const cost = Math.max(0, need - most, low - room) * 60 + Math.max(0, cut) * 8 + over * 0.3 + (away - 1) * width + (turn < 0 ? width * 0.05 : 0);
      if (!best || cost < best.cost) best = { cost, camera: { ...camera, ox: camera.ox + over / width, oy: camera.oy - up / height } };
    }
  const { camera } = best!;
  const eye = eyeOf(camera, width, height);
  return { camera, room: system.parts.map((p) => edges(eye, p)[0] > start - 2) };
};
