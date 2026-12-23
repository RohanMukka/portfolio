// How Runner swings over the footer's city by himself: a real pendulum on
// the line and free flight between lines. No drawing here (runner.ts).

import type { City } from "./city";
import type { Moment } from "./runner";

type Vec = { x: number; y: number };
type Leg = { kind: "swing" | "land"; tower: number };

const LET_GO = (62 * Math.PI) / 180;
// His hips above his soles, as parts of his height: standing, and landing.
const STAND = 0.5;
const LAND = 0.4;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);

export const makeSwinger = (city: City, tall: number, sky: number, onTouch: (tower: number, landed: boolean) => void) => {
  const { towers, width, base } = city;
  const last = towers.length - 1;
  const g = tall * 21;
  // On the line he drops harder than he floats between lines.
  const pull = g * 1.55;
  const at: Vec = { x: -tall * 1.5, y: towers[0].top };
  const v: Vec = { x: 0, y: 0 };
  let mode: "away" | "stand" | "ready" | "air" | "swing" | "zip" = "away";
  let legs: Leg[] = [];
  let on = 0; // the tower being stood on
  let dir = 1;
  let clock = 0;
  let flight = { time: 1, spin: false, twist: false, hooked: false };
  let flights = 0;
  let theta = 0;
  let omega = 0;
  let length = 1;
  let hips = STAND;
  let turned = 0;
  let spun = 0;
  let look = 0;
  let wantLook = 0;
  let still = 0;
  /** The line: its hook, and how much of it is out (0 to 1). */
  const line = { x: 0, y: 0, out: 0, want: 0 };

  const reach = (tower: number) => {
    const t = towers[tower];
    return clamp(Math.max(width * 0.125, tall * 1.3), tall, base - t.top - tall * 0.62);
  };
  const entry = (leg: Leg): Vec => {
    const t = towers[leg.tower];
    if (leg.kind === "land") return { x: t.perch, y: t.top - LAND * tall };
    const l = reach(leg.tower);
    return { x: t.perch - dir * l * Math.sin(LET_GO), y: t.top + l * Math.cos(LET_GO) };
  };

  // The way to a tower: a few swings on letters between, then a landing.
  const plan = (tower: number) => {
    const to = towers[tower].perch;
    const distance = Math.abs(to - at.x);
    if (distance > 2) dir = to > at.x ? 1 : -1;
    const span = Math.max(width * 0.25, tall * 3.1);
    const swings = Math.floor((distance + span * 0.15) / span);
    legs = [];
    for (let i = 0; i < swings; i++) {
      const x = at.x + dir * distance * ((i + 0.55) / (swings + 0.35));
      const k = towers.reduce((best, t, n) => (Math.abs(t.perch - x) < Math.abs(towers[best].perch - x) ? n : best), 0);
      if (k !== tower && k !== on && legs.at(-1)?.tower !== k) legs.push({ kind: "swing", tower: k });
    }
    legs.push({ kind: "land", tower });
  };

  const fly = (up: number) => {
    const leg = legs[0];
    const to = entry(leg);
    const higher = Math.min(at.y, to.y);
    const apex = Math.max(Math.min(tall * 0.8, higher - tall * 0.3), higher - up);
    const rise = Math.sqrt(2 * g * (at.y - apex));
    const time = rise / g + Math.sqrt((2 * (to.y - apex)) / g);
    v.y = -rise;
    v.x = (to.x - at.x) / time;
    flights++;
    // A somersault, then a twist, by turns; always a somersault to land.
    const turn = time > 0.42;
    const flip = leg.kind === "land" || flights % 2 === 0;
    flight = { time, spin: turn && flip, twist: turn && !flip, hooked: false };
    spun = 0;
    clock = 0;
    mode = "air";
  };

  const stand = (tower: number) => {
    mode = "stand";
    on = tower;
    at.x = towers[tower].perch;
    v.x = v.y = 0;
    clock = 0;
    line.want = 0;
    onTouch(tower, true);
  };

  const go = (tower: number) => {
    if (mode === "stand") {
      plan(tower);
      mode = "ready";
      clock = 0;
      // Close by, the line goes straight to the letter and reels in.
      if (legs.length === 1 && tower !== on) hook(tower);
    } else if (mode === "swing" || mode === "air") {
      // From wherever he is, at once: lets go and turns for it.
      on = -1;
      line.want = 0;
      plan(tower);
      fly(tall * 1.5);
    }
  };
  const hook = (tower: number) => {
    line.x = towers[tower].perch;
    line.y = towers[tower].top;
    line.want = 1;
  };

  /** Where the hand on the line is. */
  const hand = (): Vec => {
    const dx = line.x - at.x;
    const dy = line.y - at.y;
    const d = Math.hypot(dx, dy) || 1;
    return { x: at.x + (dx / d) * tall * 0.58, y: at.y + (dy / d) * tall * 0.58 };
  };

  const tick = (dt: number) => {
    clock += dt;
    line.out += clamp(line.want - line.out, -dt * 7, dt * 9);
    look += (wantLook - look) * Math.min(1, dt * 9);
    let lean = 0;

    if (mode === "ready") {
      hips += (LAND - hips) * Math.min(1, dt * 26);
      at.y = towers[on].top - hips * tall;
      if (clock > 0.12) fly(tall * (legs[0].kind === "land" ? 1.9 : 1.2));
    } else if (mode === "air") {
      // Time stretches a little at the top: the moment he hangs there.
      const slow = dt * (1 - 0.5 * Math.exp(-((v.y / (tall * 3)) ** 2)));
      clock += slow - dt;
      at.x += v.x * slow;
      at.y += v.y * slow + (g * slow * slow) / 2;
      v.y += g * slow;
      const t = clamp(clock / flight.time, 0, 1);
      const landing = legs[0].kind === "land";
      spun = flight.spin ? dir * Math.PI * 2 * ease(clamp((t - 0.16) / 0.66, 0, 1)) : 0;
      lean = dir * 0.3 * (1 - 2 * t);
      if (!landing && !flight.hooked && clock > flight.time - 0.2) {
        flight.hooked = true;
        hook(legs[0].tower);
      }
      if (clock >= flight.time) {
        spun = 0;
        const leg = legs[0];
        const to = entry(leg);
        at.x = to.x;
        at.y = to.y;
        if (landing) stand(leg.tower);
        else {
          mode = "swing";
          onTouch(leg.tower, false);
          length = reach(leg.tower);
          theta = -dir * LET_GO;
          // What's left of the fall along the line's arc, and at least
          // enough to carry through to the other side.
          const along = (dir * (v.x * Math.cos(theta) - v.y * Math.sin(theta))) / length;
          omega = dir * clamp(along, 2.4, 5.5);
        }
      }
    } else if (mode === "swing") {
      const t = towers[legs[0].tower];
      // The line reels in a little on the way, which speeds the swing up.
      const shorter = Math.max(reach(legs[0].tower) * 0.86, length - tall * 0.5 * dt);
      omega *= (length / shorter) ** 2;
      length = shorter;
      omega -= (pull / length) * Math.sin(theta) * dt;
      theta += omega * dt;
      at.x = t.perch + length * Math.sin(theta);
      at.y = t.top + length * Math.cos(theta);
      v.x = omega * length * Math.cos(theta);
      v.y = -omega * length * Math.sin(theta);
      lean = Math.atan2(t.perch - at.x, at.y - t.top) * 0.85;
      if (dir * theta >= LET_GO || dir * omega < 0.5) {
        line.want = 0;
        legs.shift();
        fly(clamp((v.y * v.y) / (2 * g), tall * 1.15, tall * 2.1));
      }
    } else if (mode === "stand") {
      hips += ((clock < 0.34 ? LAND : STAND) - hips) * Math.min(1, dt * (clock < 0.34 ? 30 : 6));
      at.y += (towers[on].top - hips * tall - at.y) * Math.min(1, dt * 40);
    } else if (mode === "zip") {
      if (clock > 0.09) v.y -= tall * 110 * dt;
      at.y += v.y * dt;
      if (at.y < -sky - tall * 1.8) {
        mode = "away";
        line.out = line.want = 0;
      }
    }

    // The nearest way round to the lean, whatever way it was turned.
    turned += (lean - turned) * Math.min(1, dt * 13);
    const busy = mode !== "stand" || clock < 1 || line.out > 0 || Math.abs(wantLook - look) > 0.3;
    still = busy ? 0 : still + dt;
    return mode !== "away" && still < 0.15;
  };

  return {
    /** In from the left, over the whole name, to the last letter. */
    cross: () => {
      if (mode !== "away") return;
      dir = 1;
      on = -1;
      at.x = -tall * 1.2;
      at.y = towers[0].top + tall * 0.2;
      turned = spun = 0;
      plan(last);
      fly(tall * 1.1);
    },
    /** Standing on the last letter, without the journey. */
    rest: () => {
      hips = STAND;
      dir = -1;
      turned = spun = look = wantLook = 0;
      line.out = line.want = 0;
      mode = "stand";
      on = last;
      clock = 9;
      at.x = towers[last].perch;
      at.y = towers[last].top - hips * tall;
    },
    go,
    /** Up the line and off the top; false if he isn't there to go. */
    zip: () => {
      if (mode === "away" || mode === "zip") return false;
      mode = "zip";
      clock = 0;
      spun = 0;
      v.x = v.y = 0;
      line.x = at.x;
      line.y = -sky - tall;
      line.out = 0.3;
      line.want = 1;
      return true;
    },
    /** Looks towards a point while standing. */
    lookAt: (x: number, y: number) => {
      if (mode !== "stand") return;
      if (Math.abs(x - at.x) > tall * 0.5) dir = x > at.x ? 1 : -1;
      wantLook = clamp((Math.atan2(at.y - tall * 0.4 - y, Math.abs(x - at.x) + tall * 0.4) * 180) / Math.PI, -38, 32);
    },
    tick,
    away: () => mode === "away",
    /** What he's doing, for runner.ts to draw. */
    moment: (): Moment => {
      const flown = clamp(clock / flight.time, 0, 1);
      return {
        mode,
        x: at.x,
        y: at.y,
        feet: at.y + (mode === "air" ? LAND : hips) * tall,
        hand: hand(),
        dir,
        lean: turned,
        flip: spun,
        twist: mode === "air" && flight.twist ? Math.PI * 2 * ease(clamp((flown - 0.12) / 0.7, 0, 1)) : 0,
        flight: flown,
        swing: clamp((dir * theta) / LET_GO, -1, 1),
        tucked: flight.spin,
        landing: legs[0]?.kind === "land",
        since: clock,
        look,
      };
    },
    speed: () => (mode === "air" || mode === "swing" ? Math.hypot(v.x, v.y) / tall : 0),
    line,
  };
};
export type Swinger = ReturnType<typeof makeSwinger>;
