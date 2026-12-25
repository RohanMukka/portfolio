import React, { useEffect, useRef } from "react";
import type { MotionValue } from "framer-motion";
import { currentTheme } from "../../lib/theme";
import { motionPaused, onMotionPaused } from "../../lib/motion";
import { stageState } from "../../stage/store";
import { wakeRunner } from "../../runner/director";
import { dipAt, FLOORS, heightOf, RADIUS, tower, towerPoint } from "./place";
import { EDGE, makeTower, type Built } from "./floors";

// The tower beside the Skills sentence. A floor comes in with each layer the
// sentence reaches, and each tool's thing pops up on it as its word lights.
// Pointing at a word makes its thing hop, and pointing at a thing names it.
// It draws only while something moves.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Top to bottom, each with the tools from the sentence that stand on it.
const NAMES = [
  ["Interfaces", "React · Next.js · TypeScript"],
  ["Services", "FastAPI · Node.js · Kafka · SQL"],
  ["Infrastructure", "Docker · K8s · AWS · GCP"],
  ["Models", "PyTorch · TensorFlow · NLP"],
];

type Spring = { is: number; v: number };
/** Moves it on toward `to`; true while it's still going. */
const spring = (s: Spring, to: number, stiff: number, damp: number, dt: number) => {
  for (let left = dt; left > 1e-6; left -= 1 / 240) {
    const step = Math.min(left, 1 / 240);
    s.v += (stiff * (to - s.is) - damp * s.v) * step;
    s.is += s.v * step;
  }
  if (Math.abs(to - s.is) + Math.abs(s.v) / 20 > 0.002) return true;
  s.is = to;
  s.v = 0;
  return false;
};

/** `progress`: how far the pinned scene has scrolled; `litAt`: where in it a tool's word lights up. */
const Tower = ({ progress, litAt }: { progress: MotionValue<number>; litAt: (tool: string) => number }) => {
  const frame = useRef<HTMLDivElement>(null);
  const names = useRef<(HTMLParagraphElement | null)[]>([]);
  const tag = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    let built: Built | null = null;
    let over = false;
    let asked = 0;
    let before = 0;
    let seen = false;
    let here = 0; // when it was first there, and how long ago that is
    let age = 0;
    let view = { x: 0, y: 0, unit: 100 };
    let out: Spring[] = [];
    let hop: Spring[] = [];
    let lit: number[] = [];
    let pointed: string | null = null;

    const draw = () => {
      if (!built) return;
      const now = progress.get();
      const floors = stageState.layerAt.map((at, i) => smooth(at - 0.07, at + 0.02, now) * smooth(i * 0.12, i * 0.12 + 0.6, age));
      built.draw(floors, out.map((s) => s.is), hop.map((s) => s.is));
      const r = box.getBoundingClientRect();
      names.current.forEach((el, i) => {
        if (!el) return;
        const z = RADIUS + 0.05;
        const p = towerPoint(0, heightOf(i) - dipAt(i, Math.PI / 2, z) - EDGE * 0.44, z);
        const lean = Math.atan2(dipAt(i, 0, 1) - dipAt(i, Math.PI, 1), 2);
        el.style.transform = `translate(-50%, -50%) translate(${(p.x - r.left).toFixed(1)}px, ${(p.y - r.top).toFixed(1)}px) rotate(${lean.toFixed(4)}rad)`;
        el.style.opacity = smooth(0.75, 1, floors[i]).toFixed(2);
      });
      if (pointed && tag.current) {
        const p = built.over(pointed);
        tag.current.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${(p.y - 8).toFixed(1)}px)`;
      }
    };
    const tick = (time: number) => {
      asked = 0;
      if (!built || !seen || stageState.covered || document.hidden) return;
      const dt = Math.min(0.05, (time - before) / 1000);
      before = time;
      const now = progress.get();
      // Made late, with the visitor already here, its floors still come in.
      age = motionPaused() ? 9 : (time - here) / 1000;
      let moving = age < 1;
      lit.forEach((at, i) => {
        const to = now >= at && age > 0.5 ? 1 : 0;
        if (motionPaused()) {
          out[i].is = to;
          out[i].v = hop[i].is = hop[i].v = 0;
          return;
        }
        // Up with a bounce, away without one.
        moving = spring(out[i], to, to ? 260 : 420, to ? 15 : 40, dt) || moving;
        moving = spring(hop[i], 0, 300, 12, dt) || moving;
      });
      draw();
      wakeRunner();
      if (moving) kick(true);
    };
    const kick = (on = false) => {
      if (asked || !built || !seen) return;
      if (!on) before = performance.now() - 16;
      asked = requestAnimationFrame(tick);
    };

    const size = () => {
      const width = box.clientWidth;
      const height = box.clientHeight;
      if (!width || !height) return;
      // Clear of the top menu, which its highest thing would touch.
      const top = 84;
      const unit = Math.min((height - top) * 0.143, width / 4.5);
      view = { x: width / 2, y: top + (height - top) * 0.5 + unit * 0.2, unit };
      // Its box holds still at the top of the window.
      stageState.tower = { ...view, x: box.getBoundingClientRect().left + view.x };
      if (!built) return;
      built.size(width, height, unit, view.x, view.y);
      kick();
    };
    const nudge = (tool: string | null) => {
      const i = tool ? built!.tools.indexOf(tool) : -1;
      if (i < 0 || out[i].is < 0.9 || motionPaused()) return;
      hop[i].v = Math.max(hop[i].v, 4.2);
      kick();
    };

    const watch = new IntersectionObserver((entries) => {
      seen = entries[entries.length - 1].isIntersecting;
      if (seen) here ||= performance.now();
      kick();
    });
    const resize = new ResizeObserver(size);
    const theme = new MutationObserver(() => {
      built?.theme(currentTheme());
      kick();
    });
    const offs = [progress.on("change", () => kick()), onMotionPaused(() => kick())];
    size();
    makeTower(Math.min(1.75, devicePixelRatio || 1), currentTheme()).then(async (made) => {
      await made.ready().catch(() => undefined);
      if (over) return made.dispose();
      built = made;
      lit = made.tools.map(litAt);
      out = lit.map(() => ({ is: 0, v: 0 }));
      hop = lit.map(() => ({ is: 0, v: 0 }));
      made.canvas.className = "absolute inset-0 w-full h-full";
      box.prepend(made.canvas);
      tower.view = () => {
        const r = box.getBoundingClientRect();
        return { x: r.left + view.x, y: r.top + view.y, unit: view.unit };
      };
      tower.wake = () => kick();
      resize.observe(box);
      watch.observe(box);
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }).catch((e) => {
      console.error(e);
      stageState.tower = null; // no tower this visit; the points make a stack of their own
    });

    // A word of the sentence.
    const onOver = (e: PointerEvent) => {
      const word = (e.target as Element).closest?.<HTMLElement>("#skills [data-tool]");
      if (built && word) nudge(word.dataset.tool!);
    };
    // A thing on a floor.
    const point = (tool: string | null) => {
      if (tool === pointed) return;
      pointed = tool;
      if (tag.current) {
        tag.current.style.opacity = tool ? "1" : "0";
        if (tool) tag.current.textContent = tool;
      }
      nudge(tool);
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (!built || e.pointerType === "touch") return;
      const r = box.getBoundingClientRect();
      point(built.pick(e.clientX - r.left, e.clientY - r.top));
    };
    const onLeave = () => point(null);
    document.addEventListener("pointerover", onOver);
    box.addEventListener("pointermove", onMove);
    box.addEventListener("pointerleave", onLeave);
    return () => {
      over = true;
      cancelAnimationFrame(asked);
      offs.forEach((off) => off());
      document.removeEventListener("pointerover", onOver);
      box.removeEventListener("pointermove", onMove);
      box.removeEventListener("pointerleave", onLeave);
      watch.disconnect();
      resize.disconnect();
      theme.disconnect();
      tower.view = null;
      tower.wake = () => {};
      stageState.tower = null;
      built?.canvas.remove();
      built?.dispose();
    };
  }, [progress, litAt]);

  return (
    <div ref={frame} data-tower className="absolute inset-0" aria-hidden="true">
      {NAMES.slice(0, FLOORS).map(([name, tools], i) => (
        <p
          key={name}
          ref={(el) => {
            names.current[i] = el;
          }}
          className="absolute left-0 top-0 whitespace-nowrap pointer-events-none text-xs font-semibold text-[#f6f2ff] opacity-0"
        >
          {name} <span className="ml-1.5 font-normal text-[#c9c3ec]">{tools}</span>
        </p>
      ))}
      <p ref={tag} className="absolute left-0 top-0 px-2 py-0.5 rounded-md bg-background text-primary-text text-xs font-semibold whitespace-nowrap pointer-events-none opacity-0" />
    </div>
  );
};

export default Tower;
