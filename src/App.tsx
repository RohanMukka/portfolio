import { MotionConfig } from "framer-motion";
import React, { Suspense, lazy, useState, useEffect } from "react";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Hero from "./sections/Hero";
import Projects from "./sections/Projects";
import About from "./sections/About";
import Skills from "./sections/Skills";
import Credentials from "./sections/Credentials";
import FinalCTA from "./sections/FinalCTA";
import Cursor from "./components/Cursor";
import Stage from "./stage/Stage";
import StageLabels from "./stage/Labels";
import RunnerLayer from "./runner/RunnerLayer";
import { startSmoothScroll } from "./lib/smoothScroll";
import { startVitals } from "./lib/vitals";
import { startTelemetry } from "./lib/telemetry";
import { useMotionPaused } from "./lib/motion";
import { useXRayOpen, watchXRayKey } from "./lib/xray";

// X-Ray (the page measuring itself) loads only when it's opened.
const XRay = lazy(() => import("./xray/XRay"));

const App = () => {
  const [isScrolled, setIsScrolled] = useState(false);

  const xray = useXRayOpen();
  const paused = useMotionPaused();

  useEffect(() => {
    startVitals();
    startTelemetry();
    return watchXRayKey();
  }, []);

  useEffect(() => {
    // The intro plays in the hero at the top of the page, so always start
    // there rather than at a restored scroll position.
    history.scrollRestoration = "manual";

    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Smooth scrolling from the start: the intro plays in the hero and never
  // holds the page (it used to lock scrolling until its plates had opened).
  useEffect(() => startSmoothScroll(), []);

  return (
    // Paused, things fade in where they stand instead of moving into place.
    <MotionConfig reducedMotion={paused ? "always" : "never"}>
      <div className="bg-transparent text-primary-text relative min-h-screen">
        <a href="#projects" className="skip-link">Skip to the work</a>
        <Stage />
        <StageLabels />
        <RunnerLayer />
        <Cursor />
        {xray && (
          <Suspense fallback={null}>
            <XRay />
          </Suspense>
        )}
        <Navbar isScrolled={isScrolled} />

        {/* No overflow-x-clip here: the body already hides what sticks out
            sideways, and in Safari's engine a clip on <main> let the 3D stage
            paint over the words in About and beside "Also built". */}
        <main className="relative w-full">
          <Hero />
          <Projects />
          <About />
          <Skills />
          <Credentials />
          <FinalCTA />
          <Footer />
        </main>
      </div>
    </MotionConfig>
  );
};

export default App;
