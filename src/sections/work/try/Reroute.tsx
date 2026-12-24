import React, { useCallback, useRef, useState } from "react";
import { Ban } from "lucide-react";
import { CROWDED, GATES, project, type Gate } from "../../../lib/gates";
import { beat, clamp01, smooth, useArrival, useDots, type DotScene } from "./dots";
import { TryPanel } from "./shared";

const full = (g: Gate) => Math.round((g.occupancy / g.capacity) * 100);

const PITCH = 5;
const ARRIVE_MS = 3200;
const MOVE_MS = 1700;

type Crowd = DotScene & {
  /** The gate each dot is let in at, or -1 for the ones still waiting. */
  gate: Int8Array;
  /** Where each dot starts, and where it ends up with everyone in place. */
  start: Float32Array;
  rest: Float32Array;
  /** Where the ones waiting were when they last set off. */
  from: Float32Array;
  /** Per gate, where each one waiting would stand, on top of those inside. */
  into: Float32Array[];
};

// The crowd as dots. Each gate fills as full as the demo data says, and a
// group is left waiting above the crowded one.
const build = (box: HTMLElement): Crowd => {
  // Offsets, not on-screen rects: the panel may be turned in 3D just now.
  const bars = [...box.querySelectorAll<HTMLElement>("[data-gate]")].map((el) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }));
  const seat = (b: (typeof bars)[number], n: number) => {
    const across = Math.max(1, Math.floor((b.w - 6) / PITCH));
    const left = b.x + (b.w - across * PITCH) / 2;
    return [left + ((n % across) + 0.5) * PITCH, b.y + b.h - (Math.floor(n / across) + 0.7) * PITCH];
  };
  const gate: number[] = [];
  const start: number[] = [];
  const rest: number[] = [];
  const top = bars[0].y;
  const enter = () => {
    const i = gate.length;
    start.push(beat(i, 1) * box.clientWidth, beat(i, 2) * (top - 8));
  };
  const inside = bars.map((b, g) => {
    const n = Math.floor((b.w - 6) / PITCH) * Math.round((b.h / PITCH) * (full(GATES[g]) / 100));
    for (let k = 0; k < n; k++) {
      enter();
      rest.push(...seat(b, k));
      gate.push(g);
    }
    return n;
  });
  const packed = bars[GATES.indexOf(CROWDED)];
  const waiting = Math.floor((packed.w - 6) / PITCH) * 3;
  const into = bars.map(() => new Float32Array(waiting * 2));
  for (let k = 0; k < waiting; k++) {
    const i = gate.length;
    enter();
    // A loose knot above the full gate.
    const r = Math.sqrt(beat(i, 3));
    const turn = beat(i, 4) * Math.PI * 2;
    rest.push(packed.x + packed.w / 2 + Math.cos(turn) * r * packed.w * 0.46, top - 28 + Math.sin(turn) * r * 20);
    gate.push(-1);
    bars.forEach((b, g) => into[g].set(seat(b, inside[g] + k), k * 2));
  }
  const crowded = GATES.indexOf(CROWDED);
  return {
    count: gate.length,
    size: PITCH * 0.72,
    at: new Float32Array(start),
    hue: Uint8Array.from(gate, (g) => (g === crowded || g < 0 ? 1 : 0)),
    strength: 1,
    gate: Int8Array.from(gate),
    start: new Float32Array(start),
    rest: new Float32Array(rest),
    from: new Float32Array(rest.slice(-waiting * 2)),
    into,
  };
};

const arriveAll = (c: Crowd, t: number) => {
  for (let i = 0; i < c.count; i++) {
    const k = smooth(clamp01((t - beat(i, 5) * 0.55) / 0.45));
    // Across first, then down through the gate.
    const across = smooth(clamp01(k * 1.6));
    c.at[i * 2] = c.start[i * 2] + (c.rest[i * 2] - c.start[i * 2]) * across;
    c.at[i * 2 + 1] = c.start[i * 2 + 1] + (c.rest[i * 2 + 1] - c.start[i * 2 + 1]) * k * k;
  }
};

// The ones waiting go over to the picked gate: in, or turned back at it.
const send = (c: Crowd, to: number, refused: boolean, t: number) => {
  const waiting = c.from.length / 2;
  const first = c.count - waiting;
  for (let k = 0; k < waiting; k++) {
    const i = first + k;
    const s = clamp01((t - beat(k, 6) * 0.35) / 0.65);
    const [fx, fy] = [c.from[k * 2], c.from[k * 2 + 1]];
    const [gx, gy] = [c.into[to][k * 2], c.into[to][k * 2 + 1]];
    if (refused) {
      const [hx, hy] = [c.rest[i * 2], c.rest[i * 2 + 1]];
      const home = smooth(clamp01(s * 2));
      const out = Math.sin(Math.PI * s) ** 2 * 0.8;
      const x = fx + (hx - fx) * home;
      const y = fy + (hy - fy) * home;
      c.at[i * 2] = x + (gx - x) * out;
      c.at[i * 2 + 1] = y - out * 12;
      c.hue[i] = 1;
    } else {
      const m = smooth(s);
      c.at[i * 2] = fx + (gx - fx) * smooth(clamp01(s * 1.35));
      c.at[i * 2 + 1] = fy + (gy - fy) * m * m * m - Math.sin(Math.PI * s) * 16 * (1 - m);
      c.hue[i] = m > 0.9 ? 0 : 1;
    }
  }
};

// SafeFlow's safety rule, to try: one gate is nearly full, and the visitor
// chooses where its crowd goes. The gates are the project's own demo data.
const Reroute = () => {
  const [to, setTo] = useState<Gate | null>(null);
  const result = to && project(CROWDED, to);
  const refused = !!result && "refused" in result;

  // What has happened so far, so a resize rebuilds the crowd as it stands.
  const now = useRef<{ arrived: boolean; to: Gate | null }>({ arrived: false, to: null });
  const settle = useCallback((c: Crowd) => {
    const { arrived, to: gate } = now.current;
    if (arrived) arriveAll(c, 1);
    if (gate) send(c, GATES.indexOf(gate), !!gate.constraint, 1);
  }, []);
  const make = useCallback(
    (el: HTMLElement) => {
      const crowd = build(el);
      settle(crowd);
      return crowd;
    },
    [settle],
  );
  const { box, canvas, ready, play } = useDots(make);
  const arrive = useCallback(() => {
    now.current.arrived = true;
    play((c, t) => {
      arriveAll(c, t);
    }, ARRIVE_MS);
  }, [play]);
  useArrival(box, ready, arrive);
  const pick = (g: Gate) => {
    if (g === to) return;
    setTo(g);
    now.current = { arrived: true, to: g };
    let off = false;
    play((c, t) => {
      if (!off) {
        // Everyone else takes their place; the ones waiting leave from where they are.
        off = true;
        c.from.set(c.at.subarray(c.at.length - c.from.length));
        c.at.set(c.rest.subarray(0, c.at.length - c.from.length));
      }
      send(c, GATES.indexOf(g), !!g.constraint, t);
    }, MOVE_MS);
  };

  return (
    <TryPanel
      title={`Gate C is ${full(CROWDED)}% full. Where should the crowd go?`}
      file="main.py"
      href="https://github.com/RohanMukka/SafeFlow/blob/843e2d4fdf10aaf857a972b7f4b9eb701eee086f/server/main.py#L379"
    >
      <div ref={box} data-act={!to ? "arrive" : !refused ? "safe" : to.constraint === "VIP only" ? "doorman" : "closed"} className="relative mt-4 pt-[72px]">
        <canvas ref={canvas} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />
        <div className="grid items-start grid-cols-4 gap-2.5 md:gap-3">
          {GATES.map((g) => {
            const crowded = g === CROWDED;
            const picked = g === to;
            const inside = (
              <>
                <span data-gate className="block h-28 rounded-xl bg-primary-text/10" />
                <span className="block mt-2 text-sm font-semibold text-primary-text">Gate {g.id}</span>
                <span className="block text-xs text-primary-secondary">{g.side}</span>
                <span className="block text-xs text-primary-secondary tabular-nums">{full(g)}%</span>
              </>
            );
            return crowded ? (
              <div key={g.id} className="text-center">{inside}</div>
            ) : (
              <button
                key={g.id}
                type="button"
                aria-pressed={picked}
                aria-label={`Send the crowd to Gate ${g.id}, ${g.side}, ${full(g)}% full`}
                onClick={() => pick(g)}
                className={`text-center rounded-xl outline-offset-4 outline-2 transition-[outline-color] duration-300 ${picked ? "outline-primary-text" : "outline-transparent hover:outline-primary-text/30"}`}
              >
                {inside}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-6 min-h-[6rem]" aria-live="polite">
        {!to ? (
          <p className="text-[15px] leading-relaxed text-primary-secondary">Pick a gate. The rule answers before anyone is sent.</p>
        ) : refused ? (
          <>
            <p className="flex items-center gap-3 font-display font-bold text-3xl md:text-4xl tracking-[-0.04em] text-accent">
              <Ban size={28} aria-hidden="true" /> Refused
            </p>
            <p className="mt-2 text-sm leading-relaxed text-primary-secondary">
              Gate {to.id} is {result.refused}. The agent can ask, but the server won&rsquo;t send anyone there.
            </p>
          </>
        ) : (
          result && !("refused" in result) && (
            <>
              <p className="font-display font-bold text-3xl md:text-4xl tracking-[-0.04em] text-primary-text">{result.safe ? "Safe" : "Too tight"}</p>
              <p className="mt-2 text-sm leading-relaxed text-primary-secondary tabular-nums">
                Room for {result.room.toLocaleString("en-US")} more. At {result.inflow} fans a minute, Gate {to.id} fills in {result.minutes} minutes.
              </p>
            </>
          )
        )}
      </div>
    </TryPanel>
  );
};

export default Reroute;
