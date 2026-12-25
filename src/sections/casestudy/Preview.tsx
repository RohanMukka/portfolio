import React, { useEffect, useRef } from "react";
import { caseStudies } from "../../data/caseStudies";
import { diagrams } from "../../data/diagrams";
import { motionPaused, onMotionPaused } from "../../lib/motion";
import { currentTheme } from "../../lib/theme";
import { createClock } from "../../stage/clock";
import { stageState } from "../../stage/store";
import { paint } from "./paint";
import { HALF_W, layOut, TALL, type Kind } from "./system";
import { eyeOf, fitted } from "./view";
import { walks } from "./walks";

// A project's system in Work's list: the same small world as its case study,
// seen whole and from higher up, its rows closer together and only the
// parts' names on it, so they stay readable. The blocks come up one after
// another, then light up in turn, the way the data goes, with what each one
// uses in the corner; after the last it rests, as the stage does
// (stage/clock.ts). Pointing at a block lights that one.

const ROW = 3.15;
const COL = 4;
/** For the projects without a case study. */
const KINDS: Record<string, Record<string, Kind>> = {
  "Polarization Detection": { data: "docs", mbert: "mind", mt5: "mind", lora: "words", llm: "screen", best: "bars" },
  "Spend Smart": { budget: "bars", card: "queue", month: "gate", score: "docs", ui: "screen", auth: "store" },
};
const EACH_S = 0.07;
const RISE_S = 0.6;
/** How long each block is lit on the way through. */
const STOP_S = 0.95;
/** Up, a little past, and down into place. */
const settle = (k: number) => (k >= 1 ? 1 : k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);

const Preview = ({ title }: { title: string }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const sub = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const walk = walks[caseStudies[title]?.slug];
    const system = layOut(diagrams[title], walk?.kinds ?? KINDS[title] ?? {}, ROW, COL);
    // The walk's way, each stop's company after it, then whoever is left.
    const ids = new Set([...(walk?.stops.flatMap((stop) => [stop.at, ...(stop.with ?? [])]) ?? []), ...system.parts.map((p) => p.id)]);
    const way = [...ids].map((id) => system.parts.findIndex((p) => p.id === id));
    const lit = system.parts.map(() => 0);
    let toured = 0;
    let named = -1;
    const none = system.roads.map(() => 0);
    const order = system.parts.map((p) => p.x / 3 + p.z);
    const turn = [...order].sort((a, b) => a - b);
    let width = 0;
    let height = 0;
    let age = 0;
    let time = 0;
    let seen = false;
    let near = false; // enough of it on screen to be looked at
    const pointer = { x: 0, y: 0, nowX: 0, nowY: 0, over: false };

    const clock = createClock(
      (dt, simDt) => {
        if (!seen || !width) return null;
        const still = motionPaused();
        const whole = system.parts.length * EACH_S + RISE_S;
        age = still ? whole : Math.min(whole, age + dt);
        time += simDt;
        const k = still ? 1 : 1 - Math.exp(-5 * dt);
        pointer.nowX += (pointer.x - pointer.nowX) * k;
        pointer.nowY += (pointer.y - pointer.nowY) * k;
        const built = system.parts.map((_, i) => settle((age - turn.indexOf(order[i]) * EACH_S) / RISE_S));
        const room = { x: width * 0.95, y: height * 0.9 };
        const view = fitted(system.parts, { ...system.middle, dist: 90, yaw: 0.16, pitch: 0.72, ox: 0.5, oy: 0.5, lens: 7 }, width, height, room);
        const ratio = el.width / width;
        c.setTransform(ratio, 0, 0, ratio, 0, 0);
        c.clearRect(0, 0, width, height);
        const eye = eyeOf({ ...view, yaw: view.yaw + pointer.nowX * 0.12, pitch: view.pitch + pointer.nowY * 0.05 }, width, height);

        // The one pointed at, or the next on the way.
        let on = -1;
        if (pointer.over) {
          let best = 1;
          system.parts.forEach((part, i) => {
            const p = eye(part.x, TALL, part.z);
            const off = Math.hypot(((pointer.x + 1) / 2) * width - p.x, (((pointer.y + 1) / 2) * height - p.y) * 1.6) / (p.s * HALF_W);
            if (off < best) [best, on] = [off, i];
          });
        }
        if (near && age >= whole) toured = Math.min(way.length * STOP_S, toured + dt);
        if (on < 0 && age >= whole) on = way[still ? 0 : Math.min(way.length - 1, Math.floor(toured / STOP_S))];
        let changing = false;
        lit.forEach((was, i) => {
          const to = i === on ? 1 : 0;
          lit[i] = Math.abs(to - was) < 0.01 ? to : was + (to - was) * (still ? 1 : 1 - Math.exp(-9 * dt));
          if (lit[i] !== to) changing = true;
        });
        if (on >= 0 && on !== named) {
          named = on;
          label.current!.textContent = system.parts[on].label;
          sub.current!.textContent = system.parts[on].sub ?? "";
        }
        paint(c, { system, eye, theme: currentTheme(), width, height, built, lit, roadLit: none, time, names: true });
        return changing || (near && toured < way.length * STOP_S) || Math.abs(pointer.x - pointer.nowX) + Math.abs(pointer.y - pointer.nowY) > 0.004;
      },
      { paused: motionPaused, covered: () => stageState.covered },
    );
    const size = new ResizeObserver(() => {
      const box = el.getBoundingClientRect();
      [width, height] = [box.width, box.height];
      const ratio = Math.min(2, devicePixelRatio || 1);
      el.width = Math.round(width * ratio);
      el.height = Math.round(height * ratio);
      clock.wake("resize");
    });
    size.observe(el);
    const watch = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      near = entry.intersectionRatio >= 0.6;
      if (seen) clock.wake("seen");
    }, { threshold: [0, 0.6] });
    watch.observe(el);
    const look = new MutationObserver(() => clock.wake("theme"));
    look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const off = onMotionPaused(() => clock.wake("motion"));
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || motionPaused()) return;
      const box = el.getBoundingClientRect();
      pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
      pointer.y = ((e.clientY - box.top) / box.height) * 2 - 1;
      pointer.over = true;
      clock.wake("pointer");
    };
    const onLeave = () => {
      pointer.x = pointer.y = 0;
      pointer.over = false;
      clock.wake("pointer");
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    let gone = false;
    document.fonts.ready.then(() => !gone && clock.wake("fonts"));
    return () => {
      gone = true;
      clock.stop();
      size.disconnect();
      watch.disconnect();
      look.disconnect();
      off();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [title]);
  return (
    <div className="relative w-full h-full">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`How ${title} is built: ${diagrams[title].nodes.map((n) => (n.sub ? `${n.label} (${n.sub})` : n.label)).join(", ")}`}
        className="block w-full h-full"
      />
      <p aria-hidden="true" className="absolute left-4 top-3 pointer-events-none text-base leading-snug font-semibold text-primary-text">
        <span ref={label} />
        <span ref={sub} className="block text-sm font-normal text-primary-secondary" />
      </p>
    </div>
  );
};

export default Preview;
