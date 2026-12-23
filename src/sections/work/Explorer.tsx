import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import type { Project } from "../../data/projects";
import { diagrams } from "../../data/diagrams";
import { caseStudyLink } from "../../lib/caseStudyPath";
import { LG } from "../../lib/breakpoints";
import { useMedia } from "../../lib/useMedia";
import { setFocus } from "../../stage/store";
import { hasCaseStudy } from "./CaseStudy";
import ProjectVisual from "./ProjectVisual";
import { EASE, ProjectLinks, TagList } from "./shared";
import { useHideTags } from "./try/shared";

const Detail = ({ project }: { project: Project }) => (
  <>
    <div className="aspect-[4/3] lg:aspect-auto lg:h-[min(44vh,26rem)] flex items-center justify-center rounded-2xl overflow-hidden border border-primary-text/10 bg-bg-elevated [&>svg]:max-h-full">
      <ProjectVisual project={project} brief />
    </div>
    <p className="mt-5 text-base text-primary-secondary leading-relaxed">{project.description}</p>
    <div className="mt-4">
      <TagList tags={project.tags} />
    </div>
    <div className="mt-5 flex flex-wrap items-center gap-2">
      {hasCaseStudy(project.title) && (
        <a
          {...caseStudyLink(project.title)}
          className="group inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-text text-background text-sm font-medium hover:opacity-90 transition-opacity"
        >
          Read the case study<span className="sr-only"> for {project.title}</span>
          <ArrowUpRight size={16} className="transition-transform duration-300 group-hover:rotate-45" />
        </a>
      )}
      <ProjectLinks project={project} />
    </div>
  </>
);

// The next few projects in one place: point at, focus or tap a name and the
// panel beside it shows that project running, or how it's built. Below lg
// each opens under its own name instead. `firstNode` is the first one's
// place in the 3D network.
const Explorer = ({ projects, firstNode }: { projects: Project[]; firstNode: number }) => {
  const wide = useMedia(`(min-width: ${LG}px)`);
  // Below lg, -1 once the open one is tapped shut.
  const [open, setOpen] = useState(0);
  const shown = wide ? Math.max(0, open) : open;
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useHideTags(ref);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "-45% 0px -45% 0px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // The chosen project's node lights up behind the panel.
  useEffect(() => {
    if (!inView || shown < 0) return;
    setFocus(firstNode + shown);
    return () => setFocus(-1);
  }, [inView, shown, firstNode]);

  return (
    <div ref={ref} className="mt-6 lg:grid lg:grid-cols-12 lg:gap-x-8 lg:items-start">
      <ul className="lg:col-span-5 border-t border-primary-text/10" data-stage-safe>
        {projects.map((project, i) => {
          const on = i === shown;
          return (
            <li key={project.title} className="relative border-b border-primary-text/10">
              <button
                type="button"
                aria-expanded={on}
                aria-controls={on ? `${id}-detail` : undefined}
                onClick={() => setOpen(!wide && on ? -1 : i)}
                onFocus={wide ? () => setOpen(i) : undefined}
                onPointerEnter={wide ? (e) => e.pointerType === "mouse" && setOpen(i) : undefined}
                className="group w-full flex items-center justify-between gap-6 py-5 lg:py-6 text-left"
              >
                {on && wide && <motion.span layoutId={`${id}-mark`} className="absolute left-0 inset-y-4 w-[3px] rounded-full bg-accent" transition={{ duration: 0.45, ease: EASE }} />}
                <span className={`min-w-0 transition-transform duration-500 ${on ? "lg:translate-x-6" : ""}`}>
                  <span className={`block font-display font-bold text-2xl lg:text-[2rem] leading-tight tracking-[-0.035em] transition-colors ${on ? "text-primary-text" : "text-primary-text lg:text-primary-secondary group-hover:text-primary-text"}`}>
                    {project.title}
                  </span>
                  <span className="block mt-1 text-sm md:text-base text-primary-secondary">{diagrams[project.title]?.fact ?? project.tagline}</span>
                </span>
                <ChevronDown size={20} className={`lg:hidden shrink-0 text-primary-text transition-transform duration-300 ${on ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
              {!wide && on && (
                <motion.div id={`${id}-detail`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="pb-8">
                  <Detail project={project} />
                </motion.div>
              )}
            </li>
          );
        })}
      </ul>
      {wide && (
        <div id={`${id}-detail`} className="relative z-20 lg:col-span-7 try-panel rounded-[22px] p-6 xl:p-7 min-h-[min(44vh,26rem)]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={projects[shown].title}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            >
              <Detail project={projects[shown]} />
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default Explorer;
