import React, { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { scrollToY } from "../../lib/smoothScroll";
import type { GameEvent } from "./game";
import type { Stage } from "./Scene";

// The buttons and words of the footer's game. The game itself is game.ts;
// Scene.tsx draws it. Nothing starts until the visitor asks for it.

type Rules = typeof import("./game");
type View =
  | { at: "closed" }
  | { at: "race"; hint: boolean }
  | { at: "result"; level: number; you: number; rival: number; falls: number; best: boolean }
  | { at: "watch"; line: string; from: number; of: number }
  | { at: "watched" };

const BEST = "swing-best";
const readBest = () => {
  try {
    return Number(localStorage.getItem(BEST)) || 0;
  } catch {
    return 0;
  }
};
const s = (t: number) => `${t.toFixed(1)} s`;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

const PILL = "inline-flex items-center justify-center min-h-11 px-5 rounded-full text-sm font-semibold transition-colors whitespace-nowrap";
const MAIN = `${PILL} bg-primary-text text-background hover:opacity-90`;
const PLAIN = `${PILL} border border-primary-text/25 bg-background text-primary-text hover:border-accent hover:text-accent`;

const Play = ({ stage, box }: { stage: React.RefObject<Stage>; box: React.RefObject<HTMLDivElement | null> }) => {
  const [view, setView] = useState<View>({ at: "closed" });
  const [said, setSaid] = useState("");
  const [failed, setFailed] = useState(false);
  const rules = useRef<Rules | null>(null);
  const [level, setLevel] = useState(0);
  const clock = useRef<HTMLSpanElement>(null);
  const pad = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const later = useRef(0);
  const busy = view.at === "race" || view.at === "watch";

  const press = useCallback(
    (down: boolean) => {
      stage.current.game?.press(down);
      if (down) stage.current.wake();
    },
    [stage],
  );

  const begin = async (kind: "race" | "watch", at = level) => {
    window.clearTimeout(later.current);
    let r = rules.current;
    try {
      r ??= rules.current = await import("./game");
    } catch {
      setFailed(true);
      return;
    }
    const { game, makeGame, snapshots, generations, rivals, makeMap } = { game: stage.current, ...r };
    const hear = (e: GameEvent) => {
      if (e.type === "swing") setView((v) => (v.at === "race" ? { ...v, hint: false } : v));
      else if (e.type === "over") {
        const before = readBest();
        const best = !before || e.you < before;
        if (best) {
          try {
            localStorage.setItem(BEST, String(e.you));
          } catch {
            // storage blocked: no best time is kept
          }
        }
        // A moment to see him land, and to let go of the key.
        later.current = window.setTimeout(() => {
          // Its time, if it has got across since.
          const rival = stage.current.game?.rival?.time || e.rival;
          const won = !e.rival || e.you < e.rival;
          setView({ at: "result", level: at, you: e.you, rival, falls: e.falls, best });
          setSaid(won ? `You won in ${s(e.you)}.` : `The AI won in ${s(e.rival)}. You took ${s(e.you)}.`);
          // Beaten: the next one up is picked, and the button says so.
          if (won) setLevel(Math.min(at + 1, rivals.length - 1));
        }, 1100);
      } else if (e.type === "try") {
        const line = `Generation ${snapshots[e.index].generation}`;
        setView({ at: "watch", line, from: e.index + 1, of: snapshots.length });
      } else if (e.type === "tried") {
        const line = `Generation ${snapshots[e.index].generation}: ${!e.moved ? "it never jumped." : e.across ? `across in ${s(e.time)}${e.falls ? `, fell ${times(e.falls)}` : ", no falls"}.` : e.falls ? `fell ${times(e.falls)}, got as far as the ${e.letter}.` : `got as far as the ${e.letter} and stayed there.`}`;
        setView({ at: "watch", line, from: e.index + 1, of: snapshots.length });
        setSaid(line);
      } else if (e.type === "watched") {
        setView({ at: "watched" });
        setSaid(`Same rules, ${generations} generations apart.`);
      }
    };
    game.makeMap = makeMap;
    const made = makeGame(kind === "race" ? { race: Math.min(at, rivals.length - 1) } : { watch: true }, game.where(), hear);
    game.game = made;
    game.onFrame = (g) => {
      if (clock.current) clock.current.textContent = s(g.seconds);
    };
    if (kind === "race") setView({ at: "race", hint: true });
    // The whole city in view, clear of the top menu.
    const el = box.current;
    if (el) {
      const { top, bottom } = el.getBoundingClientRect();
      if (top < 64 || bottom > window.innerHeight) scrollToY(window.scrollY + bottom - window.innerHeight + Math.min(40, Math.max(0, window.innerHeight - (bottom - top) - 72)));
    }
    game.wake();
  };

  const close = useCallback(() => {
    window.clearTimeout(later.current);
    stage.current.game?.leave();
    stage.current.wake();
    setView({ at: "closed" });
    setSaid("");
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  }, [stage]);

  // The keyboard follows: onto the swing while racing, onto the first button
  // of a result.
  useEffect(() => {
    if (view.at === "race") pad.current?.focus({ preventScroll: true });
    else if (view.at === "result" || view.at === "watched") first.current?.focus({ preventScroll: true });
  }, [view.at]);

  const open = view.at !== "closed";
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const letGo = () => press(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", letGo);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", letGo);
    };
  }, [open, close, press]);
  useEffect(() => () => window.clearTimeout(later.current), []);

  const swings = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";
  // A key still held from the swing mustn't press the button it lands on.
  const noRepeat = (e: React.KeyboardEvent) => e.repeat && swings(e) && e.preventDefault();
  const rivals = rules.current?.rivals ?? [];
  const generation = rivals[Math.min(level, rivals.length - 1)]?.generation;

  if (failed) return null;
  return (
    <div className="absolute inset-0 pointer-events-none" onKeyDown={noRepeat}>
      <p className="sr-only" role="status">{said}</p>

      {!open && (
        <button ref={opener} type="button" onClick={() => begin("race")} className={`${PLAIN} pointer-events-auto absolute left-6 md:left-14 top-3`}>
          Can you beat my AI?
        </button>
      )}

      {view.at === "race" && (
        <button
          ref={pad}
          type="button"
          aria-label="Hold to swing, let go to fly"
          className="pointer-events-auto absolute inset-0 w-full cursor-pointer touch-none select-none [-webkit-touch-callout:none] focus-visible:outline-offset-[-3px]"
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            press(true);
          }}
          onPointerUp={() => press(false)}
          onPointerCancel={() => press(false)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (!swings(e)) return;
            e.preventDefault();
            if (!e.repeat) press(true);
          }}
          onKeyUp={(e) => {
            if (!swings(e)) return;
            e.preventDefault();
            press(false);
          }}
          onBlur={() => press(false)}
        />
      )}

      {busy && (
        <div className="absolute inset-x-6 md:inset-x-14 top-3 flex items-center justify-between gap-4">
          <p className="text-base font-medium text-primary-text">
            {view.at === "race" ? (
              view.hint ? (
                "Hold to swing, let go to fly"
              ) : (
                <>
                  <span ref={clock} className="tabular-nums" /> <span className="text-primary-secondary">against generation {generation}</span>
                </>
              )
            ) : (
              <>
                {view.line} <span className="text-primary-secondary tabular-nums">{view.from} of {view.of}</span>
              </>
            )}
          </p>
          <button type="button" onClick={close} className={`${PLAIN} pointer-events-auto gap-1.5`}>
            <X size={15} aria-hidden="true" /> Close
          </button>
        </div>
      )}

      {(view.at === "result" || view.at === "watched") && (
        <div role="group" aria-label="Result" className="pointer-events-auto absolute left-1/2 top-1 -translate-x-1/2 w-[min(92vw,600px)] rounded-2xl border border-primary-text/15 bg-background p-5 md:p-6 text-center">
          {view.at === "result" ? (
            <>
              <p className="text-xl md:text-2xl font-semibold tracking-tight text-primary-text">{!view.rival || view.you < view.rival ? "You beat my AI." : "My AI got you."}</p>
              <p className="mt-1 text-sm text-primary-secondary">
                You {s(view.you)}
                {view.falls ? `, fell ${times(view.falls)}` : ""}. Generation {rivals[view.level].generation} {view.rival ? s(view.rival) : "is still out there"}.{view.best ? " Your best yet." : ` Your best: ${s(readBest())}.`}
              </p>
            </>
          ) : (
            <>
              <p className="text-xl md:text-2xl font-semibold tracking-tight text-primary-text">Same rules, {rules.current?.generations} generations apart.</p>
              <p className="mt-1 text-sm text-primary-secondary">Nobody showed it how. It tried {rules.current?.attempts.toLocaleString("en-US")} times and kept what worked.</p>
            </>
          )}
          {rivals.length > 1 && (
            <div role="group" aria-label="Which AI to race" className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {rivals.map((r, i) => (
                <button key={r.generation} type="button" aria-pressed={i === level} onClick={() => setLevel(i)} className="min-h-11 px-3.5 rounded-full border border-primary-text/20 text-sm tabular-nums text-primary-text aria-pressed:border-accent aria-pressed:text-accent transition-colors">
                  <span className="sr-only">Generation {r.generation}, </span>
                  <span aria-hidden="true">Gen {r.generation} · </span>
                  {s(r.time)}
                </button>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button ref={first} type="button" onClick={() => begin("race")} className={MAIN}>{view.at === "result" && view.level === level ? "Race again" : `Race generation ${generation}`}</button>
            <button type="button" onClick={() => begin("watch")} className={PLAIN}>Watch it learn</button>
            <button type="button" onClick={close} className={PLAIN}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Play;
