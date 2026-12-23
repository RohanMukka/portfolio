import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { projects, FEATURED_TITLES } from "../../data/projects";
import { caseStudies, caseStudyBySlug } from "../../data/caseStudies";
import { casePath, onCaseStudyChange, slugFromAddress } from "../../lib/caseStudyPath";
import { setPageScrollPaused } from "../../lib/smoothScroll";
import { useModal } from "../../lib/useModal";
import { NODE_COUNT } from "../../stage/piece";
import { canDive, setCovered, setDive, setFocus, stageState } from "../../stage/store";
import ProjectVisual, { factFor } from "./ProjectVisual";
import InUse from "./InUse";
import AnswerCheck from "./try/AnswerCheck";
import Reroute from "./try/Reroute";
import ThemeButton from "../../components/ThemeButton";
import { EASE, Label, pad, ProjectLinks, Rise } from "./shared";

// The page's order, then the case studies it doesn't show (their links still work).
const ORDER = [...new Set([...FEATURED_TITLES, ...Object.keys(caseStudies)])].filter((t) => caseStudies[t]);

const HOME_TITLE = "Rohan Mukka · AI/ML Engineer";

export const hasCaseStudy = (title: string) => title in caseStudies;

// Case studies with results a visitor can work through, each in its own
// chunk that loads only when its page opens.
const PROOF: Record<string, React.LazyExoticComponent<React.FC>> = {
  reviewguard: lazy(() => import("./proof/ReviewGuardProof")),
};

// A piece of the project that runs on the page, the same as in Work.
const TRY: Record<string, React.FC> = { nexusrag: AnswerCheck, safeflow: Reroute };

// Lets the 3D stage draw again and pulls the camera back out of its node,
// which stops glowing.
const surface = () => {
  if (stageState.dive >= 0) setFocus(-1);
  setDive(-1);
  setCovered(false);
};

// Case studies open over the page at their own address (lib/caseStudyPath.ts),
// so they can be linked to and the back button closes them.
const CaseStudy = () => {
  const [slug, setSlug] = useState(slugFromAddress);
  // Opened from around Work, the camera dives into the project's node first
  // and the page opens out of its glow; otherwise it opens straight away.
  const [dives, setDives] = useState(false);
  const openedHere = useRef(false);
  const showing = useRef(slug !== null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onChange = () => {
      const next = slugFromAddress();
      if (next) {
        openedHere.current = true;
        if (!showing.current) {
          const title = caseStudyBySlug(next)?.title;
          const node = title ? FEATURED_TITLES.indexOf(title) : -1;
          const dive = node >= 0 && node < NODE_COUNT && canDive();
          setDives(dive);
          if (dive) {
            setDive(node);
            setFocus(node);
          }
        }
      } else {
        surface();
      }
      showing.current = next !== null;
      setSlug(next);
      scroller.current?.scrollTo({ top: 0 });
    };
    const off = onCaseStudyChange(onChange);
    return () => {
      off();
      surface();
    };
  }, []);

  const found = slug ? caseStudyBySlug(slug) : null;
  const isOpen = found !== null;

  useEffect(() => {
    setPageScrollPaused(isOpen);
    return () => setPageScrollPaused(false);
  }, [isOpen]);

  useEffect(() => {
    if (!found) return;
    document.title = `${found.title} · Rohan Mukka`;
    return () => {
      document.title = HOME_TITLE;
    };
  }, [found?.title]);

  // Moving between case studies replaces the entry, so Back still returns to the page.
  const goTo = (title: string) => {
    history.replaceState(null, "", casePath(title) + location.search);
    setSlug(caseStudies[title].slug);
    scroller.current?.scrollTo({ top: 0 });
  };

  const close = useCallback(() => {
    if (openedHere.current) {
      openedHere.current = false;
      history.back();
    } else {
      // Arrived from a shared link: show the page without leaving the site.
      history.replaceState(null, "", `/${location.search}#projects`);
      surface();
      showing.current = false;
      setSlug(null);
      document.getElementById("projects")?.scrollIntoView();
    }
  }, []);

  // While open the dialog keeps focus: the page behind it is inert, Tab wraps
  // around inside it, Escape closes it, and closing hands focus back to
  // whatever opened it.
  useModal(isOpen, scroller, close);

  const project = found && projects.find((p) => p.title === found.title);
  const Proof = found ? PROOF[found.study.slug] : undefined;
  const Try = found ? TRY[found.study.slug] : undefined;
  const at = found ? ORDER.indexOf(found.title) : -1;
  const nextTitle = ORDER[(at + 1) % ORDER.length];

  // Rendered beside the app's root rather than inside it, so the whole page
  // can be made inert while the dialog is open.
  return createPortal(
    <AnimatePresence>
      {found && project && (
        <motion.div
          key="case-study"
          ref={scroller}
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title} case study`}
          tabIndex={-1}
          data-lenis-prevent
          className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-background text-primary-text outline-none"
          // The page opens out of the middle of the frame, where the dived-
          // into node's glow is, and closes back into it.
          initial={{ clipPath: "circle(0% at 50% 50%)" }}
          animate={{ clipPath: "circle(150% at 50% 50%)", transition: { duration: 0.8, ease: EASE, delay: dives ? 0.5 : 0 } }}
          exit={{ clipPath: "circle(0% at 50% 50%)", transition: { duration: 0.55, ease: [0.7, 0, 0.84, 0] } }}
          onAnimationComplete={(done) => {
            // Fully open: the stage behind has nothing to show until it closes.
            if (showing.current && typeof done === "object" && String((done as { clipPath?: string }).clipPath).startsWith("circle(150%")) {
              setCovered(true);
            }
          }}
        >
          <div className="sticky top-0 z-10 bg-background border-b border-primary-text/10">
            <div className="max-w-[120rem] mx-auto px-6 md:px-14 h-16 flex items-center justify-between gap-4">
              <button
                onClick={close}
                className="flex items-center gap-2 text-sm font-semibold text-primary-text hover:text-accent transition-colors"
              >
                <ArrowLeft size={18} /> All work
              </button>
              <div className="flex items-center gap-4 md:gap-6">
                <span className="text-xs font-bold uppercase tracking-[0.25em] text-primary-secondary tabular-nums">
                  Case study {pad(at + 1)} / {pad(ORDER.length)}
                </span>
                {/* The case study covers the navbar, so it carries its own. */}
                <ThemeButton />
              </div>
            </div>
          </div>

          <article key={project.title} className="max-w-[120rem] mx-auto px-6 md:px-14">
            <header className="pt-16 md:pt-24 pb-16 md:pb-24">
              <Rise>
                <Label>
                  {pad(at + 1)} — {project.category}
                </Label>
              </Rise>
              <Rise delay={0.05}>
                <h1 className="font-display font-bold text-[clamp(2.75rem,10vw,8.5rem)] tracking-[-0.05em] leading-[0.9] text-primary-text">
                  {project.title}
                </h1>
              </Rise>
              <Rise delay={0.1}>
                <p className="mt-6 text-lg md:text-xl text-primary-secondary">{project.tagline}</p>
              </Rise>

              <div className="mt-14 md:mt-20 grid md:grid-cols-[minmax(0,1fr)_16rem] gap-10 md:gap-16">
                <Rise delay={0.15}>
                  <p className="font-display text-2xl md:text-[2.1rem] font-medium tracking-[-0.02em] leading-snug text-primary-text">
                    {found.study.summary}
                  </p>
                </Rise>
                <Rise delay={0.2} className="flex flex-col gap-8">
                  <div>
                    <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-primary-secondary">Stack</p>
                    <ul className="flex flex-wrap md:flex-col gap-x-5 gap-y-1.5 text-sm font-semibold text-primary-text">
                      {found.study.stack.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <ProjectLinks project={project} />
                </Rise>
              </div>
            </header>

            <section className="grid md:grid-cols-3 border-y border-primary-text/10">
              {found.study.numbers.map((n, i) => (
                <Rise
                  key={n.label}
                  delay={i * 0.08}
                  className={`py-7 md:py-14 md:px-8 md:first:pl-0 ${i > 0 ? "border-t md:border-t-0 md:border-l border-primary-text/10" : ""}`}
                >
                  <p className="font-display font-bold text-5xl md:text-6xl tracking-[-0.04em] text-primary-text tabular-nums">{n.value}</p>
                  <p className="mt-3 max-w-[18rem] text-sm text-primary-secondary">{n.label}</p>
                </Rise>
              ))}
            </section>

            {found.study.paper && (
              <section className="pt-20 md:pt-32">
                <Rise>
                  <Label>The paper</Label>
                </Rise>
                <Rise delay={0.05}>
                  <h2 className="max-w-4xl font-display font-bold text-2xl md:text-4xl tracking-[-0.03em] leading-tight text-primary-text">
                    {found.study.paper.title}
                  </h2>
                  <p className="mt-5 text-base md:text-lg text-primary-text">{found.study.paper.authors}</p>
                  <p className="mt-2 max-w-2xl text-base text-primary-secondary leading-relaxed">{found.study.paper.check}</p>
                  <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
                    {found.study.paper.links.map((l) => (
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
              </section>
            )}

            {Proof && (
              <Suspense fallback={<div className="min-h-[60rem]" />}>
                <Proof />
              </Suspense>
            )}

            {Try && (
              <section className="pt-20 md:pt-32">
                <Rise>
                  <Label>Try it</Label>
                </Rise>
                <Rise delay={0.05} className="max-w-2xl">
                  <Try />
                </Rise>
              </section>
            )}

            {project.media && (
              <section className="pt-20 md:pt-32">
                <Rise>
                  <Label>In use</Label>
                </Rise>
                <InUse media={project.media} container={scroller} />
              </section>
            )}

            <section className="py-20 md:py-32">
              <Rise>
                <Label>Architecture</Label>
              </Rise>
              <Rise delay={0.05}>
                <div className="max-w-4xl rounded-3xl overflow-hidden border border-primary-text/10">
                  <ProjectVisual project={project} architecture />
                </div>
                <p className="mt-5 text-sm font-semibold text-primary-secondary">{factFor(project)}</p>
              </Rise>
            </section>

            <section className="pb-20 md:pb-32">
              <Rise>
                <Label>Key decisions</Label>
              </Rise>
              <ol className="border-t border-primary-text/10">
                {found.study.decisions.map((d, i) => (
                  <Rise
                    key={d.title}
                    as="li"
                    delay={i * 0.06}
                    className="grid md:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 md:gap-8 py-8 md:py-10 border-b border-primary-text/10"
                  >
                      <span className="text-xs tabular-nums tracking-widest text-accent md:pt-2">{pad(i + 1)}</span>
                      <h3 className="font-display font-bold text-2xl md:text-4xl tracking-[-0.03em] leading-tight text-primary-text">{d.title}</h3>
                      <p className="text-base md:text-lg text-primary-secondary leading-relaxed md:pt-1">{d.body}</p>
                  </Rise>
                ))}
              </ol>
            </section>
          </article>

          <button
            onClick={() => goTo(nextTitle)}
            className="group block w-full border-t border-primary-text/10 text-left"
          >
            <div className="max-w-[120rem] mx-auto px-6 md:px-14 py-20 md:py-28 flex items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-primary-secondary">Next project</p>
                <p className="font-display font-bold text-[clamp(2.5rem,8vw,6rem)] tracking-[-0.05em] leading-[0.95] text-primary-text group-hover:text-accent transition-colors">
                  {nextTitle}
                </p>
              </div>
              <ArrowUpRight
                size={56}
                className="shrink-0 text-primary-text group-hover:text-accent group-hover:rotate-45 transition-all duration-500"
              />
            </div>
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default CaseStudy;
