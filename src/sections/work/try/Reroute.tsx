import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Ban } from "lucide-react";
import { CROWDED, full, GATES, project, type Gate } from "../../../lib/gates";
import { motionPaused } from "../../../lib/motion";
import { isSoftwareRendering } from "../../../lib/rendering";
import { currentTheme, useTheme } from "../../../lib/theme";
import { stageState } from "../../../stage/store";
import { useArrival, useNear } from "./dots";
import { TryPanel } from "./shared";
import type { Stadium } from "./world/stadium";

const Flat = lazy(() => import("./RerouteFlat"));

// SafeFlow's safety rule, to try: one gate of a stadium is nearly full, and
// the visitor chooses where its crowd goes. The gates are the project's own
// demo data; the stadium is world/stadium.ts.
const Reroute3D = ({ onFail }: { onFail: () => void }) => {
  const [to, setTo] = useState<Gate | null>(null);
  const result = to && project(CROWDED, to);
  const refused = !!result && "refused" in result;

  const view = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const pitch = useRef<HTMLSpanElement>(null);
  const stadium = useRef<Stadium | null>(null);
  const [ready, setReady] = useState(false);
  const theme = useTheme();
  const near = useNear(view);

  const pick = useCallback((g: Gate) => {
    if (g === CROWDED) return;
    setTo(g);
    stadium.current?.pick(GATES.indexOf(g), !!g.constraint);
  }, []);

  useEffect(() => {
    const el = view.current;
    if (!el || !near) return;
    let gone = false;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing";
    canvas.style.touchAction = "pan-y";
    el.prepend(canvas);
    import("./world/stadium").then(({ mountStadium }) => {
      if (gone) return;
      const inside = !!el.closest("[role=dialog]");
      const made = mountStadium(canvas, {
        theme: currentTheme(),
        // Nobody sees it move behind an open case study.
        still: () => motionPaused() || (stageState.covered && !inside),
        onPick: (g) => pick(GATES[g]),
        onGates: (at, middle) => {
          at.forEach(({ x, y }, g) => {
            const tag = tags.current[g];
            if (tag) tag.style.translate = `calc(${(x * el.clientWidth).toFixed(1)}px - 50%) calc(${(y * el.clientHeight).toFixed(1)}px - 50%)`;
          });
          if (pitch.current) pitch.current.style.translate = `${middle.x * el.clientWidth}px ${middle.y * el.clientHeight}px`;
        },
      });
      if (!made) return onFail();
      stadium.current = made;
      setReady(true);
    }, () => !gone && onFail());
    return () => {
      gone = true;
      stadium.current?.dispose();
      stadium.current = null;
      canvas.remove();
      setReady(false);
    };
  }, [near, onFail, pick]);

  useEffect(() => stadium.current?.theme(theme), [theme]);
  const arrive = useCallback(() => stadium.current?.arrive(), []);
  useArrival(view, ready, arrive);

  return (
    <TryPanel
      title={`Gate C is ${full(CROWDED)}% full. Where should the crowd go?`}
      file="main.py"
      href="https://github.com/RohanMukka/SafeFlow/blob/843e2d4fdf10aaf857a972b7f4b9eb701eee086f/server/main.py#L379"
      tight
    >
      <div data-act={!to ? "arrive" : !refused ? "safe" : to.constraint === "VIP only" ? "doorman" : "closed"}>
        <div ref={view} data-cursor-hint="Drag" className="relative -mx-5 md:-mx-7 mt-1 h-[270px] md:h-[295px] overflow-hidden select-none">
          {GATES.map((g, i) => (
            <span
              key={g.id}
              ref={(el) => {
                tags.current[i] = el;
              }}
              aria-hidden="true"
              className={`absolute left-0 top-0 grid place-items-center w-6 h-6 rounded-full text-xs font-bold pointer-events-none transition-opacity duration-500 ${ready ? "" : "opacity-0"} ${g === CROWDED ? "bg-accent text-background" : g === to ? "bg-primary-text text-background" : "bg-background text-primary-text border border-primary-text/30"}`}
            >
              {g.id}
            </span>
          ))}
          {/* Where Runner stands (src/runner/scenes/work.ts). */}
          <span ref={pitch} data-pitch className="absolute left-0 top-0 pointer-events-none" aria-hidden="true">
            <span className="pitch-shadow" />
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Gates">
          {GATES.map((g) => {
            const inside = (
              <>
                <span className="block text-sm font-semibold">Gate {g.id}</span>
                <span className={`block text-xs tabular-nums ${g === CROWDED ? "" : g === to ? "opacity-80" : "text-primary-secondary"}`}>{full(g)}% full</span>
              </>
            );
            return g === CROWDED ? (
              <div key={g.id} className="py-2 text-center text-accent">{inside}</div>
            ) : (
              <button
                key={g.id}
                type="button"
                aria-pressed={g === to}
                aria-label={`Send the crowd to Gate ${g.id}, ${full(g)}% full`}
                onClick={() => pick(g)}
                className={`py-2 rounded-xl border text-center transition-colors ${g === to ? "bg-primary-text text-background border-primary-text" : "border-primary-text/25 text-primary-text hover:border-accent"}`}
              >
                {inside}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 min-h-12 flex flex-wrap md:flex-nowrap items-center gap-x-4" aria-live="polite">
        {!to ? (
          <p className="text-sm leading-relaxed text-primary-secondary">Pick a gate. The rule answers before anyone is sent. Demo numbers from the project, one seat for every 50 fans.</p>
        ) : result && "refused" in result ? (
          <>
            <p className="flex items-center gap-2.5 shrink-0 font-display font-bold text-3xl tracking-[-0.04em] text-accent">
              <Ban size={24} aria-hidden="true" /> Refused
            </p>
            <p className="text-sm leading-relaxed text-primary-secondary">
              Gate {to.id} is {result.refused}. The agent can ask, but the server won&rsquo;t send anyone there.
            </p>
          </>
        ) : (
          result && (
            <>
              <p className="shrink-0 font-display font-bold text-3xl tracking-[-0.04em] text-primary-text">{result.safe ? "Safe" : "Too tight"}</p>
              <p className="text-sm leading-relaxed text-primary-secondary tabular-nums">
                Room for {result.room.toLocaleString("en-US")} more. At {result.inflow} fans a minute, Gate {to.id} fills in {result.minutes} minutes.
              </p>
            </>
          )
        )}
      </div>
    </TryPanel>
  );
};

const Reroute = () => {
  const [flat, setFlat] = useState(isSoftwareRendering);
  const onFail = useCallback(() => setFlat(true), []);
  if (!flat) return <Reroute3D onFail={onFail} />;
  return (
    <Suspense fallback={<div className="min-h-[36rem]" />}>
      <Flat />
    </Suspense>
  );
};

export default Reroute;
