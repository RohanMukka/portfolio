import { diagrams } from "../../data/diagrams";
import { LG } from "../../lib/breakpoints";
import { motionPaused, onMotionPaused } from "../../lib/motion";
import { isSoftwareRendering } from "../../lib/rendering";
import { currentTheme } from "../../lib/theme";
import { createClock } from "../../stage/clock";
import type { Courier } from "./courier";
import { frameStop, overWords, type Frame } from "./frame";
import { paint } from "./paint";
import { BESIDE, layOut, makeRoute, type Route, type System } from "./system";
import { eyeOf, fitted, steer, type Camera } from "./view";
import type { Walk } from "./walks";

// The world behind a case study: one canvas and one camera for the whole
// page, from the title to the next project's. The page says what to show
// (Scene); this eases there, draws only while something changes
// (stage/clock.ts), and keeps Runner on his way.

export type Scene = {
  title: string;
  walk: Walk;
  /** Where the walk is: 0 at its first stop, 1 at the second, and so on; -1 off it. */
  at: number;
  /** 0 to 1 out of the floor, or null to build by itself. */
  build: number | null;
  opacity: number;
  /** From further away, for the title. */
  far: boolean;
};

const START_S = -0.6; // the page is still opening
const EACH_S = 0.12; // from one block coming up to the next
const RISE_S = 0.7;
/** How fast he runs, in the world's units a second. */
const PACE = 6.5;

type Place = { system: System; route: Route; walk: Walk; built: number[]; lit: number[]; roadLit: number[]; /** 1 for the road he's on. */ trod: number[]; /** 0 where a block has no room beside the words. */ room: number[]; order: number[] };
const places = new Map<string, Place>();
const placeOf = (title: string, walk: Walk): Place => {
  const known = places.get(title);
  if (known) return known;
  const system = layOut(diagrams[title], walk.kinds);
  const stops = walk.stops.map((s) => s.at);
  // They come up in the order he visits them; the rest follow.
  const turn = [...new Set([...stops, ...system.parts.map((p) => p.id)])];
  const place: Place = {
    system,
    route: makeRoute(system, stops),
    walk,
    built: system.parts.map(() => 0),
    lit: system.parts.map(() => 0),
    roadLit: system.roads.map(() => 0),
    trod: system.roads.map(() => 0),
    room: system.parts.map(() => 1),
    order: system.parts.map((p) => turn.indexOf(p.id)),
  };
  places.set(title, place);
  return place;
};

/** Up, a little past, and down into place. */
const settle = (k: number) => (k >= 1 ? 1 : k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);

const smooth = (k: number) => k * k * (3 - 2 * k);

export const startWorld = (canvas: HTMLCanvasElement, read: () => Scene) => {
  const c = canvas.getContext("2d")!;
  let width = 0;
  let height = 0;
  let time = 0;
  let title = "";
  let place: Place;
  let cam: Camera | null = null;
  /** How fast each part of the camera is changing. */
  let going: Partial<Camera> = {};
  /** Beside the words: how each stop of this walk is framed. */
  let frames: Frame[] = [];
  let age = 0; // seconds since this place began to build
  let far = 0; // how far along the walk he is
  let courier: Courier | null = null;
  let calling = false;
  let over = false;
  let theme = currentTheme();
  const pointer = { x: 0, y: 0, nowX: 0, nowY: 0 };

  const cameraFor = (scene: Scene): Camera => {
    const { system, route } = place;
    const wide = width >= LG;
    if (scene.far) {
      const room = { x: wide ? width * 0.51 : width * 0.94, y: height * (wide ? 0.84 : 0.5) };
      return fitted(system.parts, { ...system.middle, dist: 30, yaw: 0.48, pitch: 0.7, ox: wide ? 0.735 : 0.5, oy: wide ? 0.52 : 0.3 }, width, height, room);
    }
    const i = Math.round(Math.max(0, scene.at));
    const looking = (far: number): Camera => {
      const him = route.at(far);
      return { x: him.x - BESIDE.x + 0.1, z: him.z - BESIDE.z + 0.1, dist: wide ? 13.5 : 19, yaw: i % 2 ? 0.3 : -0.26, pitch: 0.66, ox: wide ? 0.69 : 0.5, oy: wide ? 0.57 : 0.3 };
    };
    if (!wide) return looking(far);
    const { at, with: about = [] } = place.walk.stops[i];
    const { camera } = (frames[i] ??= frameStop(system, looking(route.stops[i]), at, about, width, height));
    // It goes where he goes, so he's never out of the picture.
    const { x, z } = looking(far);
    return { ...camera, x, z };
  };

  const call = () => {
    if (calling || width < LG || isSoftwareRendering()) return;
    calling = true;
    import("./courier")
      .then(({ makeCourier }) => makeCourier(theme, Math.min(2, devicePixelRatio || 1)))
      .then((made) => {
        if (over) return made.dispose();
        courier = made;
        clock.wake("courier");
      })
      .catch((e) => console.error(e)); // the packets still show the way
  };

  const step = (dt: number, simDt: number): boolean => {
    const scene = read();
    const still = motionPaused();
    canvas.style.opacity = String(scene.opacity);
    canvas.style.visibility = scene.opacity > 0.005 ? "" : "hidden";
    if (scene.title !== title) {
      const before = place;
      title = scene.title;
      place = placeOf(title, scene.walk);
      if (before) before.lit.fill(0);
      age = scene.build === null && !place.built.some((b) => b > 0.5) ? START_S : 99;
      far = 0;
      cam = null;
      frames = [];
    }
    if (scene.opacity <= 0.005) return false;
    time += simDt;
    age += dt;
    const { system, route, walk, built, lit, roadLit, trod, room, order } = place;
    let changing = false;

    // The blocks coming up out of the floor.
    const whole = (system.parts.length - 1) * EACH_S + RISE_S;
    const t = still ? whole : scene.build === null ? age : scene.build * whole;
    built.forEach((_, i) => (built[i] = settle((t - order[i] * EACH_S) / RISE_S)));
    if (scene.build === null && t < whole) changing = true;

    // The stop he's on or running to, and what's lit with it.
    const k = (rate: number) => (still ? 1 : 1 - Math.exp(-rate * dt));
    const stop = scene.far ? -1 : Math.round(Math.max(0, scene.at));
    const here = stop < 0 ? null : walk.stops[stop];
    const ends = route.stops;
    const want = ends[Math.max(0, stop)];
    const gap = want - far;
    const by = still ? gap : Math.sign(gap) * Math.min(Math.abs(gap), Math.max(PACE, Math.abs(gap) * 1.6) * dt);
    far += by;
    const arrived = Math.abs(want - far) < 0.9;
    const now = here ? [here.at, ...(here.with ?? [])] : [];
    const toward = (list: number[], i: number, to: number, rate = 6) => {
      list[i] += (to - list[i]) * k(rate);
      if (Math.abs(to - list[i]) > 0.004) changing = true;
      else list[i] = to;
    };
    system.parts.forEach((p, i) => toward(lit, i, arrived && now.includes(p.id) ? (p.id === here!.at ? 1 : 0.55) : 0));
    const been = here ? walk.stops.slice(0, stop + 1).map((s) => s.at) : [];
    system.roads.forEach((road, i) => toward(roadLit, i, now.includes(road.from) && now.includes(road.to) ? 1 : been.includes(road.from) && been.includes(road.to) ? 0.6 : 0));
    if (Math.abs(gap) > 0.001) changing = true;

    // The camera.
    const to = cameraFor(scene);
    pointer.nowX += (pointer.x - pointer.nowX) * k(4);
    pointer.nowY += (pointer.y - pointer.nowY) * k(4);
    if (Math.abs(pointer.x - pointer.nowX) + Math.abs(pointer.y - pointer.nowY) > 0.004) changing = true;
    if (!cam) going = {};
    if (!cam) cam = scene.build === null && !still && age < 1 ? { ...to, yaw: to.yaw + 0.5, dist: to.dist * 1.25 } : to;
    else if (still) cam = to;
    else if (steer(cam, going, to, scene.far ? 6.5 : 9, dt)) changing = true;
    // On the way it runs behind him. A block that has room where he's going,
    // or that he still has to step on, stays clear of the words: the picture
    // gives way, not the block, and not all at once.
    const frame = scene.far ? null : frames[Math.max(0, stop)];
    const under = route.under(far, want, true);
    if (frame && !still) {
      const now = eyeOf(cam, width, height);
      const short = Math.max(0, ...system.parts.map((p, i) => ((frame.room[i] || under.has(i)) && room[i] > 0.3 ? overWords(now, p, width) : 0)));
      const { x, z } = route.at(far);
      cam.ox += Math.min((short / width) * k(30), Math.max(0, 0.88 - now(x, 0, z).x / width), 0.6 * dt);
    }
    const seen: Camera = { ...cam, yaw: cam.yaw + pointer.nowX * 0.09, pitch: cam.pitch + pointer.nowY * 0.05 };
    const eye = eyeOf(seen, width, height);

    // Him.
    const at = route.at(far);
    const first = built[system.parts.findIndex((p) => p.id === walk.stops[0].at)];
    const foot = eye(at.x, at.y - (stop < 1 ? 1.6 * (1 - first) : 0), at.z);
    let figure = null;
    if (courier && first > 0.9) {
      const way = Math.sign(gap) || 1;
      if (courier.update({ dx: at.dx * way, dz: at.dz * way, speed: Math.abs(by) / Math.max(dt, 0.001), far, air: at.air && Math.abs(gap) > 0.05, act: here?.act ?? walk.stops[0].act }, seen, foot, dt)) changing = true;
      figure = { d: foot.d - 0.4, draw: () => courier!.draw(c, foot) };
    }

    // Beside the words, a block without room (frame.ts) goes into the floor.
    // It comes up only once there is room, and is down before it's over them;
    // the mouse has no say in it.
    const plain = eyeOf(cam, width, height);
    const soon = route.under(far, far + Math.sign(gap) * 1.6);
    system.parts.forEach((p, i) => {
      // One he still has to step on waits for its room too, until he's nearly there.
      const held = under.has(i) && (room[i] > 0.3 || soon.has(i));
      const clear = !frame || held || ((frame.room[i] || under.has(i)) && overWords(plain, p, width) < width * 0.02);
      toward(room, i, clear ? 1 : 0, clear ? 6 : 16);
    });
    // The road under his feet is there even before the block it leads to.
    const [a, b] = [...route.under(far, far, true)].map((i) => system.parts[i].id);
    system.roads.forEach((road, i) => toward(trod, i, b && ((road.from === a && road.to === b) || (road.from === b && road.to === a)) ? 1 : 0, 14));
    const standing = built.map((b, i) => b * smooth(room[i]));

    const ratio = canvas.width / width;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    paint(c, { system, eye, theme, width, height, built: standing, lit, roadLit, trod, time, figure });
    return changing;
  };

  const clock = createClock(step, { paused: motionPaused, covered: () => over });
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    const ratio = isSoftwareRendering() ? 1 : Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    cam = null;
    frames = [];
    age = Math.max(age, title ? 99 : 0);
    call();
    clock.wake("resize");
  };
  const size = new ResizeObserver(resize);
  size.observe(canvas);
  const look = new MutationObserver(() => {
    theme = currentTheme();
    courier?.theme(theme);
    clock.wake("theme");
  });
  look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" || motionPaused()) return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
    clock.wake("pointer");
  };
  addEventListener("pointermove", onMove, { passive: true });
  const offMotion = onMotionPaused(() => clock.wake("motion"));
  document.fonts.ready.then(() => !over && clock.wake("fonts"));

  return {
    wake: () => clock.wake("scroll"),
    stop: () => {
      over = true;
      clock.stop();
      size.disconnect();
      look.disconnect();
      offMotion();
      removeEventListener("pointermove", onMove);
      courier?.dispose();
      places.forEach((p) => p.built.fill(0));
    },
  };
};
