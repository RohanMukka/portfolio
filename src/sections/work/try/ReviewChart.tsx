import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { COLUMNS, PHONE_SHARE, REVIEWS_PER_DOT, days, dotAt, layOut, makeDots, type ChartLayout, type Dots } from "../../../lib/reviewChart";
import { PHONE } from "../../../lib/breakpoints";
import { motionPaused } from "../../../lib/motion";
import { useTheme } from "../../../lib/theme";
import { stageState } from "../../../stage/store";
import { beat, clamp01, smooth, useArrival } from "./dots";
import { TryPanel } from "./shared";

// What the chart says at each step. Every number is from ReviewGuard's saved
// results or counted from its data file (src/data/proof/).
const STEPS = [
  {
    title: "45,954 dates. All made up.",
    text: "In my copy of this fake-review data, every date is just the review's ID number, counted in minutes. That order gives the fakes away: a model scores 0.965 without reading a word.",
    score: "0.965",
    scoreOf: "from the date alone",
    next: "Take the date away",
    axis: ["First ID", "Last ID"],
  },
  {
    title: "No date, no shortcut.",
    text: "Now the model has to judge the reviews themselves, on businesses it has never seen. Fakes turn up everywhere, and the score falls to 0.73.",
    score: "0.73",
    scoreOf: "text and behaviour, no date",
    next: "Add what a platform knows",
    axis: ["Looks genuine", "Looks fake"],
  },
  {
    title: "Real signal, no leak.",
    text: "A platform knows how its businesses and reviewers usually behave. With that history and no labels, the fakes gather on one side and the score climbs to 0.917.",
    score: "0.917",
    scoreOf: "behaviour alone, no date",
    next: "",
    axis: ["Looks genuine", "Looks fake"],
  },
];

const RAIN_MS = 4200;
const STEP_MS = 1700;

type Move = { from: number; to: number; start: number; ms: number };

// ReviewGuard's reviews as dots. They rain down in the file's order when the
// chart comes into view, and rearrange as the visitor takes the date away.
// It draws only while dots are moving.
const ReviewChart = () => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [per] = useState(() => (window.matchMedia(PHONE).matches ? PHONE_SHARE : REVIEWS_PER_DOT));
  const dots = useRef<Dots | null>(null);
  const spots = useRef<Float32Array[]>([]);
  const move = useRef<Move | null>(null);
  const seen = useRef(false);
  const raf = useRef(0);
  const [layout, setLayout] = useState<ChartLayout | null>(null);
  const [step, setStep] = useState(0);
  const stepNow = useRef(0);
  const [rains, setRains] = useState(0);
  const theme = useTheme();
  const now = STEPS[step];

  // One picture: at rest, or `move` part of the way along. Returns whether
  // anything is still moving.
  const draw = useCallback(
    (time: number) => {
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      const d = dots.current;
      if (!el || !ctx || !d || !layout) return false;
      const ratio = el.width / layout.width;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, layout.width, layout.height);
      if (!seen.current) return false;
      // Nobody sees them move behind an open case study.
      if (stageState.covered) move.current = null;
      const m = move.current;
      const t = m ? clamp01((time - m.start) / m.ms) : 1;
      const to = spots.current[stepNow.current];
      const from = m && m.from >= 0 ? spots.current[m.from] : null;
      const size = layout.pitch * 0.8;
      const style = getComputedStyle(document.documentElement);
      for (const fake of [0, 1]) {
        ctx.fillStyle = style.getPropertyValue(fake ? "--dot-fake" : "--dot-genuine");
        for (let i = 0; i < d.count; i++) {
          if (d.fake[i] !== fake) continue;
          let x = to[i * 2];
          let y = to[i * 2 + 1];
          if (m && t < 1) {
            if (from) {
              const k = smooth(clamp01((t - beat(i, 1) * 0.45) / 0.55));
              const flight = k * (1 - k) * 4;
              x = from[i * 2] + (x - from[i * 2]) * k + (beat(i, 2) - 0.5) * 60 * flight;
              y = from[i * 2 + 1] + (y - from[i * 2 + 1]) * k - (beat(i, 3) - 0.2) * 50 * flight;
            } else {
              const fall = clamp01((t * 1.16 - d.column[0][i] / COLUMNS - beat(i, 1) * 0.012) / 0.13);
              if (fall === 0) continue;
              y = -10 + (y + 10) * fall * fall;
            }
          }
          ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
      if (m && t >= 1) move.current = null;
      return !!move.current;
    },
    [layout],
  );

  const run = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const tick = (time: number) => {
      if (draw(time)) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [draw]);

  // -1: from above, as rain.
  const go = useCallback((from: number, to: number) => {
    stepNow.current = to;
    move.current = motionPaused() ? null : { from, to, start: performance.now(), ms: from < 0 ? RAIN_MS : STEP_MS };
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth) setLayout(layOut({ width: el.clientWidth, height: el.clientHeight }, per));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [per]);

  // Where every dot stands in every step, once per size.
  useEffect(() => {
    const el = canvas.current;
    if (!layout || !el) return;
    const d = (dots.current ??= makeDots(per));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(layout.width * ratio);
    el.height = Math.round(layout.height * ratio);
    spots.current = STEPS.map((_, s) => {
      const at = new Float32Array(d.count * 2);
      for (let i = 0; i < d.count; i++) {
        const p = dotAt(layout, s, d.column[s][i], d.place[s][i], !!d.fake[i]);
        at[i * 2] = p.x;
        at[i * 2 + 1] = p.y;
      }
      return at;
    });
  }, [layout, per]);

  useEffect(() => {
    run();
    return () => cancelAnimationFrame(raf.current);
  }, [run, theme]);

  // The rain starts when the project arrives.
  const arrive = useCallback(() => {
    seen.current = true;
    go(-1, 0);
    run();
  }, [go, run]);
  useArrival(box, !!layout, arrive);

  const next = () => {
    go(step, step + 1);
    setStep(step + 1);
    run();
  };
  const again = () => {
    go(-1, 0);
    setStep(0);
    setRains(rains + 1);
    run();
  };

  const clean = { left: `${(days.clean.from / COLUMNS) * 100}%`, width: `${(days.clean.days / COLUMNS) * 100}%` };

  return (
    <TryPanel
      title={now.title}
      file="yelpchi.csv"
      href="https://github.com/RohanMukka/ReviewGuard/blob/88bcfb8/data/raw/yelpchi.csv"
      note={`Each dot is ${per} reviews, counted from the raw file,`}
    >
      <div className="mt-3 grid" aria-live="polite">
        {/* The longest text holds the space, so the chart never moves. */}
        {STEPS.map((s, i) => (
          <p key={s.score} className={`[grid-area:1/1] text-[15px] leading-relaxed text-primary-secondary ${i === step ? "" : "invisible"}`} aria-hidden={i !== step}>
            {s.text}
          </p>
        ))}
      </div>

      {/* data-act: what Runner reacts to (src/runner/scenes/work.ts). */}
      <div
        ref={box}
        data-act={step === 0 ? `rain ${rains}` : ["", "gust", "bat"][step]}
        role="img"
        aria-label={
          step === 0
            ? `${days.reviews.toLocaleString("en-US")} reviews as dots, in the order of their IDs. Fakes hang below the line all along it, except for ${days.clean.reviews.toLocaleString("en-US")} reviews in a row that hold none.`
            : now.text
        }
        className="relative mt-5 h-[250px]"
      >
        <canvas ref={canvas} className="absolute inset-0 w-full h-full" />
        <div className="absolute left-0 top-0" aria-hidden="true">
          <p className="font-display font-bold text-4xl md:text-5xl leading-[0.9] tracking-[-0.05em] text-primary-text tabular-nums">{now.score}</p>
          <p className={`mt-2 text-[13px] leading-snug text-primary-secondary ${step === 0 ? "max-w-[8rem]" : ""}`}>{now.scoreOf}</p>
        </div>
        {layout && (
          <div
            className={`absolute border-t border-accent pt-1.5 text-center text-[11px] md:text-xs font-medium leading-tight text-accent transition-opacity duration-500 ${step === 0 ? "" : "opacity-0"}`}
            style={{ ...clean, top: layout.line + layout.gap }}
            aria-hidden="true"
          >
            {days.clean.reviews.toLocaleString("en-US")} in a row,
            <br />
            no fakes
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 text-xs text-primary-secondary">
        <span>{now.axis[0]}</span>
        <span className="flex gap-4">
          {[["Genuine", "--dot-genuine"], ["Fake", "--dot-fake"]].map(([name, color]) => (
            <span key={name} className="inline-flex items-center gap-1.5">
              <i className="w-2 h-2 rounded-full" style={{ background: `var(${color})` }} /> {name}
            </span>
          ))}
        </span>
        <span>{now.axis[1]}</span>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        {now.next && (
          <button type="button" onClick={next} className="group inline-flex items-center gap-2 min-h-11 px-5 rounded-full bg-primary-text text-background text-sm font-semibold hover:opacity-90 transition-opacity">
            {now.next}
            <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={again} className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-primary-secondary hover:text-accent transition-colors">
          <RotateCcw size={14} aria-hidden="true" /> {step === 0 ? "Rain again" : "Start again"}
        </button>
      </div>
    </TryPanel>
  );
};

export default ReviewChart;
