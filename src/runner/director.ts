// Runner on the page: one of him, in one place at a time. Sections register
// a scene; the director picks the one the visitor is looking at, lets the
// last one leave before the next comes in, and draws him on one small canvas
// that moves over the page. It draws only while something changes. See
// README.md for how to add a scene.

import { LG } from "../lib/breakpoints";
import { motionPaused, onMotionPaused } from "../lib/motion";
import { isSoftwareRendering } from "../lib/rendering";
import { currentTheme } from "../lib/theme";
import { onCovered, stageState } from "../stage/store";
import type { RunnerFigure } from "./figure";
import type { Pose } from "./poses";

export type SceneId = "hero" | "about" | "skills" | "footer";
type Point = { x: number; y: number };

export type Drawn = {
  /** Where the anchor is, in CSS pixels of the window. */
  x: number;
  y: number;
  /** His soles, his right hand on the line, or what he sits on. */
  anchor: "feet" | "grip" | "seat";
  /** His standing height in CSS pixels, the same for the whole scene. */
  height: number;
  /** Radians about his hips: yaw towards +x, roll clockwise on the screen,
      pitch the way of a forward flip. */
  yaw: number;
  roll?: number;
  pitch?: number;
  pose: Pose;
  /** A point of the window he looks at; his head eases to it. */
  lookAt?: Point | null;
  /** The other end of the line in his right hand. */
  line?: Point | null;
  /** Nothing changes without new input: stop drawing. */
  settled: boolean;
};

export type Scene = {
  id: SceneId;
  /** 0 to 1, how much it wants him; the highest wins, 0 means not here. */
  wants: () => number;
  enter: (from: SceneId | null) => void;
  /** dt in seconds. */
  update: (dt: number) => Drawn;
  exit: (to: SceneId | null) => void;
  /** After exit: he has moved out of the window. */
  gone: () => boolean;
};

const SIDE = 360;
/** A scene should be still this long after he came in or was last disturbed. */
const SETTLE_S = 5;
/** A way out may take this long; then he's taken away. */
const LEAVE_S = 2.5;

/** His height for a scene, a little larger in a taller window. */
export const runnerHeight = (id: SceneId) => {
  const base = id === "hero" || id === "footer" ? 130 : 100;
  return Math.round(base * Math.min(1.15, Math.max(0.88, window.innerHeight / 830)));
};

const scenes = new Map<SceneId, Scene>();
let wake = () => {};

/** Something a scene shows has changed (its own hover or click, say).
    Scrolling, the pointer, resizing and the theme wake him by themselves. */
export const wakeRunner = () => wake();

export const registerScene = (scene: Scene) => {
  scenes.set(scene.id, scene);
  wake();
  return () => {
    if (scenes.get(scene.id) === scene) scenes.delete(scene.id);
    wake();
  };
};

// The footer draws him itself, in among its letters. It asks for him, is told
// when he has left the page above, and gives him back.
let borrower: (() => void) | null = null;
let onPage = false;
export const borrowRunner = (ready: () => void) => {
  borrower = ready;
  if (onPage) wake();
  else ready();
  return () => {
    if (borrower !== ready) return;
    borrower = null;
    wake();
  };
};

const still = motionPaused;
const allowed = () => window.innerWidth >= LG && !isSoftwareRendering();

/** Development only: ?runner=hero shows one scene and skips the wait. */
export const onlyScene = (): SceneId | null => (import.meta.env.DEV ? (new URLSearchParams(location.search).get("runner") as SceneId | null) : null);

/** Starts him in a fixed layer of the page; returns how to stop. */
export const startRunner = (layer: HTMLElement) => {
  let figure: RunnerFigure | null = null;
  let loading = false;
  let over = false;
  let current: Scene | null = null;
  let from: SceneId | null = null;
  let leaving = false;
  let clock = 0; // seconds since he came in, began to leave or was disturbed
  let frame = 0;
  let before = 0;
  let nodUp = 0;
  let nodSide = 0;
  const only = onlyScene();

  const line = document.createElement("div");
  line.style.cssText = "position:absolute;left:0;top:0;height:2px;width:100px;border-radius:2px;transform-origin:0 50%;display:none;will-change:transform";
  layer.append(line);

  const load = () => {
    if (figure || loading || !allowed() || !scenes.size) return;
    loading = true;
    import("./figure")
      .then(({ makeRunner }) => makeRunner(Math.min(2, devicePixelRatio || 1), currentTheme()))
      .then(
        (made) => {
          if (over) return made.dispose();
          figure = made;
          made.canvas.style.cssText = `position:absolute;left:0;top:0;width:${SIDE}px;height:${SIDE}px;display:none;will-change:transform`;
          layer.prepend(made.canvas);
          kick();
        },
        (e) => console.error(e), // no Runner this visit; the page is whole without him
      );
  };

  const choose = (): Scene | null => {
    if (borrower || !allowed()) return null;
    let best: Scene | null = null;
    let most = 0;
    for (const scene of scenes.values()) {
      if (only && scene.id !== only) continue;
      const w = scene.wants();
      if (w > most) [best, most] = [scene, w];
    }
    return best;
  };

  const hide = () => {
    onPage = false;
    if (figure) figure.canvas.style.display = "none";
    line.style.display = "none";
  };

  /** Puts him where the scene says; true while his head has further to turn.
      `snap` looks there at once. */
  const show = (d: Drawn, dt: number, snap: boolean) => {
    const f = figure!;
    f.size(SIDE, d.height);
    f.set(d.pose);
    f.turn(d.yaw, d.pitch, d.roll);
    const place = () => {
      const g = d.anchor === "grip" ? f.grip() : { x: 0, y: d.anchor === "seat" ? f.seat() : f.sole() };
      return { x: d.x - g.x, y: d.y - g.y };
    };
    let at = place();
    const nod = d.lookAt ? f.towards({ x: d.lookAt.x - at.x, y: d.lookAt.y - at.y }) : { up: 0, side: 0 };
    const k = snap ? 1 : 1 - Math.exp(-9 * dt);
    nodUp += (nod.up - nodUp) * k;
    nodSide += (nod.side - nodSide) * k;
    f.nod(nodUp, nodSide);
    at = place();
    f.draw();
    const ratio = Math.min(2, devicePixelRatio || 1);
    const whole = (n: number) => Math.round(n * ratio) / ratio;
    f.canvas.style.transform = `translate3d(${whole(at.x - SIDE / 2)}px,${whole(at.y - SIDE / 2)}px,0)`;
    f.canvas.style.display = "";
    onPage = true;
    if (d.line) {
      const g = f.grip();
      const x = at.x + g.x;
      const y = at.y + g.y;
      const dx = d.line.x - x;
      const dy = d.line.y - y;
      line.style.background = currentTheme() === "dark" ? "#9cc2ff" : "#1d3fbf";
      line.style.transform = `translate3d(${x}px,${y - 1}px,0) rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy) / 100})`;
      line.style.display = "";
    } else line.style.display = "none";
    return Math.abs(nod.up - nodUp) + Math.abs(nod.side - nodSide) > 0.005;
  };

  const outside = (d: Drawn) => d.x < -d.height || d.x > innerWidth + d.height || d.y < -d.height * (d.anchor === "grip" ? 1.4 : 0.4) || d.y > innerHeight + d.height * 1.6;

  const release = () => {
    from = current?.id ?? from;
    current = null;
    leaving = false;
    hide();
  };

  /** One frame; true while there's more to come. */
  const step = (dt: number): boolean => {
    const asStill = still();
    let arrived = false;
    const next = choose();
    if (current && !leaving && next !== current) {
      leaving = true;
      clock = 0;
      current.exit(next?.id ?? (borrower ? "footer" : null));
    }
    if (current && leaving && (asStill || current.gone() || clock > LEAVE_S || !allowed())) release();
    if (!current) {
      if (borrower) {
        borrower();
        return false;
      }
      if (!next) return false;
      current = next;
      clock = 0;
      arrived = true;
      next.enter(from);
      if (asStill) for (let i = 0; i < SETTLE_S * 60 && !next.update(1 / 60).settled; i++); // straight to where it ends
    }
    clock += dt;
    const d = current.update(asStill ? 0 : dt);
    if (leaving && outside(d)) {
      release();
      return true;
    }
    const turning = show(d, dt, asStill || arrived);
    if (asStill) return false;
    if (!leaving && clock > SETTLE_S && !d.settled) {
      if (import.meta.env.DEV) console.warn(`Runner's ${current.id} scene is still moving after ${SETTLE_S} s`);
      return false;
    }
    return leaving || !d.settled || turning;
  };

  const tick = (now: number) => {
    frame = 0;
    if (!figure || stageState.covered || document.hidden) return;
    const dt = Math.min(0.05, Math.max(0, now - before) / 1000);
    before = now;
    if (step(dt)) frame = requestAnimationFrame(tick);
  };
  const kick = () => {
    if (over) return;
    load();
    if (!leaving) clock = 0;
    if (!figure) {
      // Nobody to wait for: he isn't here yet.
      if (borrower && !onPage) borrower();
      return;
    }
    if (frame) return;
    before = performance.now();
    frame = requestAnimationFrame(tick);
  };
  wake = kick;

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "touch" && current && !leaving) kick();
  };
  const onMotion = () => {
    // Paused in the middle of something: straight to where it ends.
    if (still() && current && !leaving) for (let i = 0; i < SETTLE_S * 60 && !current.update(1 / 60).settled; i++);
    kick();
  };
  const theme = new MutationObserver(() => {
    figure?.theme(currentTheme());
    kick();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick);
  addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("visibilitychange", kick);
  const offs = [onMotionPaused(onMotion), onCovered(kick)];
  kick();

  return () => {
    over = true;
    wake = () => {};
    cancelAnimationFrame(frame);
    theme.disconnect();
    removeEventListener("scroll", kick);
    removeEventListener("resize", kick);
    removeEventListener("pointermove", onMove);
    document.removeEventListener("visibilitychange", kick);
    offs.forEach((off) => off());
    hide();
    figure?.canvas.remove();
    figure?.dispose();
    line.remove();
  };
};
