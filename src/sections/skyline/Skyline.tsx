import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { Stage } from "./Scene";

const Scene = lazy(() => import("./Scene"));
const Play = lazy(() => import("./Play"));

// Room for the footer's city. Its script loads when the visitor gets near.
// The picture is decoration, so assistive tech meets only the game's buttons
// (Play.tsx), which come once Runner is there to play.
const Skyline = () => {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>({ game: null, makeMap: null, where: () => ({ x: 0, y: 0 }), wake: () => {}, dare: () => {}, onFrame: () => {} });
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "900px 0px" });
    watch.observe(el);
    return () => watch.disconnect();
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
