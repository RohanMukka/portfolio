import React, { useEffect, useRef, useState } from "react";
import { INTRO_OPEN } from "../sections/hero/HeroIntro";
import { isSoftwareRendering } from "../lib/rendering";
import { LG } from "../lib/breakpoints";
import { useMotionPaused } from "../lib/motion";
import { useMedia } from "../lib/useMedia";
import { stageState } from "../stage/store";
import { tellRunner } from "./events";

// Where Runner lives: a fixed layer over the page and under the top menu.
// His files come in while the hero opens and he's made as the name comes
// together; nothing of his loads without a graphics card (the footer keeps
// its own still picture of him).
const scenes = import.meta.glob<{ default: import("./director").Scene }>("./scenes/*.ts");
// The ways from one section to the next, if there are any.
const travels = import.meta.glob<{ default: import("./director").Travel }>("./travel.ts");
/** Later than this after the intro, he'd be walking in on someone reading. */
const LATE_MS = 6000;
/** After the hero opens: his files, then making him, which would hold up the
    points while they still fly. */
const FETCH_MS = 300;
const MAKE_MS = 1900;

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

    const fetchHim = () =>
      Promise.all([
        import("./director"),
        Promise.all(Object.values(travels).map((load) => load())),
        Promise.all(Object.values(scenes).map((load) => load())),
        import("./model").then(({ loadModel }) => loadModel()),
        import("./figure"),
      ]);
    const begin = ([{ startRunner, registerScene, onlyScene }, [travel], found]: Awaited<ReturnType<typeof fetchHim>>) => {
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
    const after = (ms: number) => new Promise<void>((done) => (timer = window.setTimeout(done, Math.max(0, stageState.openedAt + ms - performance.now()))));
    const wait = () => {
      if (!stageState.openedAt) {
        timer = window.setTimeout(wait, 100);
        return;
      }
      after(FETCH_MS)
        .then(async () => {
          const files = fetchHim();
          files.catch(() => {}); // told below
          await after(MAKE_MS);
          begin(await files);
        })
        .catch((e) => console.error(e));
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
