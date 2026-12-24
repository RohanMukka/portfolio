// What the page tells the 3D stage, and what the stage tells the page. Kept
// free of three.js so sections can import it without pulling the 3D code
// into the first bundle.

// The stage reads and writes these every frame it draws. The page changes
// them through the functions below, which also wake the stage (it only
// draws while something it shows is changing; see clock.ts).
export const stageState = {
  /** The Work node in focus (hovered, or the project being read), by featured project (0-based), or -1. */
  focus: -1,
  /** How many projects the pinned part of Work flies between, or 0 when
      they're in normal flow (Leads.tsx). */
  tourStops: 0,
  /** Where the pinned part of Work stands between its projects, as the page
      draws it: 0 at the first, 1 at the second, and so on. */
  tourAt: 0,
  /** performance.now() when the intro began to open, or 0 while it's loading. */
  openedAt: 0,
  /** Where in the Skills scene (its data-progress, 0 → 1) each layer of the
      stack locks into place, top to bottom; set by the Skills section. */
  layerAt: [0.2, 0.4, 0.6, 0.8],
  /** How built each layer is (0 → 1), written by the stage for the tags. */
  layers: [0, 0, 0, 0],
  /** How far the Work network has been spun by dragging it (radians), how
      fast it's still turning (radians a second), and whether it's held. */
  spin: 0,
  spinSpeed: 0,
  spinning: false,
  /** Where the stage is in the page's chapters (0 → 5), written every frame;
      -1 while there's no 3D stage (lite mode, or not loaded yet). */
  chapter: -1,
  /** The Work node the camera is diving into as its case study opens, or -1. */
  dive: -1,
  /** True while a case study fully covers the page: the stage stops drawing. */
  covered: false,
  /** True while the stage is drawing frames; false once it has settled and
      gone to sleep (the cursor stops re-checking what's under it then). */
  awake: false,
};

// Places on the hero's name for a figure to stand, one to a letter
// (src/runner). The page sets where they are; every frame it draws, the stage
// says where each has got to on screen, since the camera leans with the
// pointer and flies off as the page scrolls, and presses its letter down.
export const FOOTHOLDS = 7;
export type Foothold = {
  /** Where it is with the page at the top, in CSS pixels. */
  restX: number;
  restY: number;
  /** How far the letter is pressed down there, in CSS pixels (springs past 0). */
  press: number;
  /** How far points knocked loose there have flown (0 → 1). */
  scatter: number;
  /** Where it is on screen now, in CSS pixels, letter pressed and all. */
  x: number;
  y: number;
};
export const footholds = {
  on: false,
  spots: Array.from({ length: FOOTHOLDS }, (): Foothold => ({ restX: 0, restY: 0, press: 0, scatter: 0, x: 0, y: 0 })),
  /** 1 while someone stands on the last one or hangs from it: the letter is
      held there, so the pointer's pull can't draw it away from under them. */
  held: 0,
  /** Hears when they have moved on screen, while the hero is in view. */
  onMove: null as (() => void) | null,
};
export const pressFoothold = (index: number, pixels: number, scatter: number) => {
  const spot = footholds.spots[index];
  if (spot.press === pixels && spot.scatter === scatter) return;
  spot.press = pixels;
  spot.scatter = scatter;
  wake("foothold");
};

// How the Skills stack's rings give under a figure standing on them
// (src/runner/rings.ts), top to bottom, in the stack's own units: `at` is
// where around the ring (radians, 90° at the front), `dip` how far it's
// pressed down there and `lift` how far the whole ring is off its place.
export const RING_GRIP = 5; // how local the dip is: higher is narrower
export const ringBends = Array.from({ length: 4 }, () => ({ at: Math.PI / 2, dip: 0, lift: 0 }));
/** After changing ringBends: draws them, waking the stage only if it sleeps. */
export const bendRings = () => {
  if (!stageState.awake) wake("rings");
};

// Credentials' crystal as a ball for a figure to run on (src/runner). The
// figure rolls it, leans on it and squashes it; the stage draws it that way
// and sends back where its corners are (the "creds" labels).
export const ball = {
  /** Turned in the plane of the screen, clockwise (radians). */
  roll: 0,
  /** Pushed down (CSS pixels) and flattened (0 → 1). */
  dip: 0,
  squash: 0,
  /** The roll and dip its corners were last sent with. */
  sentRoll: 0,
  sentDip: 0,
};
export const setBall = (roll: number, dip: number, squash: number) => {
  if (ball.roll === roll && ball.dip === dip && ball.squash === squash) return;
  ball.roll = roll;
  ball.dip = dip;
  ball.squash = squash;
  wake("ball");
};

// Contact's ring, turned by whoever runs in it (radians, clockwise on screen).
export const wheel = { turn: 0 };
export const turnWheel = (radians: number) => {
  if (wheel.turn === radians) return;
  wheel.turn = radians;
  wake("wheel");
};

// What the stage measures about itself, for the X-Ray view (src/xray). The
// stage writes it as it draws; nothing here costs anything while X-Ray is
// closed beyond a few numbers per frame.
export type StagePass = { name: string; width: number; height: number; draws: number };
export const stageStats = {
  /** CPU time to prepare and submit each of the last FRAME_LOG frames (ms), a ring buffer. */
  cpuMs: new Float32Array(240),
  /** GPU time of the last measured frame (ms), or null where the browser doesn't expose GPU timers. */
  gpuMs: null as number | null,
  gpuTimers: false,
  /** Frames drawn since the stage started, and draw calls in the last one. */
  frames: 0,
  drawCalls: 0,
  /** The lens's passes, and the GPU memory the stage's buffers and targets take (bytes). */
  passes: [] as StagePass[],
  gpuBytes: 0,
  /** The clock: its mode, what last woke it, and how long it has spent in each mode (ms). */
  mode: "asleep",
  reason: "",
  timeScale: 0,
  modeMs: { active: 0, ambient: 0, dozing: 0, asleep: 0, covered: 0 } as Record<string, number>,
  modeSince: 0,
  /** Mode changes over the last minute, for the timeline strip. */
  history: [] as { mode: string; at: number }[],
};

// The stage registers how to wake it; until it has loaded, waking does nothing.
let wake: (reason: string) => void = () => {};
export const onStageWake = (fn: (reason: string) => void) => {
  wake = fn;
  return () => {
    wake = () => {};
  };
};
export const wakeStage = (reason: string) => wake(reason);

// Whether opening a case study now should dive into its node: only with a
// 3D stage, and only from around Work, where the network is in view.
export const canDive = () => stageState.chapter >= 0 && Math.abs(stageState.chapter - 1) < 0.6;

// Dragging the Work network turns it; let go and it coasts to a stop
// (`coast` false: the drag had stopped before letting go, so it stays put).
export const dragSpin = (radians: number, perSecond: number) => {
  stageState.spin += radians;
  stageState.spinSpeed = perSecond;
  stageState.spinning = true;
  wake("spin");
};

export const releaseSpin = (coast = true) => {
  if (!coast) stageState.spinSpeed = 0;
  stageState.spinning = false;
  wake("spin");
};

// The stretch of the pinned scene's scroll over which the camera flies from
// the first project to the last.
export const TOUR_RUN = [0.08, 0.92];
// Between two projects the page first holds still, then changes, then holds
// again.
const CHANGE = [0.22, 0.78];

/** Eased, with a touch of overshoot before it settles, so it clicks in. */
export const settle = (t: number) => t * t * t * (t * (t * 6 - 15) + 10) + 0.2 * Math.sin(Math.PI * t) * t ** 3;

/** Where `at` (0 at the first project, 1 at the second, …) is between
    changes: the project before it and how far the change has gone. */
export const tourChange = (at: number, stops: number) => {
  const from = Math.max(0, Math.min(stops - 2, Math.floor(at)));
  return { from, t: Math.min(1, Math.max(0, (at - from - CHANGE[0]) / (CHANGE[1] - CHANGE[0]))) };
};

export const setTourStops = (stops: number) => {
  stageState.tourStops = stops;
  wake("tour");
};

export const setTourAt = (at: number) => {
  if (stageState.tourAt === at) return;
  stageState.tourAt = at;
  wake("tour");
};

export const setFocus = (index: number) => {
  if (stageState.focus === index) return;
  stageState.focus = index;
  wake("focus");
};

export const openStage = () => {
  if (stageState.openedAt) return;
  stageState.openedAt = performance.now();
  wake("intro");
};

// A case study opening dives into its node (or -1 to pull back out); once
// it fully covers the page the stage has nothing to draw.
export const setDive = (node: number) => {
  stageState.dive = node;
  wake("dive");
};

const coveredListeners = new Set<() => void>();
export const onCovered = (fn: () => void) => {
  coveredListeners.add(fn);
  return () => {
    coveredListeners.delete(fn);
  };
};
export const setCovered = (covered: boolean) => {
  if (stageState.covered === covered) return;
  stageState.covered = covered;
  coveredListeners.forEach((fn) => fn());
  if (!covered) wake("uncovered");
};

// Screen positions of points in the scene that the page labels (the Work
// network's nodes, the Skills stack's layers, the Credentials crystal's
// twelve corners and its middle), sent after every rendered
// frame. `visible` fades 0 → 1 while the scene shows them.
export type LabelSet = "work" | "skills" | "creds";
export type ScreenPoint = { x: number; y: number };
type LabelListener = (set: LabelSet, points: ScreenPoint[], visible: number) => void;
const labelListeners = new Set<LabelListener>();
export const onStageLabels = (fn: LabelListener) => {
  labelListeners.add(fn);
  return () => {
    labelListeners.delete(fn);
  };
};
export const emitStageLabels = (set: LabelSet, points: ScreenPoint[], visible: number) => {
  labelListeners.forEach((fn) => fn(set, points, visible));
};
