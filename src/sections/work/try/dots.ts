import { createContext, useCallback, useContext, useEffect, useRef, useState, type RefObject } from "react";
import { motionPaused } from "../../../lib/motion";
import { useTheme } from "../../../lib/theme";
import { stageState } from "../../../stage/store";

// Dots that act out what a project does, on a 2D canvas in its panel:
// ReviewGuard's reviews rain (ReviewChart), NexusRAG's pages give up a
// passage (Pages), SafeFlow's crowd fills the gates (Reroute).
// Everything draws only while dots move.

/** Whether a panel's pinned scene is the one being read;
    null in the page's normal flow. */
export const SceneContext = createContext<{ live: boolean } | null>(null);

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (t: number) => t * t * (3 - 2 * t);
/** A steady random per dot, so each one keeps its own beat. */
export const beat = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export type DotScene = {
  count: number;
  /** A dot's side, in CSS pixels. */
  size: number;
  /** Where each dot is now (x, y), and its colour: 0 blue, 1 orange. */
  at: Float32Array;
  hue: Uint8Array;
  /** How strong the blue ones are. */
  strength: number;
};

const dotColours = () => {
  const style = getComputedStyle(document.documentElement);
  return [style.getPropertyValue("--dot-genuine"), style.getPropertyValue("--dot-fake")];
};

export const paint = (ctx: CanvasRenderingContext2D, scene: DotScene) => {
  dotColours().forEach((colour, hue) => {
    ctx.fillStyle = colour;
    ctx.globalAlpha = hue ? 1 : scene.strength;
    for (let i = 0; i < scene.count; i++) {
      if (scene.hue[i] !== hue) continue;
      ctx.fillRect(scene.at[i * 2] - scene.size / 2, scene.at[i * 2 + 1] - scene.size / 2, scene.size, scene.size);
    }
  });
  ctx.globalAlpha = 1;
};

/** Calls `arrive` once: when the element is properly on screen and, in a
    pinned scene, when that scene is the one being read. */
export const useArrival = (ref: RefObject<HTMLElement | null>, ready: boolean, arrive: () => void) => {
  const live = useContext(SceneContext)?.live ?? true;
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready || !live || done.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || done.current) return;
        done.current = true;
        watch.disconnect();
        arrive();
      },
      { threshold: 0.6 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, ready, live, arrive]);
};

/** True from when the element is within a couple of screens: time to load
    what it needs. */
export const useNear = (ref: RefObject<HTMLElement | null>) => {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "150% 0px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, near]);
  return near;
};

/** A canvas of dots filling `box`. `make` builds the scene for a size, as it
    stands now; `play` runs a step from 0 to 1 over `ms`. */
export const useDots = <S extends DotScene>(make: (box: HTMLElement) => S) => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<S | null>(null);
  const raf = useRef(0);
  const [ready, setReady] = useState(false);
  const theme = useTheme();

  const draw = useCallback(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !scene.current || !box.current) return;
    const ratio = el.width / Math.max(1, box.current.clientWidth);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    paint(ctx, scene.current);
  }, []);

  const play = useCallback(
    (step: (scene: S, t: number) => void, ms: number) => {
      cancelAnimationFrame(raf.current);
      const start = performance.now();
      const tick = (now: number) => {
        if (!scene.current) return;
        // Nobody sees them move behind an open case study.
        const t = motionPaused() || stageState.covered ? 1 : clamp01((now - start) / ms);
        step(scene.current, t);
        draw();
        if (t < 1) raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    },
    [draw],
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      if (!el.clientWidth || !canvas.current) return;
      cancelAnimationFrame(raf.current);
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.current.width = Math.round(el.clientWidth * ratio);
      canvas.current.height = Math.round(el.clientHeight * ratio);
      scene.current = make(el);
      draw();
      setReady(true);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, [make, draw]);

  useEffect(draw, [draw, theme]);

  return { box, canvas, ready, play };
};
