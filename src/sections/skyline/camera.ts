// Where the picture looks while the visitor races: in close behind Runner,
// far enough out to keep the next hook and the AI in it, all of the city if
// that's what it takes, and a last look at
// whoever is on the finish. Only the picture moves; the race never knows.

import type { View } from "./buildings";

type Point = { x: number; y: number };
export type Shot = {
  you: Point;
  /** Pixels a second. */
  speed: number;
  /** Who else, and what else, should be in it. */
  rival: Point | null;
  hook: Point | null;
  tall: number;
  /** Seconds since it was over, or -1; then where the finish is. */
  over: number;
  finish: Point;
};
/** The part of the canvas the window shows, in the city's pixels. */
type Glass = { width: number; height: number; base: number; sky: number; under: number; top: number; tall: number };

const CLOSEST = 1.6;
/** How long the look at the finish lasts. */
export const FINISH_S = 1.25;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const makeCamera = (glass: () => Glass) => {
  const view: View = { x: 0, y: 0, zoom: 1 };
  let started = false;
  /** The eye: how far to the side of the middle, how high (both of the
      eye's own scale), and how much nearer. */
  const eye = { x: 0, y: 0, near: 0 };
  /** Which part of the city, for a zoom about a point: his place on the
      window (0 to 1) stays, unless the ground or the sky runs out. */
  const aim = (at: Point, zoom: number, across: number, high = 0.8, up = 0.52) => {
    const g = glass();
    const place = (y: number, on: number) => y - (g.top + on * g.tall + g.sky) / zoom;
    const low = place(g.base, 0.93);
    return {
      x: clamp(at.x - (across * g.width) / zoom, 0, g.width - g.width / zoom),
      y: clamp(clamp(place(at.y, up), low, place(g.base, high)), -g.sky, g.height + g.under - (g.sky + g.height + g.under) / zoom),
    };
  };
  const go = (to: View, side: number, up: number, near: number, dt: number, rate: number) => {
    const k = 1 - Math.exp(-rate * dt);
    // By its middle, so it closes in on what it looks at.
    const { width } = glass();
    const middle = view.x + width / view.zoom / 2;
    const want = to.x + width / to.zoom / 2;
    const zoom = view.zoom * (to.zoom / view.zoom) ** k;
    const x = middle + (want - middle) * k;
    view.y += (to.y - view.y) * k;
    view.zoom = zoom;
    view.x = clamp(x - width / zoom / 2, 0, width - width / zoom);
    eye.x += (side - eye.x) * k;
    eye.y += (up - eye.y) * k;
    eye.near += (near - eye.near) * k;
    return Math.abs(to.zoom - zoom) > 0.002 || Math.abs(want - x) > 0.4 || Math.abs(to.y - view.y) > 0.4 || Math.abs(side - eye.x) + Math.abs(near - eye.near) > 0.004;
  };
  return {
    view,
    eye,
    /** Follows the race; true while it moves. */
    follow: (s: Shot, dt: number) => {
      const g = glass();
      if (!started) view.y = -g.sky;
      started = true;
      if (s.over >= 0) {
        if (s.over > FINISH_S) return go({ x: 0, y: -g.sky, zoom: 1 }, 0, 0, 0, dt, 2.6);
        const zoom = g.width < 700 ? 1.6 : 2;
        return go({ ...aim({ x: s.finish.x, y: s.finish.y }, zoom, 0.6, 1.4, 0.56), zoom }, -0.5, -0.45, 0.25, dt, 6);
      }
      // All that matters in it, with room to land.
      const all = [s.you.x - s.tall * 2.2, s.you.x + s.tall * 3.6];
      if (s.hook) all.push(s.hook.x + s.tall * 1.6);
      if (s.rival) all.push(s.rival.x - s.tall * 1.2, s.rival.x + s.tall * 2);
      const left = Math.min(...all);
      const wide = Math.max(...all) - left;
      const zoom = clamp(g.width / wide, 1, g.width < 700 ? 1.25 : CLOSEST);
      const spot = aim(s.you, zoom, clamp((s.you.x - left) / wide, 0.28, 0.6));
      const span = g.width / zoom;
      spot.x = clamp(clamp(spot.x, left + wide - span, left), 0, g.width - span);
      // Behind him as he sets out, ahead of him as he comes in, and lower the higher he is.
      const through = clamp(s.you.x / g.width, 0, 1);
      return go({ ...spot, zoom }, through * 1.5 - 0.75, 0.25 - 0.5 * clamp((g.base - s.you.y) / (g.height * 0.9), 0, 1), clamp(s.speed / (s.tall * 14), 0, 0.3), dt, 3.4);
    },
    /** Back to the whole city; true while it's on the way. */
    rest: (dt: number) => {
      if (!started) return false;
      const g = glass();
      const moving = go({ x: 0, y: -g.sky, zoom: 1 }, 0, 0, 0, dt, 3.6);
      if (!moving) {
        Object.assign(view, { x: 0, y: -g.sky, zoom: 1 });
        Object.assign(eye, { x: 0, y: 0, near: 0 });
        started = false;
      }
      return moving;
    },
    /** A place in the city, on the canvas as it's shown (from the city's top left). */
    on: (p: Point): Point => {
      const { sky } = glass();
      return started ? { x: (p.x - view.x) * view.zoom, y: (p.y - view.y) * view.zoom - sky } : p;
    },
    get active() {
      return started;
    },
  };
};
