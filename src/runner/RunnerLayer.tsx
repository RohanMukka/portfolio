import React, { useEffect, useRef, useState } from "react";
import { INTRO_OPEN } from "../sections/hero/HeroIntro";
import { isSoftwareRendering } from "../lib/rendering";
import { LG } from "../lib/breakpoints";
import { useMotionPaused } from "../lib/motion";
import { useMedia } from "../lib/useMedia";
import { stageState } from "../stage/store";
import { tellRunner } from "./events";

// Where Runner lives: a fixed layer over the page and under the top menu.
// Nothing of his loads until the hero's intro has finished and the browser
// has time to spare, and nothing at all without a graphics card (the footer
// keeps its own still picture of him).
const scenes = import.meta.glob<{ default: import("./director").Scene }>("./scenes/*.ts");
// The ways from one section to the next, if there are any.
const travels = import.meta.glob<{ default: import("./director").Travel }>("./travel.ts");
/** Later than this after the intro, he'd be walking in on someone reading. */
const LATE_MS = 6000;

const RunnerLayer = () => {
  const layer = useRef<HTMLDivElement>(null);
  const [here, setHere] = useState(false);
  const paused = useMotionPaused();
  const wide = useMedia(`(min-width: ${LG}px)`);
  useEffect(() => {
    const el = layer.current;
    if (!el || isSoftwareRendering() || !Object.keys(scenes).length) return;
    let stop = () => {};
    let gone = false;
    let timer = 0;

    const begin = async () => {
      const [{ startRunner, registerScene, onlyScene }, { loadModel }, [travel], ...found] = await Promise.all([
        import("./director"),
        import("./model"),
        Promise.all(Object.values(travels).map((load) => load())),
        ...Object.values(scenes).map((load) => load()),
      ]);
      await loadModel();
      if (gone) return;
      const late = performance.now() - stageState.openedAt - INTRO_OPEN.duration * 1000 > LATE_MS;
      const offs = found.map((m) => m.default).filter((s) => s.id !== "hero" || !late || onlyScene() === "hero").map(registerScene);
      const end = startRunner(el, travel?.default);
      setHere(true);
      stop = () => {
        end();
        offs.forEach((off) => off());
      };
    };
    const wait = () => {
      const open = stageState.openedAt;
      if (!open || performance.now() - open < INTRO_OPEN.duration * 1000) {
        timer = window.setTimeout(wait, 250);
        return;
      }
      const go = () => !gone && begin().catch((e) => console.error(e));
      if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 2000 });
      else go();
    };
    wait();
    return () => {
      gone = true;
      clearTimeout(timer);
      stop();
    };
  }, []);
  return (
    <>
      {/* Seen only when the keyboard gets to it, like the skip link before it. */}
      {here && wide && !paused && (
        <button
          type="button"
          data-play
          className="skip-link"
          // Out of the way while the keys are his; back when they aren't.
          onClick={(e) => {
            e.currentTarget.style.transform = "translateY(-200%)";
            tellRunner("play");
          }}
          onKeyDown={(e) => e.key === "Escape" && (e.currentTarget.style.transform = "")}
          onBlur={(e) => (e.currentTarget.style.transform = "")}
        >
          Play with Runner: arrow keys to run and jump, Escape to stop
        </button>
      )}
      <div ref={layer} data-runner aria-hidden="true" className="fixed inset-0 z-40 overflow-hidden pointer-events-none" />
    </>
  );
};

export default RunnerLayer;
