import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { projects, FEATURED_TITLES } from "../../data/projects";
import { caseStudies, caseStudyBySlug } from "../../data/caseStudies";
import { casePath, onCaseStudyChange, slugFromAddress } from "../../lib/caseStudyPath";
import { setPageScrollPaused } from "../../lib/smoothScroll";
import { useModal } from "../../lib/useModal";
import { NODE_COUNT } from "../../stage/piece";
import { canDive, setCovered, setDive, setFocus, stageState } from "../../stage/store";
import ThemeButton from "../../components/ThemeButton";
import { EASE, pad } from "./shared";
import { PAGE } from "../../lib/layout";

// The page's order, then the case studies it doesn't show (their links still work).
const ORDER = [...new Set([...FEATURED_TITLES, ...Object.keys(caseStudies)])].filter((t) => caseStudies[t]);

const HOME_TITLE = "Rohan Mukka · Software Engineer";

export const hasCaseStudy = (title: string) => title in caseStudies;

// What's on the page, in its own chunk (sections/casestudy).
const loadPage = () => import("../casestudy/Page");
const Page = lazy(loadPage);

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

  // Fetched as soon as someone points at a link to one.
  useEffect(() => {
    const onOver = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest('a[href^="/work/"]')) return;
      off();
      loadPage().catch(() => {});
    };
    const off = () => ["pointerover", "focusin"].forEach((name) => document.removeEventListener(name, onOver));
    ["pointerover", "focusin"].forEach((name) => document.addEventListener(name, onOver, { passive: true }));
    return off;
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
          className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain backdrop text-primary-text outline-none"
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
          <div className="sticky top-0 z-20 bg-background border-b border-primary-text/10">
            <div className={`${PAGE} h-16 flex items-center justify-between gap-4`}>
              <button
                onClick={close}
                className="flex items-center gap-2 text-sm font-semibold text-primary-text hover:text-accent transition-colors"
              >
                <ArrowLeft size={18} /> All work
              </button>
              <div className="flex items-center gap-4 md:gap-6">
                <span className="hud text-primary-secondary tabular-nums">
                  Case study {pad(at + 1)} / {pad(ORDER.length)}
                </span>
                {/* The case study covers the navbar, so it carries its own. */}
                <ThemeButton />
              </div>
            </div>
          </div>

          <Suspense fallback={null}>
            <Page title={found.title} number={at + 1} total={ORDER.length} nextTitle={nextTitle} scroller={scroller} onNext={() => goTo(nextTitle)} />
          </Suspense>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default CaseStudy;
