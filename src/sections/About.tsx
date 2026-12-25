import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useMotionValueEvent, useScroll } from "framer-motion";
import SectionHeader from "../components/SectionHeader";
import { LG } from "../lib/breakpoints";
import { isSoftwareRendering } from "../lib/rendering";
import { useMedia } from "../lib/useMedia";
import { CHAPTERS, INTRO, TITLE } from "./about/chapters";
import { PORTRAIT } from "./about/content";
import { Rise } from "./work/shared";
import { PAGE } from "../lib/layout";

const World = lazy(() => import("./about/World"));

// Colours fade to the quietest text colour (which still meets WCAG AA),
// never through opacity, so a dimmed step stays readable.
const FADE = "transition-colors duration-500";

// About, after the work: the portrait, a first-person intro and the list of
// dates hold on the left while the path goes by on the right. The step at
// the middle of the screen is at full strength, there and in the list; the
// rest dim. Below lg everything is lit. Behind it the 3D stage is only a
// faint haze (particles.ts).
//
// On a wide window with a graphics card a small world takes the other side
// (about/World.tsx): the steps go by on the left, each with its place on top
// of the world and Runner on it. The portrait and the intro move up beside
// the title.
const About = () => {
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const wide = useMedia(`(min-width: ${LG}px)`);
  const round = wide && !isSoftwareRendering();
  // The world is made once the visitor is on the way.
  const section = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!section.current) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "1600px 0px" });
    watch.observe(section.current);
    return () => watch.disconnect();
  }, []);

  // The step whose middle is nearest the middle of the screen.
  const update = () => {
    const middle = window.innerHeight * 0.5;
    let best = 0;
    let nearest = Infinity;
    rows.current.forEach((el, i) => {
      const r = el?.getBoundingClientRect();
      if (!r) return;
      const d = Math.abs(r.top + r.height * 0.5 - middle);
      if (d < nearest) {
        best = i;
        nearest = d;
      }
    });
    setActive(best);
  };
  useEffect(update, []);
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, "change", update);

  const portrait = (className: string) => (
    <img src={PORTRAIT} alt="Pencil portrait of Rohan Mukka" width={224} height={224} loading="lazy" decoding="async" className={`${className} shrink-0 rounded-full object-cover border border-primary-text/10 bg-[#fbfaf6]`} />
  );

  return (
    <section ref={section} id="about" data-chapter="about" className="relative pt-20 md:pt-24 pb-12">
      <div className={PAGE}>
        <SectionHeader index="02" label="About" title={TITLE}>
          {round && (
            <div className="flex items-start gap-5 max-w-[30rem]">
              {portrait("w-16 h-16")}
              <p data-stage-safe data-intro className="text-lg leading-relaxed text-primary-secondary">
                {INTRO}
              </p>
            </div>
          )}
        </SectionHeader>
        <div className={`pt-10 md:pt-14 grid lg:grid-cols-12 gap-x-6 gap-y-10 ${round ? "lg:pt-0" : ""}`}>
          {!round && (
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-28 flex items-start lg:flex-col gap-5 lg:gap-8">
                {portrait("w-16 h-16 lg:w-20 lg:h-20")}
                <p data-stage-safe className="text-xl lg:text-2xl font-display font-semibold tracking-[-0.02em] leading-snug text-primary-text">
                  {INTRO}
                </p>
                {/* The steps beside it say the same to screen readers. */}
                <ol className="hidden lg:flex flex-col gap-2" aria-hidden="true">
                  {CHAPTERS.map((chapter, i) => (
                    <li key={chapter.heading} className={`hud whitespace-nowrap ${FADE} ${i === active ? "text-accent" : "text-primary-tertiary"}`}>
                      {chapter.when} · {chapter.where}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          <ol data-steps className={round ? "lg:col-span-6 pb-[20vh]" : "lg:col-span-7 lg:col-start-6"}>
            {CHAPTERS.map((chapter, i) => {
              const lit = !wide || i === active;
              return (
                <Rise key={chapter.heading} as="li" className={round ? "min-h-[64vh] flex items-center" : "py-8 md:py-10 first:pt-0 border-b border-primary-text/10 lg:border-0"}>
                  <div
                    data-stage-safe
                    ref={(el) => {
                      rows.current[i] = el;
                    }}
                  >
                    <p className={`hud ${FADE} ${lit ? "text-accent" : "text-primary-tertiary"}`}>
                      {chapter.when} · {chapter.where}
                    </p>
                    <h3 className={`mt-4 max-w-[24ch] font-display font-bold text-3xl lg:text-[2.5rem] tracking-[-0.04em] leading-[1.05] ${FADE} ${lit ? "text-primary-text" : "text-primary-tertiary"}`}>
                      {chapter.heading}
                    </h3>
                    <p className={`mt-4 max-w-xl text-pretty text-lg leading-relaxed ${FADE} ${lit ? "text-primary-secondary" : "text-primary-tertiary"}`}>{chapter.body}</p>
                    {chapter.results && (
                      <ul className="mt-8 flex flex-wrap gap-x-12 gap-y-6">
                        {chapter.results.map((result) => (
                          <li key={result.value}>
                            <p className={`font-display font-extrabold text-5xl md:text-6xl tracking-[-0.05em] leading-none ${FADE} ${lit ? "text-primary-text" : "text-primary-tertiary"}`}>{result.value}</p>
                            <p className={`mt-3 text-base ${FADE} ${lit ? "text-primary-secondary" : "text-primary-tertiary"}`}>{result.label}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Rise>
              );
            })}
          </ol>

          {round && (
            <div className="lg:col-span-6 relative">
              {/* Out to the window's edge on the right. */}
              <div className="sticky top-[max(4.75rem,calc(50vh-22rem))] h-[min(calc(100vh-6rem),44rem)] -ml-6 mr-[min(-3.5rem,calc((100vw-120rem)/-2-3.5rem))]">
                {near && (
                  <Suspense fallback={null}>
                    <World steps={rows} />
                  </Suspense>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default About;
