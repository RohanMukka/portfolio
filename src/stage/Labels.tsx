import React, { useEffect, useRef } from "react";
import { projects, FEATURED_TITLES } from "../data/projects";
import { openCaseStudy } from "../lib/caseStudyPath";
import { hasCaseStudy } from "../sections/work/CaseStudy";
import { NODE_COUNT } from "./piece";
import { dragSpin, onStageLabels, releaseSpin, setFocus, stageState } from "./store";

const pad = (n: number) => String(n).padStart(2, "0");
// Roughly how wide a tag runs, and how far apart two need to sit to read.
const TAG_WIDTH = 170;
const TAG_GAP = 26;
// Radians the network turns per pixel dragged.
const SPIN_PER_PX = 0.006;

type Tag = { name: string; open: () => void };

// Work: one tag per featured project's node, short enough that tags on the
// network's left stay clear of the text. Clicking one opens the project's
// case study (or, without one, its code).
const SHORT: Record<string, string> = {
  "Polarization Detection": "Polarization",
};
const WORK: Tag[] = FEATURED_TITLES.slice(0, NODE_COUNT).map((title) => ({
  name: SHORT[title] ?? title,
  open: () => {
    if (hasCaseStudy(title)) openCaseStudy(title);
    else {
      const link = projects.find((p) => p.title === title)?.links.github;
      if (link) window.open(link, "_blank", "noopener,noreferrer");
    }
  },
}));

// Instrument-panel tags on points of the 3D scene: a ring on the point, a
// leader line, a number and name. Positions arrive from the stage after
// every frame, so the tags ride on the moving shapes; they're written
// straight to the DOM rather than through React state.
const WorkLabels = () => {
  const boxRef = useRef<HTMLDivElement>(null);
  const tagRefs = useRef<(HTMLElement | null)[]>([]);
  const order = useRef(WORK.map((_, i) => i));
  const drag = useRef<{ x: number; t: number } | null>(null);

  // Dragging across the network's side of the screen turns it; a quick
  // flick sends it coasting, a drag that stops before letting go doesn't.
  const endDrag = () => {
    const coast = !drag.current || performance.now() - drag.current.t <= 90;
    drag.current = null;
    releaseSpin(coast);
  };
  const dragHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      // A drag spins the network; it shouldn't also start selecting text.
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { x: e.clientX, t: performance.now() };
      dragSpin(0, 0);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d) return;
      const now = performance.now();
      const radians = (e.clientX - d.x) * SPIN_PER_PX;
      dragSpin(radians, radians / Math.max(0.008, (now - d.t) / 1000));
      d.x = e.clientX;
      d.t = now;
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  };

  useEffect(
    () =>
      onStageLabels((set, points, visible) => {
        const box = boxRef.current;
        if (set !== "work" || !box) return;
        box.style.opacity = String(visible);
        box.style.visibility = visible > 0.01 ? "visible" : "hidden";
        if (visible <= 0.01) return;
        // Clickable and draggable only once they're well in view.
        box.dataset.live = String(visible > 0.6);
        box.dataset.focus = String(stageState.focus >= 0);
        // Work's tags point away from the network's middle, so they spread
        // out rather than pile up across it, and left wherever pointing right
        // would run them off the screen. Top to bottom, a tag that would sit
        // on a neighbour pointing the same way drops just below it.
        const middle = points.reduce((sum, p) => sum + p.x, 0) / points.length;
        const placed: { x: number; y: number; side: string }[] = [];
        order.current = order.current.sort((a, b) => points[a].y - points[b].y);
        order.current.forEach((i) => {
          const p = points[i];
          const tag = tagRefs.current[i];
          if (!tag) return;
          const fitsRight = p.x + TAG_WIDTH < window.innerWidth;
          const fitsLeft = p.x - TAG_WIDTH > 0;
          let side = p.x < middle || !fitsRight ? "left" : "right";
          // A tag whose text would run across another node swaps sides, as
          // long as the other side has room on screen.
          const crosses = (dir: number) =>
            points.some((q) => q !== p && (q.x - p.x) * dir > 15 && (q.x - p.x) * dir < TAG_WIDTH && Math.abs(q.y - (p.y - 26)) < 22);
          if (side === "right" && crosses(1) && !crosses(-1) && fitsLeft) side = "left";
          else if (side === "left" && crosses(-1) && !crosses(1) && fitsRight) side = "right";
          let y = p.y;
          for (const q of placed) {
            if (q.side === side && Math.abs(q.x - p.x) < TAG_WIDTH && y - q.y < TAG_GAP) y = q.y + TAG_GAP;
          }
          placed.push({ x: p.x, y, side });
          tag.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
          tag.style.setProperty("--nudge", `${(y - p.y).toFixed(1)}px`);
          const on = String(stageState.focus === i);
          if (tag.dataset.on !== on) tag.dataset.on = on;
          if (tag.dataset.side !== side) tag.dataset.side = side;
        });
      }),
    [],
  );

  return (
    <div
      ref={boxRef}
      className="stage-labels fixed inset-0 z-[5] pointer-events-none hidden lg:block"
      style={{ opacity: 0, visibility: "hidden" }}
      aria-hidden="true"
    >
      <div className="stage-drag absolute right-0 top-0 bottom-0 w-[36%]" data-cursor="Drag" {...dragHandlers}>
        <span className="stage-drag-hint hud">Drag to spin · Click a node</span>
      </div>
      {WORK.map((tag, i) => {
        const parts = (
          <>
            <span className="stage-tag-ring" />
            <span className="stage-tag-line" />
            <span className="stage-tag-text hud">
              <span className="text-accent">{pad(i + 1)}</span> {tag.name}
            </span>
          </>
        );
        const setRef = (el: HTMLElement | null) => {
          tagRefs.current[i] = el;
        };
        // Work's tags are mouse targets on the nodes (the project
        // blocks and lines carry the same links for keyboards and screen
        // readers): hovering lights the node, clicking opens the project.
        return (
          <button
            key={tag.name}
            ref={setRef}
            type="button"
            tabIndex={-1}
            className="stage-tag stage-tag-button absolute left-0 top-0"
            data-cursor="Open"
            data-on="false"
            onClick={tag.open}
            onPointerEnter={() => setFocus(i)}
            onPointerLeave={() => setFocus(-1)}
          >
            <span className="stage-tag-hit" />
            {parts}
          </button>
        );
      })}
    </div>
  );
};

// Skills: the stack's layers, top to bottom, as the layers of a system, each
// with the tools from the Skills sentence it's built from.
const SKILLS = [
  { name: "Interfaces", detail: "React · Next.js · TypeScript" },
  { name: "Services", detail: "FastAPI · Node.js · Kafka" },
  { name: "Infrastructure", detail: "Docker · K8s · AWS · GCP" },
  { name: "Models", detail: "PyTorch · TensorFlow · NLP" },
];
/** From its layer to the end of the longest tag, in pixels. */
const SKILL_WIDTH = 200;

const SkillLabels = () => {
  const boxRef = useRef<HTMLDivElement>(null);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(
    () =>
      onStageLabels((set, points, visible) => {
        const box = boxRef.current;
        if (set !== "skills" || !box) return;
        box.style.opacity = String(visible);
        box.style.visibility = visible > 0.01 ? "visible" : "hidden";
        if (visible <= 0.01) return;
        points.forEach((p, i) => {
          const tag = tagRefs.current[i];
          if (!tag) return;
          tag.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
          // A layer's tag arrives as the layer locks into place, and is gone
          // before the drifting stack would take it off the window.
          const room = Math.min(1, Math.max(0, (window.innerWidth - p.x - SKILL_WIDTH) / 24));
          tag.style.opacity = (stageState.layers[i] * room).toFixed(2);
        });
      }),
    [],
  );
  return (
    <div
      ref={boxRef}
      className="stage-labels fixed inset-0 z-[5] pointer-events-none hidden lg:block"
      data-set="skills"
      style={{ opacity: 0, visibility: "hidden" }}
      aria-hidden="true"
    >
      {SKILLS.map((tag, i) => (
        <div
          key={tag.name}
          ref={(el) => {
            tagRefs.current[i] = el;
          }}
          className="stage-tag absolute left-0 top-0"
        >
          <span className="stage-tag-ring" />
          <span className="stage-tag-line" />
          <span className="stage-tag-text hud">
            <span className="text-accent">{pad(i + 1)}</span> {tag.name}
            <span className="stage-tag-fact">{tag.detail}</span>
          </span>
        </div>
      ))}
    </div>
  );
};

const StageLabels = () => (
  <>
    <WorkLabels />
    <SkillLabels />
  </>
);

export default StageLabels;
