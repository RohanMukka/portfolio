import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import type { Project } from "../../data/projects";
import { diagrams } from "../../data/diagrams";
import { caseStudyLink } from "../../lib/caseStudyPath";
import { LG } from "../../lib/breakpoints";
import { motionPaused, useMotionPaused } from "../../lib/motion";
import { isSoftwareRendering } from "../../lib/rendering";
import { scrollToY } from "../../lib/smoothScroll";
import { useMedia } from "../../lib/useMedia";
import { setFocus, setTourAt, setTourStops, settle, tourChange, TOUR_RUN } from "../../stage/store";
import { EASE, pad, ProjectLinks, Rise, TagList } from "./shared";
import { applyChange, partsOf, type Parts, type Place } from "./change";
import { SceneContext } from "./try/dots";
import Reroute from "./try/Reroute";
import Retrieval from "./try/Retrieval";
import ReviewChart from "./try/ReviewChart";

// The piece of each leading project that runs beside it.
const TRY: Record<string, React.FC> = { ReviewGuard: ReviewChart, NexusRAG: Retrieval, SafeFlow: Reroute };

// Room for the text and its working piece side by side, one screen tall.
const PINS = `(min-width: ${LG}px) and (min-height: 600px)`;
// How much scrolling each change of project takes, in screens.
const STOP_VH = 190;
// However fast the wheel, a change takes about this long to land.
const LANDS_S = 1;
// Stop scrolling part way through a change and, this much later, it finishes
// by itself, the way it was going: turning back after it has begun looks like
// a fault. Only one that hasn't got to the words yet (BEGUN) goes back. Only
// the drawing moves, never the page.
const STOPPED_MS = 120;
// The last of a smooth scroll creeps along for half a second; slower than this,
// in pixels an event, the visitor has stopped.
const CREEP_PX = 5;
const BEGUN = 0.12;
// How far the boxes lean toward the pointer, in degrees.
const LEAN = 4;

// About how tall each working piece stands at full size, with some air.
const PIECE_PX: Record<string, number> = { ReviewGuard: 640, NexusRAG: 700, SafeFlow: 640 };

// Something that rolls up from behind a mask, `order` of the way through the
// words' turn (0 → 1): scrolled when pinned (change.ts), else as it arrives.
const Roll = ({ order, pinned, className = "", children }: { order: number; pinned: boolean; className?: string; children: React.ReactNode }) => (
  <span className={`roll ${className}`}>
    {pinned ? (
      <span data-roll={order} className="block">{children}</span>
    ) : (
      <motion.span className="block" variants={{ out: { y: "115%" }, in: { y: "0%", transition: { duration: 0.6, ease: EASE, delay: order * 0.5 } } }}>{children}</motion.span>
    )}
  </span>
);

// A project's name, a letter at a time. Screen readers get it whole.
const Name = ({ title, pinned }: { title: string; pinned: boolean }) => (
  <>
    <span className="sr-only">{title}</span>
    <span aria-hidden="true" className="whitespace-nowrap">
      {[...title].map((letter, i) => (
        <React.Fragment key={i}>
          <Roll order={(i / title.length) * 0.4} pinned={pinned} className="roll-letter">{letter}</Roll>
        </React.Fragment>
      ))}
    </span>
  </>
);

const About = ({ project, index, pinned = false }: { project: Project; index: number; pinned?: boolean }) => {
  const fact = diagrams[project.title]?.fact;
  const still = useMotionPaused();
  return (
    // data-stage-safe: the 3D swarm fades behind it (src/stage/scene.ts).
    <motion.div data-stage-safe data-text initial={pinned || still ? false : "out"} whileInView="in" viewport={{ once: true, amount: 0.35 }}>
      <Roll order={0} pinned={pinned}>
        <span className="block hud text-primary-secondary">
          <span className="text-accent">{pad(index + 1)}</span> · {project.category}
        </span>
      </Roll>
      <h3 className={`mt-4 font-display font-bold tracking-[-0.045em] leading-[0.95] text-primary-text ${pinned ? "text-[clamp(2.5rem,min(5.4vw,10vh),4.75rem)]" : "text-[clamp(2.5rem,5.4vw,4.75rem)]"}`}>
        <Name title={project.title} pinned={pinned} />
      </h3>
      <Roll order={0.5} pinned={pinned} className="mt-3">
        <span className="block font-serif italic text-2xl md:text-3xl text-accent">{project.tagline}</span>
      </Roll>
      {fact && (
        <Roll order={0.65} pinned={pinned} className={pinned ? "mt-4" : "mt-6"}>
          <span className="block text-lg md:text-xl text-primary-text max-w-xl">{fact}</span>
        </Roll>
      )}
      <Roll order={0.75} pinned={pinned} className="mt-3">
        <span className="block text-base text-primary-secondary leading-relaxed max-w-xl">{project.description}</span>
      </Roll>
      <Roll order={0.9} pinned={pinned} className={pinned ? "mt-4" : "mt-6"}>
        <TagList tags={project.tags} />
      </Roll>
      <Roll order={1} pinned={pinned} className={pinned ? "mt-5" : "mt-7"}>
        <span className="flex flex-wrap items-center gap-2">
          <a
            {...caseStudyLink(project.title)}
            className="group inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-text text-background text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Read the case study<span className="sr-only"> for {project.title}</span>
            <ArrowUpRight size={16} className="transition-transform duration-300 group-hover:rotate-45" />
          </a>
          <ProjectLinks project={project} />
        </span>
      </Roll>
    </motion.div>
  );
};

// In normal flow a box tilts up into place as it scrolls in. The perspective
// is a long one: a short one blew a tall box's near edge up past a phone's
// screen, and the whole page got wider with it.
const TiltIn = ({ children }: { children: React.ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const still = useMotionPaused();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.45"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [38, 0]);
  const y = useTransform(scrollYProgress, [0, 1], [70, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1]);
  return (
    <div ref={ref} className="relative z-20 mt-10 lg:mt-0 lg:col-span-6">
      {still ? <Rise>{children}</Rise> : <motion.div style={{ rotateX, y, scale, transformPerspective: 3600, transformOrigin: "50% 0%" }}>{children}</motion.div>}
    </div>
  );
};

// One project in the page's normal flow: phones, short windows, and machines
// without a graphics card.
const Block = ({ project, index }: { project: Project; index: number }) => {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => setFocus(entry.isIntersecting ? index : -1), { rootMargin: "-50% 0px -50% 0px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, [index]);
  const Try = TRY[project.title];
  return (
    <article ref={ref} className="py-14 md:py-20 border-b border-primary-text/10 lg:grid lg:grid-cols-12 lg:gap-x-8 lg:items-center">
      <div className="lg:col-span-6">
        <About project={project} index={index} />
      </div>
      {Try && (
        <TiltIn>
          <Try />
        </TiltIn>
      )}
    </article>
  );
};

// One project's scene on the pinned stage. change.ts moves its box
// (data-card) and its words; the box leans toward the pointer by itself.
const Scene = ({ project, index, live, room }: { project: Project; index: number; live: boolean; room: number }) => {
  const Try = TRY[project.title];
  const scene = useMemo(() => ({ live }), [live]);
  // The pieces are drawn for a tall window; a shorter one shrinks them.
  const fit = Math.min(window.innerWidth >= 1700 ? 1.2 : 1, Math.max(0.64, room / (PIECE_PX[project.title] ?? 640)));
  const input = live ? "pointer-events-auto" : "";
  return (
    <article inert={!live} aria-label={project.title} className="absolute inset-0 grid grid-cols-12 gap-x-8 items-center">
      <div className={`relative z-10 col-span-6 xl:pr-8 ${input}`}>
        <About project={project} index={index} pinned />
      </div>
      <div data-card className={`relative col-span-6 xl:col-span-5 xl:col-start-8 ${input}`}>
        <div className="lean" data-lean>
          <SceneContext value={scene}>
            <div className="relative" style={{ zoom: fit }}>
              {Try && <Try />}
              <span className="lean-shade" aria-hidden="true" />
              <span className="lean-light" aria-hidden="true" />
            </div>
          </SceneContext>
        </div>
      </div>
    </article>
  );
};

// The leading projects as one stage that changes scene: the page holds still
// while each is read, then a short scroll swaps it for the next (change.ts),
// the 3D camera flying along (placeTour in src/stage/scene.ts). The first
// arrives and the last leaves the same way. The names along the bottom jump
// to one, and a link goes past them all.
const Pinned = ({ projects }: { projects: Project[] }) => {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts[]>([]);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);
  const last = projects.length - 1;
  // Where the change is drawn (a project's number, and how far on to the next)
  // and the frame that is bringing it to where the page has scrolled.
  const shown = useRef<number | null>(null);
  const follow = useRef({ frame: 0, last: 0 });
  // The project a stopped change is finishing on, or null to follow the scroll.
  const landing = useRef<number | null>(null);
  const [active, setActive] = useState(0);
  const [live, setLive] = useState(-1);
  const liveNow = useRef(-1);
  const [room, setRoom] = useState(() => window.innerHeight - 150);
  const paused = useMotionPaused();

  useEffect(() => {
    setTourStops(projects.length);
    return () => {
      setTourStops(0);
      setFocus(-1);
    };
  }, [projects.length]);

  // The page holds still while a project is read, so its button fills with
  // the scroll: the wheel always moves something.
  const fill = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const { top, height } = el.getBoundingClientRect();
    const p = -top / (height - window.innerHeight);
    const edge = (i: number) => (i < 0 ? 0 : i >= last ? 1 : TOUR_RUN[0] + ((i + 0.5) / last) * (TOUR_RUN[1] - TOUR_RUN[0]));
    fills.current.forEach((bar, i) => {
      if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, (p - edge(i - 1)) / (edge(i) - edge(i - 1)))).toFixed(4)})`;
    });
  }, [last]);

  // Where the page has scrolled to, as `shown` counts it; null out of sight.
  const scrolled = useCallback(() => {
    const el = ref.current;
    if (!el) return null;
    const { top, bottom, height } = el.getBoundingClientRect();
    const view = window.innerHeight;
    if (top > view * 1.2 || bottom < -view * 0.2) return null;
    // The first box comes in while the section scrolls up to its place, and
    // the last goes as it scrolls away.
    if (top > 0) return -Math.min(1, top / (view * 0.95));
    if (bottom < view) return last + Math.min(1, (view - bottom) / (view * 0.9));
    const p = -top / (height - view);
    const { from, t } = tourChange(Math.min(1, Math.max(0, (p - TOUR_RUN[0]) / (TOUR_RUN[1] - TOUR_RUN[0]))) * last, last + 1);
    return from + t;
  }, [last]);

  const place = useCallback(() => {
    const to = scrolled();
    if (to === null) {
      shown.current = landing.current = null; // nothing to follow
      return;
    }

    // What's drawn follows the scroll, but only so fast, so that a flick of
    // the wheel still shows the change.
    const goal = landing.current ?? to;
    const run = follow.current;
    const time = performance.now();
    const dt = run.frame ? Math.min(0.1, (time - run.last) / 1000) : 1 / 60;
    run.last = time;
    const gap = goal - (shown.current ?? goal);
    const calm = landing.current !== null;
    const most = (dt / LANDS_S) * (calm ? 0.8 : 1.2) * Math.max(1, Math.abs(gap));
    const eased = Math.max(dt * 0.08, Math.abs(gap) * (1 - Math.exp((calm ? -5 : -9) * dt)));
    const step = Math.sign(gap) * Math.min(Math.abs(gap), most, eased);
    const there = paused || Math.abs(gap - step) < 0.002;
    const drawn = there ? goal : goal - gap + step;
    shown.current = drawn;
    cancelAnimationFrame(run.frame);
    run.frame = there ? 0 : requestAnimationFrame(place);
    const from = Math.min(last, Math.floor(drawn));
    const at: Place = { from, t: drawn - from, at: from + settle(drawn - from) };
    setTourAt(drawn);
    parts.current.forEach((scene, i) => applyChange(scene, i, at, paused));
    const near = Math.min(last, Math.max(0, at.t < 0.5 ? at.from : at.from + 1));
    // Its controls work once it has all but settled.
    liveNow.current = at.t < 0.04 ? at.from : at.t > 0.9 ? at.from + 1 : -1;
    setActive(near);
    setLive(liveNow.current);
    setFocus(to >= 0 && to <= last ? near : -1);
  }, [last, paused, scrolled]);

  useLayoutEffect(() => {
    parts.current = [...stage.current!.querySelectorAll<HTMLElement>("article")].map(partsOf);
    // Every project's words start at the same height, so in a change each
    // line rolls into the place of the one it pushes out.
    const line = () => {
      const texts = parts.current.map((scene) => scene.text);
      texts.forEach((text) => (text.style.minHeight = ""));
      const tallest = Math.max(...texts.map((text) => text.offsetHeight));
      texts.forEach((text) => (text.style.minHeight = `${tallest}px`));
    };
    line();
    place();
    fill();
    let gone = false;
    document.fonts.ready.then(() => !gone && line());
    const resized = () => {
      setRoom(window.innerHeight - 150);
      line();
      place();
      fill();
    };
    let before = scrolled();
    let onward = true;
    let timer = 0;
    let beforeY = window.scrollY;
    const stopped = () => {
      timer = 0;
      const now = scrolled();
      if (now === null || Number.isInteger(now)) return;
      // At either end it's the box that stays, not the empty stage.
      landing.current = Math.min(last, Math.max(0, onward ? Math.ceil(now - BEGUN) : Math.floor(now + BEGUN)));
      place();
    };
    const onScroll = () => {
      const now = scrolled();
      // Scrolling on toward the project it finished on, it waits there for
      // the page to catch up; scrolling away, it follows again from there.
      const held = landing.current;
      if (now !== null && before !== null && held !== null && now !== before && (held - now) * (now - before) <= 0) landing.current = null;
      if (now !== null && before !== null && now !== before) onward = now > before;
      before = now;
      const creeps = Math.abs(window.scrollY - beforeY) < CREEP_PX;
      beforeY = window.scrollY;
      if (!creeps || !timer || now === null) {
        clearTimeout(timer);
        timer = now !== null ? window.setTimeout(stopped, STOPPED_MS) : 0;
      }
      place();
      if (now !== null) fill();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resized);
    return () => {
      gone = true;
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resized);
      cancelAnimationFrame(follow.current.frame);
      follow.current.frame = 0;
    };
  }, [place, fill, scrolled, last]);

  // The box in place leans toward the pointer, with a light on its edge.
  useEffect(() => {
    const el = stage.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const boxes = [...el.querySelectorAll<HTMLElement>("[data-lean]")];
    const onMove = (e: PointerEvent) => {
      boxes.forEach((box, i) => {
        const on = i === liveNow.current && !motionPaused();
        box.toggleAttribute("data-on", on);
        if (!on) return;
        const r = box.parentElement!.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        const lean = (v: number) => Math.min(1, Math.max(-1, (v - 0.5) * 1.4)) * LEAN;
        box.style.setProperty("--lean-y", `${lean(x)}deg`);
        box.style.setProperty("--lean-x", `${-lean(y)}deg`);
        box.style.setProperty("--light-x", `${x * 100}%`);
        box.style.setProperty("--light-y", `${y * 100}%`);
      });
    };
    const off = () => boxes.forEach((box) => box.removeAttribute("data-on"));
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", off);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", off);
    };
  }, []);

  const jumpTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const p = TOUR_RUN[0] + (i / last) * (TOUR_RUN[1] - TOUR_RUN[0]);
    scrollToY(el.getBoundingClientRect().top + window.scrollY + p * (el.offsetHeight - window.innerHeight));
  };
  const skip = () => {
    const more = document.getElementById("more-work");
    if (more) scrollToY(more.getBoundingClientRect().top + window.scrollY - 80);
  };

  return (
    <div ref={ref} data-progress="work" style={{ height: `${last * STOP_VH + 125}vh` }}>
      <div className="sticky top-0 z-20 h-[100dvh] pointer-events-none">
        <div ref={stage} className="absolute inset-x-0 top-[72px] bottom-[72px]">
          {projects.map((project, i) => (
            <React.Fragment key={project.title}>
              <Scene project={project} index={i} live={i === live} room={room} />
            </React.Fragment>
          ))}
        </div>
        <div className="absolute z-20 inset-x-0 bottom-4 flex items-center justify-between gap-8 pointer-events-auto">
          <div className="flex items-center gap-2" role="group" aria-label="Leading projects">
            {projects.map((project, i) => (
              <button
                key={project.title}
                type="button"
                onClick={() => jumpTo(i)}
                aria-current={i === active ? "true" : undefined}
                className={`relative overflow-hidden min-h-10 px-4 rounded-full border text-sm font-semibold transition-colors ${
                  i === active ? "bg-background border-accent text-primary-text" : "bg-background border-primary-text/15 text-primary-secondary hover:text-primary-text hover:border-primary-text/40"
                }`}
              >
                <span
                  ref={(el) => {
                    fills.current[i] = el;
                  }}
                  className="absolute inset-0 bg-accent/20 origin-left"
                  style={{ transform: "scaleX(0)" }}
                  aria-hidden="true"
                />
                <span className="relative">
                  <span className="text-accent tabular-nums">{pad(i + 1)}</span> {project.title}
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={skip} className="group inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-background text-sm font-medium text-primary-secondary hover:text-accent transition-colors">
            Skip to more work
            <ArrowDown size={15} className="transition-transform duration-300 group-hover:translate-y-0.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};

const Leads = ({ projects }: { projects: Project[] }) => {
  const pins = useMedia(PINS) && !isSoftwareRendering();
  if (pins) return <Pinned projects={projects} />;
  return (
    <>
      {projects.map((project, i) => (
        <React.Fragment key={project.title}>
          <Block project={project} index={i} />
        </React.Fragment>
      ))}
    </>
  );
};

export default Leads;
