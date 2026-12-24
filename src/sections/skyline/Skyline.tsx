import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { Stage } from "./Scene";
import { onTold } from "../../runner/events";

const Scene = lazy(() => import("./Scene"));
const Play = lazy(() => import("./Play"));

// Room for the footer's city. It's built out of sight, a little at a time: once
// the hero's Runner is there and the page has stood still a while, or when the
// visitor gets to Credentials.
const QUIET_MS = 1500;
// The picture is decoration, so assistive tech meets only the game's buttons
// (Play.tsx), which come once Runner is there to play.
const Skyline = () => {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>({ game: null, makeMap: null, where: () => ({ x: 0, y: 0 }), onPhoto: () => {}, wake: () => {}, dare: () => {}, onFrame: () => {} });
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "900px 0px" });
    for (const at of [el, document.getElementById("credentials")]) if (at) watch.observe(at);
    let timer = 0;
    const wait = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => setNear(true), QUIET_MS);
    };
    const off = onTold((event) => {
      if (event !== "here") return;
      wait();
      addEventListener("scroll", wait, { passive: true });
    });
    return () => {
      clearTimeout(timer);
      removeEventListener("scroll", wait);
      watch.disconnect();
      off();
    };
  }, []);
  return (
    <div ref={box} data-skyline className="relative z-10 mt-10 h-[min(38vh,300px)] md:h-[clamp(380px,62vh,600px)]">
      <div aria-hidden="true" data-cursor-hint={playing ? undefined : "Pick a letter"} className="absolute inset-0 touch-manipulation">
        {near && (
          <Suspense fallback={null}>
            <Scene stage={stage} onReady={onReady} />
          </Suspense>
        )}
      </div>
      {ready && (
        <Suspense fallback={null}>
          <Play stage={stage} box={box} onOpen={setPlaying} />
        </Suspense>
      )}
    </div>
  );
};

export default Skyline;
