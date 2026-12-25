import { nameFootholds } from "../../stage/name";
import { footholds, pressFoothold, stageState } from "../../stage/store";
import { runnerHeight, wakeRunner, type Drawn, type Scene, type SceneId } from "../director";
import { DANCING, ENCORE, HERO_REST, LANDING, LEAVING, POKED, SHAKEN, TOUCH, clinging, dancing, encore, landing, leaving, legs, poked, shaken, type HeroFrame } from "../heroMoves";
import { mix } from "../poses";

// Runner's scene in the hero: crosses the name once the points have formed
// it, and drops away as the page scrolls (heroMoves.ts has the moves). Here
// is when that happens and where on the screen it is; the stage says where
// the letters have got to (stage/store.ts, footholds).

// The name has formed this long after the intro opens (scene.ts, INTRO_MS).
const FORMED_MS = 2300;
// (its last piece of work, which stops the page for a moment, is done by
// this long after),
const WHOLE_MS = 5000;
// and a stage that loads later than that takes this long to fade in.
const FADE_MS = 1000;
// Runner notices the letters going at LEAVE_AT, and has gone by GONE_AT
// however fast the page is scrolled (chapters, 0 → 1 from hero to Work).
const LEAVE_AT = 0.06;
// and comes only while the page is still, or nearly, at its top.
const COME_AT = 0.02;
const GONE_AT = 0.5;
/** From the hands to the hips with both arms stretched, in Runner's heights. */
const REACH = 0.55;
/** Dragged, Runner never hangs lower than this (radians from straight down), so the name stays clear. */
const LOWEST = 1.3;

type Point = { x: number; y: number };
type Body = Point & { roll: number };

let entered = false;
let height = 0;
/** The bottom of the row of text along the top of the hero, which the run passes under. */
let ceiling = 0;
let timer = 0;
let time = 0;
type Mode = "landing" | "encore" | "rest" | "dragged" | "shaken" | "poked" | "dancing" | "leaving";
/** How long each of them takes; the others last until something ends them. */
const TAKES: Partial<Record<Mode, number>> = { landing: LANDING, encore: ENCORE, shaken: SHAKEN, poked: POKED, dancing: DANCING };
let mode: Mode = "leaving";
let pokes = 0;
let frame: HeroFrame = HERO_REST;
let leftFrom: HeroFrame = HERO_REST;
let pointer: Point | null = null;
let lookAt: Point | null = null;
// How long the button has been held (seconds), or -1. A shorter press is a click.
let held = -1;
const HOLD_S = 0.18;
// How far Runner has been dragged off the letter (0 → 1), and which way the
// body streams out from the hands (radians from straight down, clockwise).
let drag = 0;
let stream = 0;
let dragged = 0;
// Where the letters were when they went: Runner stays there, in the air.
const spots: Point[] = footholds.spots.map(() => ({ x: 0, y: 0 }));

const measure = () => {
  nameFootholds()?.forEach(({ x, y }, i) => {
    const spot = footholds.spots[i];
    spot.restX = spot.x = x;
    spot.restY = spot.y = y;
  });
  height = runnerHeight("hero");
  ceiling = document.querySelector<HTMLElement>("[data-hero-copy]")?.getBoundingClientRect().bottom ?? 0;
  ceiling += window.scrollY;
};

// The name is there in points, all of it. Nothing on the page moves as the
// last of them arrive, and the stage may load after Runner, so until then
// this asks again shortly (not for ever: the stage may never come).
const formed = () => {
  const open = stageState.openedAt ? performance.now() - stageState.openedAt : 0;
  const { drawnAt } = stageState;
  if (drawnAt && performance.now() - drawnAt > FADE_MS && open > FORMED_MS && (stageState.whole || open > WHOLE_MS) && "stageName" in document.documentElement.dataset) return true;
  clearTimeout(timer);
  if (open < 20_000) timer = window.setTimeout(wakeRunner, 60);
  return false;
};

const onPointer = (e: PointerEvent) => {
  if (e.pointerType !== "touch") pointer = { x: e.clientX, y: e.clientY };
};
// Holding the button on the hero pulls the points harder (stage/Stage.tsx),
// and Runner with them.
const onDown = (e: PointerEvent) => {
  const on = e.target as Element | null;
  if (mode === "leaving" || e.pointerType !== "mouse" || e.button !== 0 || !on?.closest("#hero") || on.closest("a, button")) return;
  onPointer(e);
  held = 0;
  wakeRunner();
};
const onUp = () => {
  if (held < 0) return;
  held = -1;
  wakeRunner();
};

// From the first time Runner could be wanted, the stage keeps track of the
// letters and says when they move, coming back up to them included.
const follow = () => {
  if (footholds.on) return;
  measure();
  footholds.on = true;
  footholds.onMove = wakeRunner;
  window.addEventListener("resize", measure);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("blur", onUp);
};

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** The point `at` letters along the name. */
const along = (at: number): Point => {
  const i = Math.min(spots.length - 2, Math.floor(at));
  const k = at - i;
  return { x: spots[i].x + (spots[i + 1].x - spots[i].x) * k, y: spots[i].y + (spots[i + 1].y - spots[i].y) * k };
};

/** The letters' tops in Runner's heights, y up, for the run. */
const footings = () => footholds.spots.map(({ x, y, press }) => ({ x: x / height, y: -y / height, press: press / height }));

/** The hips, and the turn of the body, for a frame of the moves. */
const standing = (f: HeroFrame): Body => {
  const spot = along(f.at);
  // Off the left at `aside` 1, off the top at `above` 1, off the bottom at `below` 1.
  const x = spot.x - (spot.x + height * 0.6) * f.aside;
  const room = f.at < spots.length - 2 ? Math.max(0, spot.y - ceiling - height * 1.08) : Infinity;
  const feet = spot.y - Math.min(f.planted ? Infinity : room, f.up * height) - (spot.y + 20) * f.above + (window.innerHeight + height * 1.2 - spot.y) * f.below;
  // On the ground a lean tips the body about the feet; in the air it turns about the hips.
  const grounded = Math.max(0, 1 - (f.up + f.above + f.below) * 8);
  const leg = legs(f.pose) * height * f.squash;
  return { x: x - Math.sin(f.lean) * leg * grounded, y: feet - leg * (1 + (Math.cos(f.lean) - 1) * grounded), roll: -f.lean };
};

/** The same, hanging from the k by the hands and streaming toward the pointer. */
const hanging = (): Body => {
  const spot = spots[spots.length - 1];
  return { x: spot.x - Math.sin(stream) * REACH * height, y: spot.y + Math.cos(stream) * REACH * height, roll: stream };
};

const streamTo = () => {
  const spot = spots[spots.length - 1];
  const to = Math.atan2(spot.x - (pointer?.x ?? 0), (pointer?.y ?? 0) - spot.y);
  return Math.sign(to || 1) * Math.max(LOWEST, Math.abs(to));
};

/** The letters light him from below, less the further he is above them. */
const glow = (f: HeroFrame) => Math.exp(-3 * Math.max(0, f.up)) * (1 - f.above) ** 6 * (1 - f.below);

const track = () => footholds.spots.forEach(({ x, y }, i) => Object.assign(spots[i], { x, y }));

/** Standing on the k as at rest, wherever the page has it now. */
const home = (): Drawn => {
  follow();
  track();
  const { yaw, pose, face } = HERO_REST;
  return { ...standing(HERO_REST), anchor: "hips", height, yaw, pose, face, glow: glow(HERO_REST), settled: true };
};

const go = (next: Mode) => {
  mode = next;
  time = 0;
};

// `leaves`: Runner drops away here (exit) before any way across to the next section begins.
const scene: Scene & { leaves?: (to: SceneId) => boolean } = {
  id: "hero",

  wants() {
    follow();
    const { chapter, dive } = stageState;
    // Taken across to another section, Runner leaves here without an exit.
    if (chapter > GONE_AT) {
      mode = "leaving";
      footholds.held = 0;
    }
    const here = entered && mode !== "leaving";
    if (chapter > (here ? LEAVE_AT : COME_AT) || dive >= 0) return 0;
    return formed() ? 1 : 0;
  },

  enter(_from, placed) {
    go(placed ? "rest" : entered ? "encore" : "landing");
    entered = true;
    pointer = null;
    lookAt = null;
    held = -1;
    drag = 0;
    measure();
  },

  update(dt): Drawn {
    time += dt;
    if (held >= 0) held += dt;
    if (held > HOLD_S && (mode === "rest" || mode === "shaken" || mode === "poked" || mode === "dancing")) {
      go("dragged");
      stream = streamTo();
    }
    if (mode === "dragged" && held < 0) go("shaken");
    if (time >= (TAKES[mode] ?? Infinity)) go("rest");

    if (mode === "leaving") {
      const scrolled = (stageState.chapter - LEAVE_AT) / (GONE_AT - LEAVE_AT);
      time = Math.min(LEAVING, Math.max(time, scrolled * LEAVING));
      frame = leaving(time, leftFrom);
    } else {
      track();
      frame =
        mode === "landing" ? landing(time, footings())
        : mode === "encore" ? encore(time)
        : mode === "shaken" ? shaken(time)
        : mode === "poked" ? poked(time, pokes)
        : mode === "dancing" ? dancing(time)
        : HERO_REST;
      frame.dents.forEach((dent, i) => pressFoothold(i, dent * height * 0.13, frame.scatters[i]));
      footholds.held = mode === "landing" && time < TOUCH ? 0 : 1;
    }

    // Dragged off the letter and let back down; the body swings round after
    // the pointer, the short way over the top.
    let streaming = 0;
    if (mode === "dragged") {
      dragged += dt;
      streaming = (streamTo() - stream) * ease(6, dt);
      stream += streaming;
    } else if (drag < 0.001) dragged = 0;
    const dragTo = mode === "dragged" ? 1 : 0;
    drag += (dragTo - drag) * ease(mode === "dragged" ? 9 : 13, dt);
    if (Math.abs(dragTo - drag) < 0.001) drag = dragTo;

    const body = standing(frame);
    let pose = frame.pose as Drawn["pose"];
    if (drag > 0) {
      const hang = hanging();
      body.x += (hang.x - body.x) * drag;
      body.y += (hang.y - body.y) * drag;
      body.roll += (hang.roll - body.roll) * drag;
      pose = mix(pose, clinging(dragged), drag);
    }

    const settled = (mode === "rest" && drag === 0 && held < 0) || (mode === "dragged" && drag === 1 && dragged > 4 && Math.abs(streaming) < 0.001);
    // At rest Runner watches the cursor. Paused, no time passes (dt is 0) and
    // the head stays as it is.
    if (dt || !lookAt) {
      lookAt =
        (mode === "rest" || mode === "dragged") && pointer
          ? pointer
          : { x: body.x + frame.turn * height * 3, y: body.y - height * 0.41 + frame.nod * height * 3 };
    }
    return {
      x: body.x,
      y: body.y,
      anchor: "hips",
      height,
      yaw: frame.yaw,
      roll: body.roll,
      pose,
      // Over in the air the head goes with the rest.
      lookAt: Math.abs(frame.lean) > 0.5 ? null : lookAt,
      squash: frame.squash,
      planted: frame.planted,
      glow: glow(frame) * (1 - drag),
      face: mode === "dragged" ? (dragged < 0.6 ? "shocked" : "effort") : frame.face,
      mark: mode === "dragged" ? "sweat" : frame.mark,
      settled,
    };
  },

  exit() {
    footholds.spots.forEach((_, i) => pressFoothold(i, 0, 0));
    footholds.held = 0;
    held = -1;
    leftFrom = frame;
    go("leaving");
  },

  leaves: () => true,
  start: home,
  end: home,

  poke() {
    if (mode !== "rest" && mode !== "dancing") return;
    pokes += 1;
    go("poked");
  },
  bored() {
    if (mode === "rest") go("dancing");
  },

  gone: () => mode === "leaving" && time >= LEAVING,
};

export default scene;
