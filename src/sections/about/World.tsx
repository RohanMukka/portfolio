import React, { useEffect, useRef } from "react";
import { currentTheme } from "../../lib/theme";
import { motionPaused, onMotionPaused } from "../../lib/motion";
import { stageState } from "../../stage/store";
import { wakeRunner } from "../../runner/director";
import { world } from "../../runner/world";
import { makeWorld, PLACES, SEA, type World as Planet } from "./planet";

// The world beside About's steps. The scroll turns it, so the place of the
// step being read is on top, and Runner runs to stay there. It can be dragged
// round too, and turns back when let go. It draws only while it moves.

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** His height, in radii of the world. */
const TALL = 0.77;
/** The canvas goes on under the box, for the clouds beneath. */
const BELOW = 1.12;

const World = ({ steps }: { steps: React.RefObject<(HTMLElement | null)[]> }) => {
  const frame = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = frame.current;
    const grip = ball.current;
    if (!box || !grip) return;
    let planet: Planet | null = null;
    let over = false;
    let asked = 0;
    let before = 0;
    let seen = false;
    let turn = -1;
    let radius = 200;
    let centre = { x: 0, y: 0 };
    // By hand: how far it has been turned on top of the scroll, and how fast.
    const hand = { turn: 0, speed: 0, held: false, x: 0, at: 0 };

    /** Where the scroll has it: held at each step, and round to the next between. */
    const wanted = () => {
      const middle = innerHeight * 0.5;
      const at = steps.current.map((el) => {
        const r = el?.getBoundingClientRect();
        return r ? r.top + r.height / 2 : Infinity;
      });
      if (at[0] >= middle) return PLACES[0] - 1.1 * smooth(clamp01((at[0] - middle) / (innerHeight * 0.5)));
      const last = at.length - 1;
      if (at[last] <= middle) return PLACES[last] + 0.7 * smooth(clamp01((middle - at[last]) / innerHeight));
      const i = at.findIndex((y, n) => y <= middle && at[n + 1] > middle);
      const t = clamp01(((middle - at[i]) / (at[i + 1] - at[i]) - 0.24) / 0.52);
      return PLACES[i] + (PLACES[i + 1] - PLACES[i]) * smooth(t);
    };

    const draw = () => planet?.draw(turn + hand.turn, performance.now() * 0.00002);
    const tick = (now: number) => {
      asked = 0;
      if (!planet || !seen || stageState.covered || document.hidden) return;
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      const was = turn + hand.turn;
      const to = wanted();
      turn += (to - turn) * (motionPaused() ? 1 : 1 - Math.exp(-6.5 * dt));
      if (Math.abs(to - turn) < 0.0008) turn = to;
      if (!hand.held) {
        // On for a while, then home the short way.
        hand.speed *= Math.exp(-1.7 * dt);
        hand.turn += hand.speed * dt;
        if (Math.abs(hand.speed) < 0.5) {
          hand.turn -= TAU * Math.round(hand.turn / TAU);
          hand.turn *= Math.exp(-2.2 * dt);
          if (Math.abs(hand.turn) < 0.001) hand.turn = hand.speed = 0;
        }
      }
      const by = turn + hand.turn - was;
      world.speed = dt > 0 && Math.abs(by) < 1.5 ? by / dt : 0;
      const at = (((turn + hand.turn) % TAU) + TAU) % TAU;
      world.at = turn + hand.turn;
      world.wet = at > SEA[0] + 0.05 && at < SEA[1] - 0.05;
      draw();
      wakeRunner();
      if (turn !== to || hand.turn || hand.held) asked = requestAnimationFrame(tick);
      else world.speed = 0;
    };
    const kick = () => {
      if (asked || !planet || !seen) return;
      before = performance.now() - 16;
      asked = requestAnimationFrame(tick);
    };

    const size = () => {
      const width = box.clientWidth;
      const height = box.clientHeight;
      if (!planet || !width || !height) return;
      radius = Math.min(height / 2.92, width / 2.62);
      centre = { x: Math.min(width - radius * 1.42, width * 0.57), y: height / 2 + radius * (TALL / 2 - 0.02) };
      Object.assign(grip.style, { left: `${centre.x - radius}px`, top: `${centre.y - radius}px`, width: `${radius * 2}px`, height: `${radius * 2}px` });
      planet.size(width, height * BELOW, radius, centre.x, centre.y);
      draw();
      kick();
    };

    const watch = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      kick();
    });
    const resize = new ResizeObserver(size);
    const theme = new MutationObserver(() => {
      planet?.theme(currentTheme());
      draw();
    });
    makeWorld(Math.min(1.75, devicePixelRatio || 1), currentTheme()).then(async (made) => {
      await made.ready().catch(() => undefined);
      if (over) return made.dispose();
      planet = made;
      made.canvas.className = "absolute inset-x-0 top-0 w-full pointer-events-none";
      made.canvas.style.height = `${BELOW * 100}%`;
      box.prepend(made.canvas);
      turn = wanted();
      world.top = () => {
        const r = box.getBoundingClientRect();
        return { x: r.left + centre.x, y: r.top + centre.y + made.foot.y * radius, tall: radius * TALL };
      };
      resize.observe(box);
      watch.observe(box);
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      wakeRunner();
    }, (e) => console.error(e)); // no world this visit; the steps say it all

    const onDown = (e: PointerEvent) => {
      if (e.button) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      Object.assign(hand, { held: true, speed: 0, x: e.clientX, at: performance.now() });
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (!hand.held) return;
      const now = performance.now();
      // Dragged to the right, the ground under his feet goes right.
      const by = (hand.x - e.clientX) / radius;
      hand.turn += by;
      hand.speed = 0.7 * hand.speed + 0.3 * Math.min(9, Math.max(-9, by / Math.max(0.008, (now - hand.at) / 1000)));
      hand.x = e.clientX;
      hand.at = now;
      kick();
    };
    const onUp = () => {
      if (performance.now() - hand.at > 90) hand.speed = 0;
      hand.held = false;
      kick();
    };
    grip.addEventListener("pointerdown", onDown);
    grip.addEventListener("pointermove", onMove);
    grip.addEventListener("pointerup", onUp);
    grip.addEventListener("pointercancel", onUp);
    addEventListener("scroll", kick, { passive: true });
    const offMotion = onMotionPaused(kick);
    return () => {
      over = true;
      cancelAnimationFrame(asked);
      world.top = null;
      world.speed = 0;
      watch.disconnect();
      resize.disconnect();
      theme.disconnect();
      removeEventListener("scroll", kick);
      offMotion();
      planet?.canvas.remove();
      planet?.dispose();
    };
  }, [steps]);
  return (
    <div ref={frame} aria-hidden="true" className="absolute inset-0">
      <div ref={ball} data-cursor="Drag" className="absolute rounded-full touch-pan-y cursor-grab active:cursor-grabbing" />
    </div>
  );
};

export default World;
