import React, { useEffect, useRef } from "react";
import { startWorld, type Scene } from "./world";

// The canvas the world is drawn on. It holds still behind the case study
// while the page scrolls over it; `read` says what it should show now.
const SystemWorld = ({ read, scroller }: { read: () => Scene; scroller: React.RefObject<HTMLDivElement | null> }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(read);
  latest.current = read;
  const wake = useRef(() => {});

  useEffect(() => {
    const world = startWorld(canvas.current!, () => latest.current());
    wake.current = world.wake;
    const box = scroller.current;
    box?.addEventListener("scroll", world.wake, { passive: true });
    return () => {
      box?.removeEventListener("scroll", world.wake);
      world.stop();
    };
  }, [scroller]);
  // Another case study in the same page.
  useEffect(() => wake.current(), [read]);

  return (
    <div aria-hidden="true" className="world pointer-events-none sticky top-16 h-[calc(100svh-4rem)] -mb-[calc(100svh-4rem)]">
      <canvas ref={canvas} className="block w-full h-full" />
    </div>
  );
};

export default SystemWorld;
