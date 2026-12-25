import { motionPaused } from "../../lib/motion";
import { stageState } from "../../stage/store";
import * as B from "../body";
import { clamp, smooth } from "../bit";
import { runnerHeight, wakeRunner, type Box, type Drawn, type Point, type Scene } from "../director";
import { ACTS, ACT_S, nudge, poked, props, RUN, type Bit } from "../moves/work";

// Runner beside the projects. While one of the top three is read he stands in
// the empty aisle between its words and its box, and acts on what the box
// shows or the visitor does in it (moves/work.ts). The Stack change takes him
// along: the first box hauls him up the aisle, he hides behind the next. Then
// he drops onto the hairline over "Also built", with a stunt for each name
// pointed at, and ends hanging from the bottom of that card.

const NAV = 72;
// Narrower than this, in heights, and the aisle is no place for him.
const AISLE = 1.3;
// A drop onto the list from over the window starts this far to its right, in
// heights: straight down would cross the projects' names.
const ASIDE = 2.6;
// How long a drop to his next spot takes, and the way behind the last card.
const DROP_S = 0.5;
// Onto the list he drops first, then runs along its hairline to where the act
// begins, this many heights a second: under the projects' buttons, not over.
const FALL_S = 0.42;
const DASH = 9;
const DIVE_S = 1;
const LURK_S = 0.7;
// From his soles to his middle, in heights.
const HIPS = 0.44;

const SMALL = 0.36; // how much of his height he loses on the pitch
const LEAP_S = 0.95;
/** How tall he is everywhere but on the pitch. */
const tall = () => runnerHeight("work");

// ---- the page ----

const find = () => {
  const root = document.querySelector<HTMLElement>("#projects [data-progress=work]");
  const list = document.querySelector<HTMLElement>("#more-work ul");
  const panel = document.querySelector<HTMLElement>("#more-work .try-panel");
  const about = document.querySelector<HTMLElement>("#about header");
  if (!list || !panel || !about) return null;
  const leads = [...(root?.querySelectorAll<HTMLElement>("article") ?? [])].map((article) => ({
    article,
    card: article.querySelector<HTMLElement>("[data-card]")!,
    text: article.querySelector<HTMLElement>("[data-text]")!,
  }));
  return { leads, list, panel, about };
};
let page: ReturnType<typeof find> = null;
/** Where the longest line of the leads' words ends. */
let wordsEnd = 0;

const measure = () => {
  page = find();
  wordsEnd = 0;
  const range = document.createRange();
  for (const { text } of page?.leads ?? []) {
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) {
      // The lines and buttons, not the blocks as wide as the column.
      if (r.width < text.clientWidth - 1) wordsEnd = Math.max(wordsEnd, r.right);
    }
    for (const el of text.querySelectorAll("a, .roll > span > span")) if (el.tagName === "A") wordsEnd = Math.max(wordsEnd, el.getBoundingClientRect().right);
  }
};

/** A lead's box as it lies when in place, whatever the change does to it. */
const boxOf = (i: number) => {
  const { article, card } = page!.leads[i];
  const at = article.getBoundingClientRect();
  const left = at.left + card.offsetLeft;
  const top = at.top + card.offsetTop;
  return { left, top, right: left + card.offsetWidth, bottom: top + card.offsetHeight };
};
const hasAisle = () => !!page?.leads.length && boxOf(0).left - wordsEnd > AISLE * tall();

/** The middle of SafeFlow's pitch, once its stadium is up (Reroute.tsx). He
    goes in and stands on it, a giant among the crowd. */
const pitch = () => {
  const el = page!.leads[2]?.card.querySelector<HTMLElement>("[data-pitch]");
  return el?.style.translate ? el : null;
};
const goesIn = (i: number) => i === 2 && Math.abs(stageState.tourAt - 2) < 0.12 && !!pitch();

/** His spot in the aisle: near the box, his feet level with its bottom. */
const spotAt = (i: number): Point => {
  if (inside) {
    const at = pitch()!.getBoundingClientRect();
    return { x: at.left, y: at.top };
  }
  const box = boxOf(i);
  return { x: Math.max((wordsEnd + box.left) / 2, box.left - tall() * 1.05), y: Math.min(box.bottom, innerHeight - 8) };
};
const ledge = (): Point => {
  const r = page!.list.getBoundingClientRect();
  // Room to his left for a run-up, clear of the "Also built" label.
  const h = tall();
  return { x: Math.min(r.right - h * 0.85, Math.max(r.left + r.width * 0.64, r.left + 90 + h * 2.1)), y: r.top };
};
const grip = (): Point => {
  const r = page!.panel.getBoundingClientRect();
  return { x: r.left + r.width * 0.75, y: r.bottom + 2 };
};

// ---- where to be ----

type Place = "lead" | "ledge" | "end";
const goalNow = (): Place | null => {
  if (!page) measure();
  if (!page || stageState.dive >= 0) return null;
  if (page.about.getBoundingClientRect().bottom < innerHeight * 0.92) return null;
  const top = ledge().y;
  if (top < NAV + tall() * 1.25) return "end";
  if (top < innerHeight - 12) return "ledge";
  if (!hasAisle()) return null;
  const stage = page.leads[0].article.getBoundingClientRect();
  return stage.top < innerHeight * 0.3 ? "lead" : null;
};

/** What the box or the list shows now: "0:rain 2", "3:1". */
const actNow = (at: Place, lead: number) => {
  if (at === "ledge") {
    const names = [...page!.list.querySelectorAll("button")];
    return `3:${Math.max(0, names.findIndex((b) => b.getAttribute("aria-expanded") === "true"))}`;
  }
  return `${lead}:${page!.leads[lead].card.querySelector<HTMLElement>("[data-act]")?.dataset.act ?? ""}`;
};
const bitOf = (act: string) => ACTS[act.split(" ")[0]];

// ---- Runner now ----

let place: Place = "lead";
/** On SafeFlow's pitch, and how far he has shrunk to fit it (0 to 1). */
let inside = false;
let small = 0;
let act = "";
let since = 0;
/** A click on him or a long wait plays this over his act. */
let extra: { bit: (t: number) => Bit; t: number; length: number } | null = null;
/** Still to go to his spot, from where he was. */
let off = { x: 0, y: 0, t: 1 };
/** How long that takes, and the part of it he falls. */
let trip = { s: DROP_S, falls: 1 };
/** On his way behind the last card (up: back again), 0 → 1. */
let dive: { s: number; up: boolean; from: Point } | null = null;
let changing = false;
/** Seconds since his feet last hit the ground. */
let landed = 1;
/** Seconds he still stays behind the box, looking out. */
let lurk = 0;
let last: Point = { x: 0, y: 0 };
let now = { yaw: 0.3, roll: 0, squash: 1 };
let pose = { ...B.STAND };
/** Where the act on the list begins, and off to there from `from`. */
const mark = (): Point => {
  const at = ledge();
  return { x: at.x + (bitOf(actNow("ledge", 0))?.(0).dx ?? 0) * tall(), y: at.y };
};
const toMark = (from: Point) => {
  const to = mark();
  off = { x: from.x - to.x, y: from.y - to.y, t: 0 };
  const fall = Math.abs(off.y) > 4 ? FALL_S : 0;
  const run = Math.min(0.75, Math.abs(off.x) / (DASH * tall()));
  trip = { s: Math.max(0.05, fall + run), falls: fall / Math.max(0.05, fall + run) };
};
/** What each box has already played on this visit. */
const seen = new Set<string>();

const follow = (to: Bit["pose"], k: number) => {
  let left = 0;
  const all = { ...B.STAND, ...to };
  for (const bone of B.BONES) {
    const a = pose[bone]!;
    const b = all[bone]!;
    pose[bone] = a.map((v, i) => {
      left = Math.max(left, Math.abs(b[i] - v));
      return v + (b[i] - v) * k;
    }) as typeof a;
  }
  return left;
};

/** Part of a Stack change: `f` 0 → 1 from project `i` to the next, his feet
    and how he is. Read from the scroll alone, so it runs both ways. */
const change = (i: number, f: number): { at: Point; bit: Bit } => {
  const h = tall();
  const from = spotAt(i);
  const to = spotAt(i + 1);
  const coming = page!.leads[i + 1].card.getBoundingClientRect();
  if (i === 0) {
    // The corner of the rising box comes past; he hooks on, and up he goes.
    const lift = Math.min(0, coming.top + h * 1.55 - from.y);
    if (lift === 0) return { at: from, bit: { pose: B.CROUCH, yaw: 0.8, face: "shocked", mark: "!" } };
    const w = Math.sin(f * 30);
    return {
      at: { x: from.x + (to.x - from.x) * f, y: from.y + lift },
      bit: { pose: { ...B.PULL, thighL: [0.15, -0.9, 0.35 * w], thighR: [-0.15, -0.9, -0.35 * w] }, yaw: 0.6, roll: 0.16 * w * (1 - f), face: "shocked", hook: { x: coming.left + 14, y: coming.top + 6 } },
    };
  }
  // Off behind the rising box, then his head comes round its side, and he
  // steps out beside it: half of him left there looks like a fault.
  const box = boxOf(i + 1);
  const behind = box.left + h * 0.62;
  const run = smooth(0.3, 0.52, f);
  const out = smooth(0.7, 0.9, f);
  // Kept off the ground there, so his feet don't show under the box.
  const y = to.y - h * 0.3 * run * (1 - out);
  const x = from.x + (behind - from.x) * run + (to.x - behind) * out;
  const leap = 4 * run * (1 - run) * h * 0.25;
  if (f < 0.3) return { at: from, bit: { pose: { ...B.PEER, head: [0, 0.4, 0.9] }, yaw: 0.9, face: "shocked", mark: "!" } };
  if (f < 0.6) return { at: { x, y: y - leap }, bit: { pose: RUN(f * 60), yaw: 1.3, face: "shocked" } };
  const look = Math.sin((f - 0.72) * 40);
  return { at: { x, y }, bit: { pose: { ...B.STAND, head: [0.3, 0.95, 0.1] }, yaw: 0.45 * look, roll: -0.6 * Math.sin(Math.PI * out), face: "calm" } };
};

/** How he hangs at the end, from the card's bottom edge. */
const HANGS: Bit = { pose: B.HANG, yaw: 0.25, face: "happy" };

/** Every box of the page he passes behind, as one: they lie in a column. */
const boxes = (): Box[] => {
  const all = [...(place === "lead" ? page!.leads : []).filter((l) => l.article.style.visibility !== "hidden").map((l) => l.card), ...(place === "lead" ? [] : [page!.panel])]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight);
  if (!all.length) return [];
  const x = Math.min(...all.map((r) => r.left));
  const y = Math.min(...all.map((r) => r.top));
  return [{ x, y, width: Math.max(...all.map((r) => r.right)) - x, height: Math.max(...all.map((r) => r.bottom)) - y }];
};

const draw = (feet: Point, bit: Bit, spot: Point, settled: boolean): Drawn => {
  const h = tall() * (1 - SMALL * smooth(0, 1, small));
  last = feet;
  return {
    x: feet.x,
    y: feet.y,
    anchor: place === "end" && !dive ? "grip" : bit.air ? "hips" : bit.sits ? "seat" : "feet",
    height: h,
    yaw: now.yaw,
    roll: now.roll,
    pitch: bit.pitch ?? 0,
    pose,
    squash: now.squash,
    face: bit.face ?? "calm",
    mark: bit.mark ?? null,
    props: props(bit, pose, spot, h),
    behind: !inside && (place === "lead" || dive || off.t < 1) ? boxes() : [],
    // Whatever he does beside a box, never over the words.
    within: place === "lead" ? { x: wordsEnd + 4, y: 0, width: innerWidth, height: innerHeight } : null,
    line: bit.hook ?? (bit.rope !== undefined ? rope(bit.rope) : null),
    settled,
  };
};
const rope = (down: number): Point => {
  const box = boxOf(Math.max(0, Number(act[0])));
  return { x: box.left + 2, y: box.top + (box.bottom - box.top) * down };
};

/** The lead in place, or the nearest to it. */
const leadNow = () => Math.round(clamp(stageState.tourAt, 0, Math.max(0, page!.leads.length - 1)));

/** His spot now: feet, or the hand at the end. */
const home = (lead: number, where = place): Point => (where === "lead" ? spotAt(lead) : where === "ledge" ? ledge() : grip());

const update = (dt: number): Drawn => {
  if (!page) measure();
  const h = tall();
  const paused = motionPaused();
  const goal = goalNow() ?? place;
  const count = page!.leads.length;
  const tour = clamp(stageState.tourAt, 0, Math.max(0, count - 1));
  const near = Math.round(tour);
  const f = tour - Math.floor(tour);

  // In over the edge of the box, and out again when it goes.
  const goes = goal === "lead" && !(lurk > 0 && !paused) && goesIn(near);
  if (goes !== inside) {
    inside = goes;
    pitch()?.toggleAttribute("data-on", goes);
    if (place === "lead" && goal === "lead" && !(f > 0.02 && f < 0.98) && !changing) {
      const to = spotAt(near);
      off = { x: last.x - to.x, y: last.y - to.y, t: 0 };
    }
  }
  small = paused ? Number(inside) : clamp(small + ((inside ? dt : -dt) / LEAP_S) * 1.1);

  // To another part of the section.
  if (goal !== place && !dive) {
    const under = goal === "end" || place === "end";
    const before = place;
    place = goal;
    if (under && !paused && before !== "lead" && goal !== "lead") {
      // From wherever he was on his way.
      const at = before === "end" ? { x: grip().x, y: grip().y + h * 1.12 } : ledge();
      dive = { s: 0, up: before === "end", from: before === "end" ? { x: 0, y: 0 } : { x: last.x - at.x, y: last.y - at.y } };
      off = { x: 0, y: 0, t: 1 };
    }
    else {
      // Down onto it, never across what's under it: from over the window if
      // the page has jumped.
      const to = home(near);
      const over = last.y < to.y - 20 && last.y > -tall();
      if (place === "ledge") toMark(over ? last : { x: to.x + tall() * ASIDE, y: -tall() * 0.5 });
      else off = { x: over ? last.x - to.x : 0, y: (over ? last.y : -tall() * 0.5) - to.y, t: 0 };
    }
    act = "";
    extra = null;
    // Whatever was left of the change of boxes stays behind with them.
    changing = false;
    lurk = 0;
  }

  let at: Point;
  let bit: Bit;
  let busy = false;
  if (dive && !paused) {
    // Over the card's top edge, down behind it, and out underneath.
    dive.s = Math.min(1, dive.s + dt / DIVE_S);
    const s = dive.up ? 1 - dive.s : dive.s;
    const top = ledge();
    const end = grip();
    const over = smooth(0, 0.42, s);
    const down = clamp((s - 0.4) / 0.6);
    const still = 1 - smooth(0, 0.4, s);
    at = { x: top.x + (end.x - top.x) * over + dive.from.x * still, y: top.y + dive.from.y * still - 4 * over * (1 - over) * h * 0.5 + (end.y + h * 1.12 - top.y) * down * down };
    bit = { pose: s < 0.4 ? RUN(s * 45) : B.FALL, yaw: s < 0.4 ? 1.2 : 0.3, face: "shocked" };
    busy = true;
    if (dive.s >= 1) {
      dive = null;
      off = { x: 0, y: 0, t: 1 };
    }
  } else if (place === "lead" && f > 0.02 && f < 0.98 && !paused) {
    ({ at, bit } = change(Math.floor(tour), f));
    // Into the change from wherever he was.
    if (!changing) off = { x: last.x - at.x, y: last.y - at.y, t: 0 };
    changing = true;
    lurk = f > 0.5 ? LURK_S : 0;
    act = "";
    extra = null;
  } else if (changing && near === 2 && lurk > 0 && !paused) {
    lurk -= dt;
    ({ at, bit } = change(1, 0.98 - 0.08 * clamp(lurk / LURK_S)));
    busy = true;
  } else {
    if (changing) off = { x: last.x - home(near).x, y: last.y - home(near).y, t: 0 };
    changing = false;
    at = home(near);
    const next = place === "end" ? "" : actNow(place, near);
    if (next !== act) {
      act = next;
      // A box already watched isn't acted out again on the way back up.
      since = place === "lead" && seen.has(act) ? ACT_S : 0;
      extra = null;
      if (place === "lead") seen.add(act);
      // Another act may begin somewhere else along the list.
      if (place === "ledge" && off.t >= 1 && Math.abs(last.x - mark().x) > h * 0.25) toMark({ x: last.x, y: mark().y });
      wakeRunner(); // his time to come to rest starts here, not at the scroll
    }
    if (paused) {
      since = ACT_S;
      off.t = 1;
      dive = null;
      extra = null;
    }
    // The act waits until he has landed.
    if (off.t >= 1) {
      if (extra) {
        extra.t += dt;
        if (extra.t > extra.length) extra = null;
      } else since = Math.min(ACT_S, since + dt);
    }
    bit = place === "end" ? HANGS : extra ? extra.bit(extra.t) : (bitOf(act)?.(since) ?? { pose: B.STAND, yaw: 0.3 });
    if (off.t < 1 && !paused) {
      const { dx } = bit;
      bit = inside ? { pose: off.t < 0.7 ? B.TUCK : B.FALL, yaw: 1.2, pitch: Math.PI * 2 * smooth(0.1, 0.75, off.t), face: "happy" } : { pose: B.FALL, yaw: 0.3, face: "shocked" };
      if (place === "ledge") {
        bit.dx = dx;
        if (off.t > trip.falls) bit = { ...bit, pose: RUN(off.t * trip.s * 26), yaw: off.x > 0 ? -1.3 : 1.3, face: "effort" };
      }
    }
    busy = !!extra || (place !== "end" && since < ACT_S);
  }

  if (off.t < 1) {
    off.t = Math.min(1, off.t + dt / (place === "ledge" ? trip.s : inside ? LEAP_S : DROP_S));
    landed = 0;
    busy = true;
    const down = place === "ledge" ? clamp(off.t / Math.max(trip.falls, 0.01)) : off.t;
    const along = place === "ledge" ? clamp((off.t - trip.falls) / Math.max(1 - trip.falls, 0.01)) : smooth(0, 1, off.t);
    // Up beside the box first, then in over its edge: never across its buttons.
    const over = clamp((off.t - 0.3) / 0.7);
    at = inside
      ? { x: at.x + off.x * (1 - smooth(0.32, 1, off.t)), y: at.y + off.y * (1 - smooth(0, 0.55, off.t)) - 4 * over * (1 - over) * h * 0.6 }
      : { x: at.x + off.x * (1 - along), y: at.y + off.y * (1 - down * down) };
  }
  const flat = off.t >= 1 && landed < 0.22 && place !== "end" ? 1 - 0.24 * (1 - landed / 0.22) : 1;
  if (off.t >= 1) landed += dt;

  const k = (rate: number) => (paused ? 1 : 1 - Math.exp(-rate * dt));
  let left = follow(bit.pose, k(17));
  const squash = (bit.squash ?? 1) * flat;
  left = Math.max(left, Math.abs(bit.yaw - now.yaw), Math.abs((bit.roll ?? 0) - now.roll), Math.abs(squash - now.squash));
  now.yaw += (bit.yaw - now.yaw) * k(13);
  now.roll += ((bit.roll ?? 0) - now.roll) * k(14);
  now.squash += (squash - now.squash) * k(26);
  return draw({ x: at.x + (bit.dx ?? 0) * h, y: at.y - ((bit.up ?? 0) + (bit.air ? HIPS : 0)) * h }, bit, at, paused || (!busy && landed >= 0.22 && left < 0.01));
};

// ---- the scene ----

/** Standing or hanging somewhere, doing nothing. */
const stands = (at: Point, bit: Bit = { pose: B.STAND, yaw: 0.3 }): Drawn => ({
  ...at,
  anchor: bit === HANGS ? "grip" : "feet",
  height: tall(),
  yaw: bit.yaw,
  pose: bit.pose,
  face: bit.face,
  settled: true,
});

/** Where a way across puts him. Coming down that's never the last card, and
    coming up never the list: the way there would lead over their words. */
const wayIn = (down: boolean): Place => {
  const goal = goalNow();
  if (goal === "lead") return goal;
  if (!down) return "end";
  return !goal && hasAisle() ? "lead" : "ledge";
};
const standsAt = (where: Place) => stands(home(leadNow(), where), where === "end" ? HANGS : undefined);

let started = false;
const start = () => {
  if (started) return;
  started = true;
  measure();
  document.fonts.ready.then(measure);
  new ResizeObserver(() => {
    measure();
    wakeRunner();
  }).observe(document.body);
  // What the visitor does in a box, or which name is pointed at.
  new MutationObserver(wakeRunner).observe(document.querySelector("#projects")!, { subtree: true, attributes: true, attributeFilter: ["data-act", "aria-expanded"] });
};

const scene: Scene = {
  id: "work",
  wants: () => {
    start();
    return goalNow() ? 1 : 0;
  },
  enter: (from, placed) => {
    if (!page) measure();
    // Where he was put; update() takes him on if the page went further.
    place = placed ? wayIn(!from || from === "hero") : (goalNow() ?? "lead");
    act = "";
    extra = dive = null;
    changing = false;
    const at = home(leadNow());
    if (placed) {
      off = { x: 0, y: 0, t: 1 };
      last = at;
      return;
    }
    // Down from over the window, or out from behind the last card.
    if (place === "ledge") toMark({ x: at.x + tall() * ASIDE, y: -tall() * 0.5 });
    else off = { x: 0, y: place === "end" ? -tall() * 1.12 : -tall() * 0.5 - at.y, t: 0 };
  },
  update,
  exit: () => {
    page = null;
  },
  gone: () => true,
  // None when the page has jumped past it: then enter() brings him in.
  get start() {
    return goalNow() === "end" ? undefined : () => standsAt(wayIn(true));
  },
  get end() {
    return goalNow() === "ledge" ? undefined : () => standsAt(wayIn(false));
  },
  poke: () => {
    if (place !== "end" && !changing && !dive && off.t >= 1) extra = { bit: poked, t: 0, length: 2.4 };
  },
  bored: () => {
    if (place === "lead" && !changing && off.t >= 1) extra = { bit: nudge, t: 0, length: 4.2 };
  },
};
export default scene;
