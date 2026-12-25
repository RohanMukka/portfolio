import React, { useEffect, useRef, useState } from "react";
import { hasCaseStudy } from "../work/CaseStudy";
import { projects } from "../../data/projects";
import { skillGroups } from "../../data/skills";
import { usedIn } from "../../data/usedIn";
import { LG } from "../../lib/breakpoints";
import { caseStudyLink } from "../../lib/caseStudyPath";
import { useMotionPaused } from "../../lib/motion";
import { useMedia } from "../../lib/useMedia";

const NAMES = Object.keys(usedIn);
const whereUsed = (tool: string) => NAMES.filter((name) => usedIn[name].includes(tool));

// Until the visitor picks one, these light in turn, so it's plain that the
// two halves are one thing.
const SHOWN = ["PyTorch", "FastAPI", "Kafka", "React.js", "RAG", "Redis"];
const EVERY = 2600;

type Pick = { tool?: string; project?: string };

// Without it the small numbers read as footnotes. A screen reader gets the
// projects' names with each tool instead.
const Key = ({ className }: { className: string }) => (
  <p className={`text-sm text-primary-secondary ${className}`} aria-hidden="true">
    The small number by a tool is how many of my projects use it.
  </p>
);

const linkOf = (title: string) =>
  hasCaseStudy(title)
    ? caseStudyLink(title)
    : { href: projects.find((p) => p.title === title)?.links.github, target: "_blank", rel: "noopener noreferrer" };

// The full list, for anyone scanning for a keyword, and what backs it: point
// at a tool and the projects that use it light up, or at a project for its
// tools. The number is how many use it. On a phone the names come up under
// the tapped tool's own list.
const UsedIn = () => {
  const root = useRef<HTMLDivElement>(null);
  const paused = useMotionPaused();
  const wide = useMedia(`(min-width: ${LG}px)`);
  const [picked, setPicked] = useState<Pick | null>(null);
  const [turn, setTurn] = useState(-1);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (paused || touched || !wide || !root.current) return;
    let timer = 0;
    const watch = new IntersectionObserver(
      ([entry]) => {
        clearInterval(timer);
        if (entry.isIntersecting) timer = window.setInterval(() => setTurn((t) => (t + 1) % SHOWN.length), EVERY);
        else setTurn(-1);
      },
      { threshold: 0.6 }
    );
    watch.observe(root.current);
    return () => {
      clearInterval(timer);
      watch.disconnect();
      setTurn(-1);
    };
  }, [paused, touched, wide]);

  const pick = (next: Pick | null) => {
    setTouched(true);
    setPicked(next);
  };
  const now: Pick = picked ?? (turn >= 0 ? { tool: SHOWN[turn] } : {});
  const any = !!(now.tool || now.project);
  const lit = (tool: string) => tool === now.tool || (!!now.project && usedIn[now.project].includes(tool));
  const on = (name: string) => name === now.project || (!!now.tool && usedIn[name].includes(now.tool));
  const count = now.tool ? whereUsed(now.tool).length : 0;

  return (
    <div ref={root} data-list data-stage-safe className="border-t border-primary-text/10 pt-10 lg:grid lg:grid-cols-12 lg:gap-x-8">
      <div className="lg:col-span-6 grid grid-cols-2 gap-x-10 gap-y-8">
        {skillGroups.map((g) => (
          <div key={g.category}>
            <h3 className="hud text-[13px]! text-accent mb-3">{g.category}</h3>
            <p className="text-base text-primary-secondary leading-relaxed">
              {g.items.map((item, i) => {
                const where = whereUsed(item.name);
                const dot = i === g.items.length - 1 ? "" : "\u00a0·";
                return (
                  <React.Fragment key={item.name}>
                    {where.length ? (
                      <span className="lg:whitespace-nowrap">
                        <button
                          type="button"
                          // Out of the Tab order: thirty stops in a row, and
                          // the projects beside them tell the same.
                          tabIndex={wide ? -1 : undefined}
                          onPointerEnter={(e) => e.pointerType === "mouse" && pick({ tool: item.name })}
                          onPointerLeave={(e) => e.pointerType === "mouse" && pick(null)}
                          onFocus={() => pick({ tool: item.name })}
                          onBlur={() => pick(null)}
                          onClick={() => pick({ tool: item.name })}
                          className={`text-left transition-colors duration-300 ${lit(item.name) ? "text-accent" : any ? "text-primary-tertiary" : "text-primary-text"}`}
                        >
                          {item.name}
                          <sup className="hud text-[10px]! ml-1" aria-hidden="true">
                            {where.length}
                          </sup>
                          <span className="sr-only">, used in {where.join(", ")}</span>
                        </button>
                        {dot}
                      </span>
                    ) : (
                      <span className={`transition-colors duration-300 ${any ? "text-primary-tertiary" : ""}`}>
                        {item.name}
                        {dot}
                      </span>
                    )}{" "}
                  </React.Fragment>
                );
              })}
            </p>
            {!wide && picked?.tool && g.items.some((i) => i.name === picked.tool) && (
              <p className="mt-3 text-sm text-primary-text">In {whereUsed(picked.tool).join(", ")}</p>
            )}
          </div>
        ))}
        <Key className="lg:hidden col-span-2" />
      </div>

      <div className="hidden lg:block lg:col-span-6 xl:pl-8">
        <p className="hud text-[13px]! text-accent mb-3" aria-hidden="true">
          {now.tool ? `${now.tool} · ${count} ${count === 1 ? "project" : "projects"}` : now.project ? `What ${now.project} uses` : "Where I used them"}
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {NAMES.map((name) => (
            <li key={name}>
              <a
                {...linkOf(name)}
                onPointerEnter={(e) => e.pointerType === "mouse" && pick({ project: name })}
                onPointerLeave={(e) => e.pointerType === "mouse" && pick(null)}
                onFocus={() => pick({ project: name })}
                onBlur={() => pick(null)}
                className={`font-display font-bold text-3xl tracking-[-0.04em] transition-colors duration-300 ${on(name) ? "text-primary-text" : any ? "text-primary-tertiary" : "text-primary-secondary"}`}
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
        <Key className="mt-5" />
      </div>
    </div>
  );
};

export default UsedIn;
