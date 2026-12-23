import React, { useEffect, useRef, useState } from "react";
import { useMotionValueEvent, useScroll } from "framer-motion";
import SectionHeader from "../components/SectionHeader";
import { LG } from "../lib/breakpoints";
import { useMedia } from "../lib/useMedia";
import { CHAPTERS, INTRO, TITLE } from "./about/chapters";
import { PORTRAIT } from "./about/content";
import { Rise } from "./work/shared";

// Colours fade to the quietest text colour (which still meets WCAG AA),
// never through opacity, so a dimmed step stays readable.
const FADE = "transition-colors duration-500";

// About, after the work: the portrait, a first-person intro and the list of
// dates hold on the left while the path goes by on the right. The step at
// the middle of the screen is at full strength, there and in the list; the
// rest dim. Below lg everything is lit. Behind it the 3D stage is only a
// faint haze (particles.ts).
const About = () => {
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const wide = useMedia(`(min-width: ${LG}px)`);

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

  return (
    <section id="about" data-chapter="about" className="relative pt-20 md:pt-24 pb-12">
      <div className="max-w-6xl mx-auto px-6">
        <SectionHeader index="02" label="About" title={TITLE} />
        <div className="pt-10 md:pt-14 grid lg:grid-cols-12 gap-x-6 gap-y-10">
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-28 flex items-start lg:flex-col gap-5 lg:gap-8">
              <img
                src={PORTRAIT}
                alt="Pencil portrait of Rohan Mukka"
                width={224}
                height={224}
                loading="lazy"
                decoding="async"
                className="w-16 h-16 lg:w-20 lg:h-20 shrink-0 rounded-full object-cover border border-primary-text/10 bg-[#fbfaf6]"
              />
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

          <ol className="lg:col-span-7 lg:col-start-6">
            {CHAPTERS.map((chapter, i) => {
              const lit = !wide || i === active;
              return (
                <Rise key={chapter.heading} as="li" className="py-8 md:py-10 first:pt-0 border-b border-primary-text/10 lg:border-0">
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
                    <p className={`mt-4 max-w-xl text-lg leading-relaxed ${FADE} ${lit ? "text-primary-secondary" : "text-primary-tertiary"}`}>{chapter.body}</p>
                  </div>
                </Rise>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
};

export default About;
