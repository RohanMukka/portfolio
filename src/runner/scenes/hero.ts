import { nameFoothold } from "../../stage/name";
import { foothold, pressFoothold, stageState } from "../../stage/store";
import { runnerHeight, wakeRunner, type Drawn, type Scene } from "../director";
import { HERO_REST, ENCORE, LANDING, LEAVING, landing, leaving, type HeroFrame } from "../heroMoves";

// Runner's scene in the hero: lands on the name once the points have formed
// it, and drops away as the page scrolls (heroMoves.ts has the moves). Here
// is when that happens and where on the screen it is; the stage says where
// the letter has got to (stage/store.ts, foothold).

const YAW = -0.32; // three-quarters on, toward the name
// The name has formed this long after the intro opens (scene.ts, INTRO_MS).
const FORMED_MS = 2300;
// and a stage that loads later than that takes this long to fade in.
const FADE_MS = 1000;
// Runner notices the letters going at LEAVE_AT, and has gone by GONE_AT
// however fast the page is scrolled (chapters, 0 → 1 from hero to Work).
const LEAVE_AT = 0.06;
// and comes only while the page is still, or nearly, at its top.
const COME_AT = 0.02;
const GONE_AT = 0.5;

let entered = false;
/** When the stage was first there to be seen, or 0. */
let drawnAt = 0;
let height = 0;
let timer = 0;
let time = 0;
let encore = false;
/** The frame Runner was in when the leaving began, or null while here. */
let leftFrom: HeroFrame | null = null;
let frame: HeroFrame = HERO_REST;
let pointer: { x: number; y: number } | null = null;
let lookAt: { x: number; y: number } | null = null;
// Where the feet were when the letter went: Runner stays there, in the air.
const feet = { x: 0, y: 0 };

const measure = () => {
  const spot = nameFoothold();
  if (!spot) return;
  foothold.restX = foothold.x = spot.x;
  foothold.restY = foothold.y = spot.y;
  height = runnerHeight("hero");
};

// The name is there in points, all of it. Nothing on the page moves as the
// last of them arrive, and the stage may load after Runner, so until then
// this asks again shortly (not for ever: the stage may never come).
const formed = () => {
  const open = stageState.openedAt ? performance.now() - stageState.openedAt : 0;
  if (stageState.chapter >= 0) drawnAt ||= performance.now();
  if (drawnAt && performance.now() - drawnAt > FADE_MS && open > FORMED_MS && "stageName" in document.documentElement.dataset) return true;
  clearTimeout(timer);
  if (open < 20_000) timer = window.setTimeout(wakeRunner, 200);
  return false;
};

const onPointer = (e: PointerEvent) => {
  if (e.pointerType !== "touch") pointer = { x: e.clientX, y: e.clientY };
};

// From the first time Runner could be wanted, the stage keeps track of the
// letter and says when it moves, coming back up to it included.
const follow = () => {
  if (foothold.on) return;
  measure();
  foothold.on = true;
  foothold.onMove = wakeRunner;
  window.addEventListener("resize", measure);
};

const scene: Scene = {
  id: "hero",

  wants() {
    follow();
    const { chapter, dive } = stageState;
    const here = entered && !leftFrom;
    if (chapter > (here ? LEAVE_AT : COME_AT) || dive >= 0) return 0;
    return formed() ? 1 : 0;
  },

  enter() {
    encore = entered;
    entered = true;
    leftFrom = null;
    pointer = null;
    lookAt = null;
    time = 0;
    measure();
    window.addEventListener("pointermove", onPointer, { passive: true });
  },

  update(dt): Drawn {
    time += dt;
    let settled: boolean;
    if (leftFrom) {
      const scrolled = (stageState.chapter - LEAVE_AT) / (GONE_AT - LEAVE_AT);
      time = Math.min(LEAVING, Math.max(time, scrolled * LEAVING));
      frame = leaving(time, leftFrom);
      settled = false;
    } else {
      settled = time >= (encore ? ENCORE : LANDING);
      frame = settled ? HERO_REST : landing(time, encore);
      pressFoothold(frame.dent * height * 0.13, frame.scatter);
      feet.x = foothold.x;
      feet.y = foothold.y;
    }

    // Off the top at `above` 1, off the bottom at `below` 1.
    const y = feet.y - (feet.y + 20) * frame.above + (window.innerHeight + height * 1.2 - feet.y) * frame.below;
    // At rest Runner watches the cursor. Paused, no time passes (dt is 0) and
    // the head stays as it is.
    if (dt || !lookAt) {
      lookAt =
        settled && pointer
          ? pointer
          : { x: feet.x + frame.turn * height * 3, y: y - height * 0.85 + frame.nod * height * 3 };
    }
    return {
      // It turns about the hips; this keeps the feet where they are.
      x: feet.x - Math.sin(frame.lean) * height * 0.44,
      y,
      anchor: "feet",
      height,
      yaw: YAW,
      roll: -frame.lean,
      pose: frame.pose,
      lookAt,
      settled,
    };
  },

  exit() {
    pressFoothold(0, 0);
    window.removeEventListener("pointermove", onPointer);
    leftFrom = frame;
    time = 0;
  },

  gone: () => leftFrom !== null && time >= LEAVING,
};

export default scene;
