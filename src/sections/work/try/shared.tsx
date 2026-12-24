import React, { useEffect, useRef } from "react";
import { ArrowUpRight } from "lucide-react";

const onScreen = new Set<Element>();

// While one of these is on screen the 3D network's name tags go, since they'd
// stick out from behind it (html[data-trying], index.css).
export const useHideTags = (ref: React.RefObject<HTMLElement | null>) => {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mark = (on: boolean) => {
      if (on) onScreen.add(el);
      else onScreen.delete(el);
      document.documentElement.toggleAttribute("data-trying", onScreen.size > 0);
    };
    const watch = new IntersectionObserver(([entry]) => mark(entry.isIntersecting), { rootMargin: "-15% 0px -15% 0px" });
    watch.observe(el);
    return () => {
      watch.disconnect();
      mark(false);
    };
  }, [ref]);
};

// The frame round a piece of a project that runs on the page. `tight` has less
// air above and below, for one with a 3D view.
export const TryPanel = ({ title, file, href, note = "Running the project’s own rule, from", tight = false, children }: { title: string; file: string; href: string; note?: string; tight?: boolean; children: React.ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  useHideTags(ref);
  return (
    <div ref={ref} className={`try-panel rounded-[22px] p-5 ${tight ? "md:px-7" : "md:p-7"}`}>
      <h4 className="font-display font-bold text-[1.4rem] md:text-[1.6rem] leading-[1.1] tracking-[-0.03em] text-primary-text">{title}</h4>
      {children}
      <p className={`${tight ? "mt-3 pt-3" : "mt-6 pt-4"} border-t border-primary-text/10 text-[13px] text-primary-secondary`}>
        {note}{" "}
        <a href={href} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-1 font-mono text-primary-text underline underline-offset-4 decoration-primary-text/30 hover:text-accent hover:decoration-accent transition-colors">
          {file}
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </p>
    </div>
  );
};

export const chip = (on: boolean) =>
  `min-h-10 px-3.5 rounded-full border text-sm font-medium transition-colors ${on ? "bg-primary-text text-background border-primary-text" : "border-primary-text/25 text-primary-text hover:border-accent hover:text-accent"}`;
