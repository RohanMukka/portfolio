import React, { useEffect, useRef, useState } from "react";
import Background from "../components/Background";
import { isSoftwareRendering } from "../lib/rendering";
import { PHONE } from "../lib/breakpoints";
import { currentTheme } from "../lib/theme";
import type { Stage as StageApi } from "./scene";
import { runnerAt } from "../runner/events";
import { wakeStage } from "./store";

export const loadStage = () => import("./scene");

// Fixed WebGL canvas behind the whole page (see scene.ts). Without WebGL the
// page keeps its CSS background instead.
const WebGLStage = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stage: StageApi | null = null;
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    loadStage()
      .then(({ createStage }) => {
        if (cancelled) return;
        try {
          stage = createStage(canvas, {
            theme: currentTheme(),
            mobile: window.matchMedia(PHONE).matches,
          });
        } catch {
          setFailed(true);
          return;
        }
        const s = stage;

        const resize = () => s.resize(window.innerWidth, window.innerHeight);
        resize();
        window.addEventListener("resize", resize);
        cleanups.push(() => window.removeEventListener("resize", resize));

        const themeWatch = new MutationObserver(() => s.setTheme(currentTheme()));
        themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
        cleanups.push(() => themeWatch.disconnect());

        // The stage only draws while something changes (src/stage/clock.ts);
        // scrolling moves its camera, so every scroll wakes it. A wheel turn
        // wakes it at once, so its first frame comes with the scroll's first
        // step rather than a frame after it.
        const onScroll = () => wakeStage("scroll");
        const onWheel = () => wakeStage("wheel");
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("wheel", onWheel, { passive: true });
        cleanups.push(() => {
          window.removeEventListener("scroll", onScroll);
          window.removeEventListener("wheel", onWheel);
        });

        const onMove = (e: PointerEvent) => {
          if (e.pointerType === "touch") return;
          s.setPointer({ x: (e.clientX / window.innerWidth) * 2 - 1, y: -((e.clientY / window.innerHeight) * 2 - 1) });
        };
        const onOut = (e: PointerEvent) => {
          if (!e.relatedTarget) s.setPointer(null);
        };
        // Holding the mouse button down strengthens the pointer's pull.
        const onDown = (e: PointerEvent) => {
          if (e.pointerType === "mouse" && e.button === 0 && !runnerAt(e.clientX, e.clientY)) s.setPress(true);
        };
        const onUp = () => s.setPress(false);
        window.addEventListener("pointermove", onMove, { passive: true });
        document.addEventListener("pointerout", onOut);
        window.addEventListener("pointerdown", onDown, { passive: true });
        window.addEventListener("pointerup", onUp, { passive: true });
        window.addEventListener("blur", onUp);
        cleanups.push(() => {
          window.removeEventListener("pointermove", onMove);
          document.removeEventListener("pointerout", onOut);
          window.removeEventListener("pointerdown", onDown);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("blur", onUp);
        });

        s.start();
        // Fade the canvas in once it has something on it, not while its
        // shaders are still compiling.
        s.firstFrame.then(() => {
          if (!cancelled) setReady(true);
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
      stage?.dispose();
    };
  }, []);

  if (failed) return <Background />;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 -z-50 w-full h-full pointer-events-none transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
    />
  );
};

// In lite mode (no graphics card) the 3D stage gives way to its soft glows
// painted once, which cost nothing to scroll past.
const Stage = () =>
  isSoftwareRendering() ? (
    <div className="lite-backdrop fixed inset-0 -z-50 pointer-events-none" aria-hidden="true" />
  ) : (
    <WebGLStage />
  );

export default Stage;
