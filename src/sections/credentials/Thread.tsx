import React, { useEffect, useRef } from "react";
import { motionPaused } from "../../lib/motion";
import { onStageLabels, type ScreenPoint } from "../../stage/store";

// Ties the crystal to the words: a thread of light from the row being read
// (every [data-row] in `list`) to the crystal's nearest corner. It runs only
// between the column and the crystal, so it never crosses a word. Where the
// crystal is comes from the 3D stage after each of its frames, so without a
// stage there is no thread. Decoration only.

/** How far down the screen the row being read is. */
const READING = 0.52;
/** Seconds the thread takes to get most of the way to another row. */
const FOLLOW = 0.16;
const NEAR = 0.4;

/** 0 below `from`, 1 above `to`. */
const rise = (at: number, from: number, to: number) => Math.min(1, Math.max(0, (at - from) / (to - from)));

const Thread = ({ list }: { list: React.RefObject<HTMLElement | null> }) => {
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = svg.current;
    const column = list.current;
    if (!el || !column) return;
    const [path, glow] = el.querySelectorAll("path");
    const [start, end] = el.querySelectorAll("circle");
    const fade = el.querySelector("linearGradient")!;

    let points: ScreenPoint[] = [];
    let visible = 0;
    let hovered: HTMLElement | null = null;
    let row: HTMLElement | null = null;
    let corner = -1;
    // The thread sits on its row and its corner exactly, however fast the page
    // moves; only a change to another one is eased, as what's left of the way
    // from the old to the new.
    const left = { from: 0, x: 0, y: 0 };
    let from = 0;
    let to: ScreenPoint | null = null;
    /** How strong it is. */
    let on = 0;
    let raf = 0;
    let last = 0;

    const middleOf = (r: HTMLElement) => {
      const box = (r.querySelector("[data-row-end]") ?? r).getBoundingClientRect();
      return box.top + box.height / 2;
    };
    const reading = () => {
      if (hovered) return hovered;
      const line = window.innerHeight * READING;
      let best: HTMLElement | null = null;
      let nearest = Infinity;
      for (const r of column.querySelectorAll<HTMLElement>("[data-row]")) {
        const d = Math.abs(middleOf(r) - line);
        if (d < nearest) [best, nearest] = [r, d];
      }
      return best;
    };

    const draw = (at: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (at - last) / 1000 : 0.016);
      last = at;
      const corners = points.slice(0, -1);
      const next = reading();
      if (!corners.length || !next) return;
      const x = column.getBoundingClientRect().right + 14;
      const height = window.innerHeight;
      // Coming out of the dots or going back into them, the crystal has no
      // corners to hold on to.
      const whole = rise(visible, 0.85, 1);
      const changing = !!row && next !== row;
      const before = { from: from + left.from, x: (to?.x ?? 0) + left.x, y: (to?.y ?? 0) + left.y };
      from = middleOf(next);
      if (whole > 0 || !to) {
        // A new row takes the corner nearest to it on the column's side of the
        // crystal, and keeps it until the crystal has turned it away.
        const middle = points[points.length - 1];
        const width = Math.max(...corners.map((p) => p.x)) - Math.min(...corners.map((p) => p.x));
        const old = corner;
        if (changing || corner < 0 || corners[corner].x > middle.x - width * 0.12) {
          let nearest = Infinity;
          corners.forEach((p, i) => {
            const d = Math.hypot((p.x - x) * 0.8, p.y - from);
            if (d < nearest) [corner, nearest] = [i, d];
          });
        }
        to = { ...corners[corner] };
        if (old !== corner) [left.x, left.y] = [before.x - to.x, before.y - to.y];
      }
      if (changing) left.from = before.from - from;
      row = next;
      // Unseen, there is no old place to come from.
      const k = motionPaused() || on < 0.02 ? 1 : 1 - Math.exp(-dt / FOLLOW);
      left.from -= left.from * k;
      left.x -= left.x * k;
      left.y -= left.y * k;

      const y1 = from + left.from;
      const x2 = to.x + left.x;
      const y2 = to.y + left.y;
      // Near the edges of the reading area it's gone at once, not eased away:
      // it must not trail after a row that has left.
      const inside = rise(from, 80, 150) * rise(height - from, 20, 90) * rise(x2, x + 20, x + 60) * whole;
      on = inside === 0 ? 0 : Math.min(inside, on + (motionPaused() ? 1 : dt / 0.25));

      const bend = (x2 - x) * 0.5;
      const d = `M${x} ${y1.toFixed(1)}C${x + bend} ${y1.toFixed(1)} ${(x2 - bend).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      path.setAttribute("d", d);
      glow.setAttribute("d", d);
      fade.setAttribute("x1", String(x));
      fade.setAttribute("x2", x2.toFixed(1));
      start.setAttribute("cx", String(x));
      start.setAttribute("cy", y1.toFixed(1));
      end.setAttribute("cx", x2.toFixed(1));
      end.setAttribute("cy", y2.toFixed(1));
      el.style.opacity = on.toFixed(3);
      el.style.visibility = on > 0.01 ? "visible" : "hidden";
      // On its own only until it has arrived: at rest nothing is drawn.
      if (Math.abs(left.from) + Math.abs(left.x) + Math.abs(left.y) > NEAR || inside - on > 0.01) ask();
      else last = 0;
    };
    const ask = () => {
      raf ||= requestAnimationFrame(draw);
    };

    const offLabels = onStageLabels((set, at, seen) => {
      if (set !== "creds") return;
      points = at;
      visible = seen;
      if (seen > 0 || on) ask();
    });
    const onScroll = () => {
      if (visible > 0 || on) ask();
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      hovered = (e.target as Element).closest<HTMLElement>("[data-row]");
      onScroll();
    };
    const onLeave = () => {
      hovered = null;
      onScroll();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    column.addEventListener("pointerover", onOver);
    column.addEventListener("pointerleave", onLeave);
    return () => {
      offLabels();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      column.removeEventListener("pointerover", onOver);
      column.removeEventListener("pointerleave", onLeave);
    };
  }, [list]);

  return (
    <svg ref={svg} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none hidden lg:block" style={{ opacity: 0, visibility: "hidden" }}>
      <defs>
        <linearGradient id="thread" gradientUnits="userSpaceOnUse" y1="0" y2="0">
          <stop offset="0" stopColor="#ff7a3d" />
          <stop offset="1" stopColor="#e0457b" />
        </linearGradient>
      </defs>
      <path fill="none" stroke="url(#thread)" strokeWidth="1.5" />
      <path fill="none" stroke="url(#thread)" strokeWidth="7" strokeOpacity="0.16" strokeLinecap="round" />
      <circle r="3.5" fill="#ff7a3d" />
      <circle r="9" fill="none" stroke="#e0457b" strokeWidth="2" />
    </svg>
  );
};

export default Thread;
