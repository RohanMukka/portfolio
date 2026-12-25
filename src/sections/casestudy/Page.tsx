import React, { Suspense, lazy, useCallback, useRef, useState } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { projects, type Project } from "../../data/projects";
import { caseStudies, type CaseStudy } from "../../data/caseStudies";
import { diagrams } from "../../data/diagrams";
import { LG } from "../../lib/breakpoints";
import { motionPaused } from "../../lib/motion";
import InUse from "../work/InUse";
import PaperSheets from "./PaperSheets";
import { Label, pad, ProjectLinks, Rise } from "../work/shared";
import AnswerCheck from "../work/try/AnswerCheck";
import Reroute from "../work/try/Reroute";
import SystemWorld from "./SystemWorld";
import { walks, type Stop } from "./walks";
import type { Scene } from "./world";
import { PAGE } from "../../lib/layout";

// A case study: what the project is, its numbers and its code on the first
// screen; then a walk through its system with Runner, a stop for each key
// decision (world.ts draws it); then whatever there is to try, watch or
// read; then the next project, already standing there.

// Case studies with results a visitor can work through, each in its own
// chunk that loads only when its page opens.
const PROOF: Record<string, React.LazyExoticComponent<React.FC>> = {
  reviewguard: lazy(() => import("../work/proof/ReviewGuardProof")),
};
// A piece of the project that runs on the page, the same as in Work.
const TRY: Record<string, { Piece: React.FC; title: string; line: string }> = {
  nexusrag: {
    Piece: AnswerCheck,
    title: "Fool it yourself.",
    line: "NexusRAG counts how many of an answer’s words are in its sources. Say the opposite of the source and see whether it notices.",
  },
  safeflow: {
    Piece: Reroute,
    title: "Send the crowd yourself.",
    line: "Pick a gate. A built-in safety rule refuses to send crowds to one that’s VIP-only or under maintenance.",
  },
};

const SCREEN = "min-h-[calc(100svh-4rem)]";

const projectOf = (title: string) => projects.find((p) => p.title === title)!;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** *Stars* set words in the accent serif, as in the page's headings. */
const Accented = ({ text }: { text: string }) =>
  text.split("*").map((part, i) => (i % 2 ? <em key={i} className="inline-block font-serif italic font-normal tracking-normal text-accent">{part}</em> : part));

// The first screen. The next project's is the same thing at the foot of the
// page, so opening it only has to scroll there.
const Cover = ({ title, number, preview = false }: { title: string; number: number; preview?: boolean }) => {
  const study = caseStudies[title];
  const project = projectOf(title);
  const Title = preview ? "p" : "h1";
  return (
    <header className={`${PAGE} ${SCREEN} flex flex-col justify-center py-12 [@media(max-height:760px)]:py-6`}>
      <div className="lg:w-[47%] lg:max-w-[46rem]">
        <p className="hud text-primary-secondary">
          <span className="text-accent">{pad(number)}</span> · {project.category}
        </p>
        <Title className={`mt-4 font-display font-bold tracking-[-0.05em] leading-[0.92] text-primary-text ${title.length > 12 ? "text-[clamp(2.75rem,min(5.4vw,10vh),6rem)]" : "text-[clamp(2.75rem,min(6.6vw,12vh),7.25rem)]"}`}>{title}</Title>
        <p className="mt-3 font-serif italic text-2xl md:text-[2rem] leading-tight text-accent">{project.tagline}</p>
        <p className="mt-6 max-w-[36rem] text-lg md:text-xl [@media(max-height:760px)]:mt-4 [@media(max-height:760px)]:text-base leading-relaxed text-primary-text">{study.summary}</p>
        <dl className="mt-8 [@media(max-height:760px)]:mt-5 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-6">
          {study.numbers.map((n) => (
            <div key={n.label} className="flex flex-col-reverse justify-end border-t border-primary-text/15 pt-3">
              <dt className="mt-1.5 text-sm leading-snug text-primary-secondary">{n.label}</dt>
              <dd className="font-display font-bold text-3xl md:text-4xl tracking-[-0.04em] text-primary-text tabular-nums">{n.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 [@media(max-height:760px)]:mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
          <ProjectLinks project={project} />
          <p className="max-w-[30rem] text-sm text-primary-secondary">{study.stack.join(" · ")}</p>
        </div>
      </div>
    </header>
  );
};

const wordsOf = (stop: Stop, study: CaseStudy) => (stop.decision === undefined ? { title: stop.title!, body: stop.body! } : study.decisions[stop.decision]);

const Page = ({ title, number, total, nextTitle, scroller, onNext }: {
  title: string;
  number: number;
  total: number;
  nextTitle: string;
  scroller: React.RefObject<HTMLDivElement | null>;
  onNext: () => void;
}) => {
  const study = caseStudies[title];
  const project = projectOf(title);
  const walk = walks[study.slug];
  const nextWalk = walks[caseStudies[nextTitle].slug];
  const Proof = PROOF[study.slug];
  const Try = TRY[study.slug];

  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const rest = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLElement>(null);
  const [active, setActive] = useState(-1);

  // What the world shows for where the page has scrolled to.
  const read = useCallback((): Scene => {
    const view = window.innerHeight;
    const wide = window.innerWidth >= LG;
    const top = (el: HTMLElement | null) => el?.getBoundingClientRect().top ?? Infinity;
    const coming = top(next.current);
    if (coming < view * 0.62) {
      const build = clamp((view * 0.62 - coming) / (view * 0.5));
      return { title: nextTitle, walk: nextWalk, at: -1, build, opacity: wide ? clamp(build * 2.5) : 0, far: true };
    }
    // Where the middle of the screen is among the stops.
    const line = view * 0.55;
    const middles = steps.current.slice(0, walk.stops.length).map((el) => {
      const r = el!.getBoundingClientRect();
      return r.top + r.height / 2;
    });
    const last = middles.length - 1;
    const after = middles.findIndex((m) => m > line);
    const at = after < 0 ? last : after === 0 ? 0 : after - 1 + (line - middles[after - 1]) / (middles[after] - middles[after - 1]);
    const far = middles[0] > view * 0.98;
    setActive(far ? -1 : Math.round(at));
    const leaving = clamp((top(rest.current) - view * 0.3) / (view * 0.35));
    // On a phone they share a column: the list of stops goes first.
    const arriving = wide ? 1 : clamp((view * 0.34 - top(steps.current[0])) / (view * 0.24));
    return { title, walk, at, build: null, opacity: Math.min(leaving, arriving), far };
  }, [title, nextTitle, walk, nextWalk]);

  const goTo = (i: number) => {
    const box = scroller.current;
    const el = steps.current[i];
    if (!box || !el) return;
    const r = el.getBoundingClientRect();
    box.scrollTo({ top: box.scrollTop + r.top + r.height / 2 - window.innerHeight * 0.55, behavior: motionPaused() ? "auto" : "smooth" });
  };

  // The next project's first screen is already here: bring it up to the top,
  // then the page becomes that project's.
  const opening = useRef(false);
  const open = () => {
    const box = scroller.current;
    const el = next.current;
    if (!box || !el || opening.current) return;
    const by = el.getBoundingClientRect().top - 64;
    const there = () => {
      opening.current = false;
      onNext();
    };
    if (motionPaused() || Math.abs(by) < 2) return there();
    opening.current = true;
    let done = false;
    const once = () => {
      if (done) return;
      done = true;
      box.removeEventListener("scrollend", once);
      there();
    };
    box.addEventListener("scrollend", once);
    setTimeout(once, 1200); // browsers without scrollend
    box.scrollTo({ top: box.scrollTop + by, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <SystemWorld read={read} scroller={scroller} />

      <article key={title} className="relative">
        <Cover title={title} number={number} />

        <section aria-labelledby="walk-heading" className={PAGE}>
          <div className="lg:w-[40%] pt-10 pb-[12vh]">
            <h2 id="walk-heading" className="font-display font-bold text-4xl md:text-6xl tracking-[-0.045em] leading-[1] text-primary-text">
              <Accented text={walk.heading} />
            </h2>
            {/* The whole of it at a glance; each line goes to its stop. */}
            <ol className="mt-8 border-t border-primary-text/10">
              {walk.stops.map((stop, i) => (
                <li key={stop.at + i} className="border-b border-primary-text/10">
                  <button type="button" onClick={() => goTo(i)} className="group flex w-full items-baseline gap-4 py-3 text-left">
                    <span className="hud text-accent">{pad(i + 1)}</span>
                    <span className="flex-1 text-base md:text-lg font-semibold tracking-[-0.01em] text-primary-text group-hover:text-accent transition-colors">{wordsOf(stop, study).title}</span>
                    <ArrowDown size={16} className="self-center shrink-0 text-primary-tertiary transition-transform duration-300 group-hover:translate-y-0.5 group-hover:text-accent" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <ol className="lg:w-[38%]">
            {walk.stops.map((stop, i) => {
              const words = wordsOf(stop, study);
              const part = diagrams[title].nodes.find((n) => n.id === stop.at)!;
              const lit = i === active;
              return (
                <li
                  key={stop.at + i}
                  ref={(el) => {
                    steps.current[i] = el;
                  }}
                  className="min-h-[84svh] lg:min-h-[58svh] flex items-end lg:items-center pb-6 lg:pb-0"
                >
                  <div className="max-lg:w-full max-lg:rounded-2xl max-lg:border max-lg:border-primary-text/10 max-lg:bg-background max-lg:p-6">
                    <p className={`hud transition-colors duration-500 ${lit ? "text-accent" : "text-primary-tertiary"}`}>
                      {pad(i + 1)} · {part.label}
                      {part.sub && <span className={lit ? "text-primary-secondary" : ""}> · {part.sub}</span>}
                    </p>
                    <h3 className={`mt-4 font-display font-bold text-3xl md:text-[2.75rem] tracking-[-0.04em] leading-[1.05] transition-colors duration-500 ${lit ? "text-primary-text" : "text-primary-tertiary"}`}>{words.title}</h3>
                    <p className={`mt-4 max-w-xl text-lg md:text-xl leading-relaxed transition-colors duration-500 ${lit ? "text-primary-secondary" : "text-primary-tertiary"}`}>{words.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div ref={rest} className={`${PAGE} pb-24 lg:pb-[28vh]`}>
          {Proof && (
            <Suspense fallback={<div className="min-h-[60rem]" />}>
              <Proof />
            </Suspense>
          )}

          {Try && (
            <section aria-labelledby="try-heading" className="pt-20 md:pt-32 grid lg:grid-cols-12 gap-x-12 gap-y-10">
              <Rise className="lg:col-span-5">
                <Label>Try it</Label>
                <h2 id="try-heading" className="mt-6 font-display font-bold text-4xl md:text-6xl tracking-[-0.04em] leading-[0.95] text-primary-text">{Try.title}</h2>
                <p className="mt-6 max-w-md text-base md:text-lg leading-relaxed text-primary-secondary">{Try.line}</p>
              </Rise>
              <Rise delay={0.05} className="lg:col-span-7">
                <Try.Piece />
              </Rise>
            </section>
          )}

          {project.media && (
            <section aria-labelledby="use-heading" className="pt-20 md:pt-32 grid lg:grid-cols-12 lg:items-center gap-x-12 gap-y-10">
              <Rise className="lg:col-span-4">
                <Label>In use</Label>
                <h2 id="use-heading" className="mt-6 font-display font-bold text-4xl md:text-6xl tracking-[-0.04em] leading-[0.95] text-primary-text">See it run.</h2>
                <p className="mt-6 max-w-md text-base md:text-lg leading-relaxed text-primary-secondary">{project.media.shows}</p>
              </Rise>
              <div className="lg:col-span-8">
                <InUse media={project.media} container={scroller} />
              </div>
            </section>
          )}

          {study.paper && (
            <section aria-labelledby="paper-heading" className="pt-20 md:pt-32 grid lg:grid-cols-12 lg:items-center gap-x-12 gap-y-14">
              <Rise className="lg:col-span-6">
                <Label>The paper</Label>
                <h2 id="paper-heading" className="mt-6 max-w-4xl font-display font-bold text-2xl md:text-4xl tracking-[-0.03em] leading-tight text-primary-text">{study.paper.title}</h2>
                <p className="mt-5 text-base md:text-lg text-primary-text">{study.paper.authors}</p>
                <p className="mt-2 max-w-xl text-base text-primary-secondary leading-relaxed">{study.paper.check}</p>
                <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
                  {study.paper.links.map((l) => (
                    <li key={l.label}>
                      <a
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex items-center gap-2 py-1 text-sm font-semibold text-primary-text underline decoration-accent underline-offset-4 hover:text-accent transition-colors"
                      >
                        {l.label}
                        <ArrowUpRight size={16} className="transition-transform duration-300 group-hover:rotate-45" />
                      </a>
                    </li>
                  ))}
                </ul>
              </Rise>
              <div className="lg:col-span-6">
                <PaperSheets pages={study.paper.pages} href={study.paper.links[0].href} container={scroller} />
              </div>
            </section>
          )}
        </div>
      </article>

      <section ref={next} className="relative border-t border-primary-text/10">
        <p aria-hidden="true" className={`${PAGE} hud absolute inset-x-0 top-6 text-primary-secondary`}>Next project</p>
        <div inert aria-hidden="true">
          <Cover title={nextTitle} number={(number % total) + 1} preview />
        </div>
        <button type="button" onClick={open} data-cursor="Open" aria-label={`Next project: ${nextTitle}`} className="absolute inset-0 w-full" />
      </section>
    </div>
  );
};

export default Page;
