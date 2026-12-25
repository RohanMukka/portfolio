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
import { onRunner, onTold, tellRunner } from "./events";
import { makeExtras, type Mark } from "./extras";
import type { Face, Mount, PropUse, RunnerFigure } from "./figure";
import { makePlay, type Seen } from "./play";
import { hands } from "./play/hands";
import { makeHint } from "./play/hint";
import { keyboard } from "./play/keys";
import type { Pose, Vec3 } from "./poses";

export type SceneId = "hero" | "work" | "about" | "skills" | "credentials" | "contact" | "footer";
export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };
/** An end of a line: a point of the window, or a place on him. */
export type End = Point | Mount;
/** `at: "page"` puts a prop at a point of the window (offset: x, y in CSS
    pixels, then z in heights), where it stays while he moves. */
export type Prop = PropUse | (Omit<PropUse, "at" | "offset"> & { at: "page"; offset: Vec3 });

export type Drawn = {
  /** Where the anchor is, in CSS pixels of the window. */
  x: number;
  y: number;
  /** His soles, his right hand on the line, what he sits on, or his hips,
      which is where he turns and always the middle of his canvas. */
  anchor: "feet" | "grip" | "seat" | "hips";
  /** Instead of the anchor: this place on him is at x, y (play/). */
  pin?: { at: Mount; offset?: Vec3 };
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
  /** Any more of them. */
  lines?: { from: End; to: End }[];
  /** 1 as he is, below it squashed, above it stretched. */
  squash?: number;
  /** What his visor shows; "calm" if left out. */
  face?: Face;
  /** What he has with him this frame. */
  props?: Prop[];
  /** A sign over his head, which pops in when it changes. */
  mark?: Mark | null;
  /** How much further up it goes, in heights, over a hat for one. */
  markUp?: number;
  /** Things on the page he's behind: he doesn't show where they are. */
  behind?: Box[];
  /** Everything on the page is in front of him, but not the stage. */
  under?: boolean;
  /** He shows only inside this: a window, a door, a card. */
  within?: Box | null;
  /** The side of his canvas in CSS pixels, if a prop needs more than 360.
      Up to 560, and for as short a time as will do. */
  room?: number;
  /** How much light reaches him from the points he's over (0 to 1). */
  glow?: number;
  /** Placed by his hips, but his feet are put exactly where they go: his legs
      don't swing by themselves, and he gives in his knees and not all over. */
  planted?: boolean;
  /** 0 to 1, how far his limbs hang by their own weight and not the pose. */
  limp?: number;
  /** Nothing changes without new input: stop drawing. */
  settled: boolean;
};

export type Scene = {
  id: SceneId;
  /** 0 to 1, how much it wants him; the highest wins, 0 means not here. */
  wants: () => number;
  /** `placed`: a way across has already stood him at start() or end(). */
  enter: (from: SceneId | null, placed?: boolean) => void;
  /** dt in seconds. */
  update: (dt: number) => Drawn;
  exit: (to: SceneId | null) => void;
  /** After exit: he has moved out of the window. */
  gone: () => boolean;
  /** Where he first stands coming down the page, and coming back up it, for
      the ways between sections (travel.ts). Read live, every frame. */
  start?: () => Drawn;
  end?: () => Drawn;
  /** He goes out of this scene by himself (its exit() is played) before a way
      across begins. */
  leaves?: (to: SceneId) => boolean;
  /** A visitor clicked on him, at this point of the window. */
  poke?: (at: Point) => void;
  /** Nothing has happened for BORED_S. Once each time he comes in. */
  bored?: () => void;
  /** Something happened on the page (events.ts). */
  hear?: (event: string) => void;
};

/** One way from a section to the next, drawn in place of leaving and coming
    in (travel.ts). */
export type Crossing = {
  to: SceneId;
  /** The next frame, or null once he's there. Settled means he's waiting for
      the page to come: nothing to draw until the next scroll. */
  update: (dt: number) => Drawn | null;
  /** He ends standing at the scene's start() or end(); if not, he's out of
      the window and the scene brings him in. */
  placed: boolean;
  /** In the air for as long as the page takes: not a part that could get stuck. */
  waits: boolean;
  /** That spot, for as long as the scene doesn't want him yet. */
  rest: () => Drawn | null;
};
export type Going = {
  from: SceneId | null;
  to: Scene;
  /** What was drawn last, or null when he's out of the window already. */
  last: Drawn | null;
  /** Seconds since the page last moved. */
  idle: () => number;
};
export type Travel = {
  /** Whether there's a way of ours into `to`, from the scene he's in or was in last. */
  goes: (current: Scene | null, from: SceneId | null, to: Scene) => boolean;
  cross: (going: Going) => Crossing;
  /** The section after or before this one. */
  beside: (id: SceneId, down: boolean) => SceneId | null;
  /** The section in the middle of the window. */
  here: () => SceneId;
};

const SIDE = 360;
/** A scene should be still 5 s after he came in or was last disturbed; by now it has to be. */
const SETTLE_S = 7;
/** A way out may take this long; then he's taken away. */
const LEAVE_S = 2.5;
/** And a way across this long, not counting any wait for the page. */
const CROSS_S = 6;
/** Scrolled back this far (CSS pixels), the visitor has turned round. */
const TURN = 60;
/** Quicker than this, in windows a second, the page is jumping: he goes with
    it, and stays away until it's under CALM. */
const RUSH = 3.5;
const CALM = 1.2;
const BORED_S = 20;
/** Clicks on these are for the page, not for him. */
const CONTROLS = "a, button, input, textarea, select, label, summary, [role='button'], [data-cursor], [contenteditable='true']";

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
export const startRunner = (layer: HTMLElement, travel: Travel | null = null) => {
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
  let crossing: Crossing | null = null;
  let last: Drawn | null = null;
  let boredom = 0;
  let wasBored = false;
  /** Where his hips are and how tall he is, while he's on the page. */
  let body: (Point & { height: number }) | null = null;
  const only = onlyScene();
  const extras = makeExtras(layer);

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
          tellRunner("here");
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
    body = null;
    if (figure) {
      figure.canvas.style.display = "none";
      figure.weigh(0, 0, 0);
    }
    extras.hide();
  };

  /** Puts him where the scene says; true while his head has further to turn.
      `snap` looks there at once. */
  const show = (d: Drawn, dt: number, snap: boolean) => {
    const f = figure!;
    const side = Math.min(560, Math.max(SIDE, d.room ?? 0));
    f.canvas.style.width = f.canvas.style.height = `${side}px`;
    f.size(side, d.height);
    f.set(d.pose);
    f.squash(d.squash ?? 1);
    f.glow((d.x / innerWidth - 0.5) / 0.9 + 0.5, d.glow ?? 0);
    f.face(d.face ?? "calm");
    f.turn(d.yaw, d.pitch, d.roll);
    const place = () => {
      const g = d.pin ? f.spot(d.pin.at, d.pin.offset) : d.anchor === "grip" ? f.grip() : { x: 0, y: d.anchor === "seat" ? f.seat() : d.anchor === "feet" ? f.sole() : 0 };
      return { x: d.x - g.x, y: d.y - g.y };
    };
    let at = place();
    const nod = d.lookAt ? f.towards({ x: d.lookAt.x - at.x, y: d.lookAt.y - at.y }) : { up: 0, side: 0 };
    const k = snap ? 1 : 1 - Math.exp(-9 * dt);
    nodUp += (nod.up - nodUp) * k;
    nodSide += (nod.side - nodSide) * k;
    f.nod(nodUp, nodSide, nod.up, nod.side);
    at = place();
    const swinging = f.weigh(still() ? 0 : dt, at.x / d.height, at.y / d.height, { planted: d.planted, legs: d.anchor === "feet" || d.planted ? "stand" : d.anchor === "seat" ? "sit" : undefined, hanging: d.anchor === "grip", limp: d.limp, held: d.pin?.at });
    at = place();
    f.props((d.props ?? []).map((p): PropUse => (p.at === "page" ? { ...p, at: "world", offset: [(p.offset[0] - at.x) / d.height, (at.y - p.offset[1]) / d.height, p.offset[2]] } : p)));
    f.draw();
    const ratio = Math.min(2, devicePixelRatio || 1);
    const whole = (n: number) => Math.round(n * ratio) / ratio;
    const left = whole(at.x - side / 2);
    const top = whole(at.y - side / 2);
    f.canvas.style.transform = `translate3d(${left}px,${top}px,0)`;
    f.canvas.style.display = "";
    layer.style.zIndex = d.under ? "-1" : "";
    onPage = true;
    body = { x: at.x, y: at.y, height: d.height };
    last = d;
    const end = (e: End): Point => {
      if (typeof e !== "string") return e;
      const p = f.spot(e);
      return { x: at.x + p.x, y: at.y + p.y };
    };
    const lines = (d.lines ?? []).map((l) => [end(l.from), end(l.to)] as [Point, Point]);
    if (d.line) {
      const g = f.grip();
      lines.push([{ x: at.x + g.x, y: at.y + g.y }, d.line]);
    }
    extras.lines(lines);
    extras.clip(f.canvas, { x: left, y: top, width: side, height: side }, d.behind, d.within);
    if (d.mark) {
      const over = f.spot("head", [0, 0.24 + (d.markUp ?? 0), 0]);
      extras.mark(d.mark, at.x + over.x, at.y + over.y, d.height, !still());
    } else extras.mark(null);
    return swinging || Math.abs(nod.up - nodUp) + Math.abs(nod.side - nodSide) > 0.005;
  };

  const outside = (d: Drawn) => d.x < -d.height || d.x > innerWidth + d.height || d.y < -d.height * (d.anchor === "grip" ? 1.4 : 0.4) || d.y > innerHeight + d.height * 1.6;

  const release = () => {
    from = current?.id ?? from;
    current = null;
    crossing = null;
    leaving = false;
    hide();
  };

  // ---- on the way between two scenes (travel.ts) ----

  let crossed = 0; // seconds of it, not counting waits
  let down = true;
  let furthest = window.scrollY;
  let scrolledAt = 0;
  // The sections on either side, for where nobody wants him.
  let above: SceneId | null = null;
  let below: SceneId | null = null;
  let inside: SceneId | null = null;
  let insideAt = 0;

  /** The scene he should be in or on the way to; between two that don't want
      him, the one ahead. */
  const heading = (next: Scene | null): Scene | null => {
    const y = window.scrollY;
    if (down ? y > furthest : y < furthest) furthest = y;
    else if (Math.abs(y - furthest) > TURN) {
      down = !down;
      furthest = y;
    }
    if (!travel || only || still() || borrower || !allowed()) return null;
    if (next) {
      inside = next.id;
      insideAt = y;
      return next;
    }
    if (inside) {
      // Just out of a section, by the top or the bottom.
      const under = y >= insideAt;
      above = under ? inside : travel.beside(inside, false);
      below = under ? travel.beside(inside, true) : inside;
      inside = null;
      down = under;
      furthest = y;
    }
    // Come from somewhere else on the page altogether: to where that is.
    if (!above && !below) return scenes.get(travel.here()) ?? null;
    const id = down ? below : above;
    return (id && scenes.get(id)) || null;
  };
  const cross = (to: Scene, start: Drawn | null) => {
    crossed = 0;
    crossing = travel!.cross({ from, to, last: start, idle: () => (performance.now() - scrolledAt) / 1000 });
  };

  let speed = 0; // of the page, in windows a second
  let scrollY = window.scrollY;
  let rushing = false;
  let thrown = 0; // the way a jump of the page sent him, in pixels a second
  /** The page is jumping: left where he was on it, he's swept away with it. */
  const swept = (by: number, dt: number): boolean => {
    above = below = inside = null;
    if (current || crossing) {
      current?.exit(null);
      from = current?.id ?? from;
      current = null;
      crossing = null;
      leaving = false;
    }
    if (by) thrown = -Math.sign(by) * Math.max(1400, Math.abs(by) / Math.max(dt, 1 / 120));
    if (onPage && last) {
      const { x, anchor, height, yaw, roll, pitch, pose } = last;
      const d: Drawn = { x, y: last.y + (by ? -by : thrown * dt), anchor, height, yaw, roll, pitch, pose, face: "shocked", mark: "!", settled: false };
      if (outside(d)) hide();
      else show(d, dt, false);
    }
    return true;
  };

  // ---- in a visitor's hands (play/) ----

  const play = makePlay(() => wake());
  const hint = makeHint(layer);
  let pointer: Point | null = null;
  const seen = (): Seen => ({ ...body!, roll: last!.roll ?? 0, pose: last!.pose, yaw: last!.yaw, spot: figure!.spot });
  /** Where he is in the visitor's hands; null once they're done with him. */
  const played = (dt: number, by: number): Drawn | null => {
    if (borrower) play.leave();
    const d = still() || !allowed() || !body ? null : play.update(dt, by, seen(), pointer);
    hint.show(d ? play.hint : null, body?.x ?? 0, body?.y ?? 0, d?.height ?? 0);
    if (d) return d;
    play.stop();
    above = below = inside = null;
    from = travel?.here() ?? from;
    hide();
    return null;
  };

  /** One frame; true while there's more to come. */
  const step = (dt: number): boolean => {
    const asStill = still();
    if (play.on) {
      const by = window.scrollY - scrollY;
      scrollY = window.scrollY;
      const d = played(dt, by);
      if (d) return show(d, dt, false) || !d.settled;
    }
    let arrived = false;
    let placed = false;
    const next = choose();
    const to = heading(next);
    const by = window.scrollY - scrollY;
    scrollY = window.scrollY;
    speed += (Math.abs(by) / innerHeight / Math.max(dt, 1 / 120) - speed) * (1 - Math.exp(-25 * dt));
    rushing = !!travel && !only && !asStill && !borrower && speed > (rushing ? CALM : RUSH);
    if (rushing) return swept(by, dt);
    // The page has stopped before he was out of the window: he flies on.
    if (thrown && !current && !crossing && onPage && last && !asStill) return swept(0, dt);
    thrown = 0;
    if (!current && !crossing && onPage) hide();
    if (crossing && !to) release();
    if (crossing && to && crossing.to !== to.id) {
      // Turned round, or gone further, on the way.
      from = crossing.to;
      cross(to, onPage ? last : null);
    }
    if (current && !leaving && to && to !== current && !current.leaves?.(to.id) && travel!.goes(current, from, to)) {
      current.exit(to.id);
      from = current.id;
      current = null;
      cross(to, last);
    }
    if (current && !leaving && next !== current) {
      leaving = true;
      clock = 0;
      current.exit(next?.id ?? (borrower ? "footer" : null));
    }
    if (current && leaving && (asStill || current.gone() || clock > LEAVE_S || !allowed())) release();
    if (!current && !crossing && to && travel!.goes(null, from, to)) cross(to, null);
    if (crossing) {
      const d = crossing.update(dt);
      if (d && !d.settled && !crossing.waits) crossed += dt;
      if (d && crossed < CROSS_S) {
        const turning = show(d, dt, !onPage);
        return !d.settled || turning;
      }
      // There. If the page isn't, he waits for it.
      const rest = !next && crossing.placed ? crossing.rest() : null;
      if (rest) show(rest, dt, false);
      if (!next) return false;
      placed = crossing.placed;
      crossing = null;
    }
    if (!current) {
      if (borrower) {
        borrower();
        return false;
      }
      if (!next) return false;
      current = next;
      clock = 0;
      wasBored = false;
      arrived = !placed;
      next.enter(from, placed);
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
  const wait = () => {
    clearTimeout(boredom);
    if (wasBored || !current?.bored || still()) return;
    boredom = window.setTimeout(() => {
      if (!current?.bored || leaving || still() || document.hidden || stageState.covered) return;
      wasBored = true;
      current.bored();
      kick();
    }, BORED_S * 1000);
  };
  const kick = () => {
    if (over) return;
    load();
    wait();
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
    if (e.pointerType !== "touch") pointer = { x: e.clientX, y: e.clientY };
    if (e.pointerType !== "touch" && ((current && !leaving) || play.on)) kick();
  };
  /** Is this point of the window on him? */
  const on = (x: number, y: number) => !!body && Math.abs(x - body.x) < body.height * 0.3 && Math.abs(y - body.y) < body.height * 0.55;
  const onClick = (e: MouseEvent) => {
    if (still() || !on(e.clientX, e.clientY)) return;
    if (e.target instanceof Element && e.target.closest(CONTROLS)) return;
    if (play.on) return play.poke(), kick();
    if (!current?.poke || leaving) return;
    current.poke({ x: e.clientX, y: e.clientY });
    kick();
  };
  const offClick = onRunner((x, y) => !still() && on(x, y));
  /** Out of whatever he was doing, for a visitor to play with. */
  const taken = (): Seen | null => {
    if (!body || !last) return null;
    const s = seen();
    if (!play.on) {
      current?.exit(null);
      from = current?.id ?? from;
      current = crossing = null;
      leaving = false;
      thrown = 0;
      scrollY = window.scrollY;
    }
    return s;
  };
  const steer = () => {
    if (still() || stageState.covered || borrower) return;
    const was = play.on;
    const s = taken();
    if (!s) return;
    hint.learnt(1);
    play.steer(was ? null : s);
    kick();
  };
  const offKeys = keyboard({
    ready: () => play.on && play.ready && !still() && !stageState.covered,
    steering: () => play.steering,
    start: steer,
    press: (keys, jumped) => {
      if (jumped) hint.learnt(2);
      play.press(keys, jumped);
      kick();
    },
    end: () => play.leave(),
  });
  const offHands = hands({
    at: (x, y) => !!figure && !!last && !still() && !stageState.covered && on(x, y),
    grab: (p) => {
      const s = taken();
      if (!s) return false;
      play.grab(p, s);
      kick();
      return true;
    },
    move: (p) => (play.move(p), kick()),
    drop: () => (play.drop(), kick()),
  });
  const offTold = onTold((event) => {
    if (event === "play") return steer();
    if (!current?.hear || leaving) return;
    current.hear(event);
    kick();
  });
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
  const onScroll = () => {
    scrolledAt = performance.now();
    kick();
  };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", kick);
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("click", onClick);
  document.addEventListener("visibilitychange", kick);
  const offs = [offClick, offHands, offKeys, () => play.stop(), hint.dispose, offTold, onMotionPaused(onMotion), onCovered(kick)];
  kick();

  return () => {
    over = true;
    wake = () => {};
    cancelAnimationFrame(frame);
    theme.disconnect();
    removeEventListener("scroll", onScroll);
    removeEventListener("resize", kick);
    removeEventListener("pointermove", onMove);
    removeEventListener("click", onClick);
    clearTimeout(boredom);
    document.removeEventListener("visibilitychange", kick);
    offs.forEach((off) => off());
    hide();
    figure?.canvas.remove();
    figure?.dispose();
    extras.dispose();
  };
};
