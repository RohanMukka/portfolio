import React, { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { scrollToY } from "../../lib/smoothScroll";
import type { GameEvent, Outcome } from "./game";
import type { Stage } from "./Scene";

// The buttons and words of the footer's game. The game itself is game.ts;
// Scene.tsx draws it. Nothing starts until the visitor asks for it.

type Rules = typeof import("./game");
type View =
  | { at: "closed" }
  | { at: "race"; hint: boolean }
  | { at: "result"; level: number; you: number; rival: number; falls: number; best: boolean }
  | { at: "watch" }
  | { at: "watched"; runs: Outcome[] };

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

/** The finish, on paper. */
const Photo = ({ photo, you, rival }: { photo: HTMLCanvasElement; you: number; rival: number }) => {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let made = "";
    photo.toBlob((blob) => blob && setUrl((made = URL.createObjectURL(blob))), "image/jpeg", 0.9);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  if (!url) return null;
  return (
    <figure className="hidden lg:block absolute right-full top-2 mr-6 w-64 -rotate-3 rounded-sm bg-[#fbfaf6] p-2.5 pb-3 text-left text-[#1b1c33] shadow-2xl motion-safe:animate-[photo_0.5s_cubic-bezier(0.2,1.4,0.4,1)]">
      <img src={url} alt="Runner on the last A as the race ended" width={520} height={390} className="block w-full" />
      <figcaption className="mt-2 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold tabular-nums">You {s(you)}{rival ? ` · AI ${s(rival)}` : ""}</span>
        <a href={url} download="photo-finish.jpg" className="underline underline-offset-2 hover:text-[#b9480c]">Save</a>
      </figcaption>
    </figure>
  );
};

const did = (r: Outcome) => (r.time ? `across in ${s(r.time)}` : `still at the ${r.letter}`);

/** What the watching showed, and the training it came from. */
const Learned = ({ rules, runs }: { rules: Rules; runs: Outcome[] }) => {
  const { curve, generations, attempts, size } = rules;
  const last = runs[runs.length - 1];
  // Seconds to cross, quicker is lower; at the top, those that never got there.
  const W = 520;
  const H = 84;
  const top = 24;
  const x = (g: number) => 6 + (g / generations) * (W - 12);
  const y = (time: number) => 6 + ((top - (time || top)) / (top - 5)) * (H - 24);
  return (
    <>
      <p className="text-xl md:text-2xl font-semibold tracking-tight text-primary-text">Generation {last.generation}: {did(last)}.</p>
      <p className="mt-1 text-sm text-primary-secondary">
        {runs.slice(0, -1).reverse().map((r) => `Gen ${r.generation} ${did(r)}`).join(" · ")}
      </p>
      <p className="mt-3 text-sm text-primary-text">
        A small network, {size} numbers. Nobody showed it how to play: it tried small random changes and kept what got further, {attempts.toLocaleString("en-US")} tries over {generations} generations.
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Seconds to cross by generation. The first ${curve.findIndex((c) => c.time)} generations don't get across. ${runs.filter((r) => rules.curve[r.generation].time).map((r) => `Generation ${r.generation} takes ${s(curve[r.generation].time)}`).join(", ")}.`} className="mt-3 hidden sm:block w-full overflow-visible">
        <path d={curve.map((c, g) => `${g ? "L" : "M"}${x(g).toFixed(1)} ${y(c.time).toFixed(1)}`).join("")} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" className="text-primary-secondary" />
        {runs.map((r) => (
          <circle key={r.generation} cx={x(r.generation)} cy={y(curve[r.generation].time)} r="4" className="fill-accent" />
        ))}
        {rules.rivals.map((r, i) => (
          <text key={r.generation} x={x(r.generation) + (i === 1 ? -7 : 7)} y={y(r.time) + 13} textAnchor={i === 1 ? "end" : "start"} className="fill-primary-text text-xs tabular-nums">
            {r.generation}
          </text>
        ))}
      </svg>
      <p aria-hidden="true" className="mt-1 hidden sm:flex justify-between gap-3 whitespace-nowrap text-xs text-primary-secondary">
        <span>Gen 0</span>
        <span>Seconds to cross: lower is quicker, the top never got there</span>
        <span>Gen {generations}</span>
      </p>
    </>
  );
};

const Play = ({ stage, box, onOpen }: { stage: React.RefObject<Stage>; box: React.RefObject<HTMLDivElement | null>; onOpen: (open: boolean) => void }) => {
  const [view, setView] = useState<View>({ at: "closed" });
  const [said, setSaid] = useState("");
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);
  const rules = useRef<Rules | null>(null);
  const [level, setLevel] = useState(0);
  const clock = useRef<HTMLSpanElement>(null);
  const pad = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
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
    const { game, makeGame, rivals, makeMap } = { game: stage.current, ...r };
    const hear = (e: GameEvent) => {
      if (e.type === "swing") setView((v) => (v.at === "race" ? { ...v, hint: false } : v));
      else if (e.type === "over") {
        const before = readBest();
        // The first time across is no record yet.
        const best = before > 0 && e.you < before;
        if (best || !before) {
          try {
            localStorage.setItem(BEST, String(e.you));
          } catch {
            // storage blocked: no best time is kept
          }
        }
        // A moment to see him land, and to let go of the key.
        later.current = window.setTimeout(() => {
          // Its time, if it has got across since.
          const rival = stage.current.game?.ghosts[0]?.time || e.rival;
          const won = !e.rival || e.you < e.rival;
          setView({ at: "result", level: at, you: e.you, rival, falls: e.falls, best });
          setSaid(won ? `You beat generation ${rivals[at].generation} in ${s(e.you)}.` : `Generation ${rivals[at].generation} won in ${s(e.rival)}. You took ${s(e.you)}.`);
          // Beaten: the next one up is picked, and the button says so.
          if (won) setLevel(Math.min(at + 1, rivals.length - 1));
        }, 1350);
      } else if (e.type === "watched") {
        setView({ at: "watched", runs: e.runs });
        setSaid(e.runs.map((r) => `Generation ${r.generation}: ${did(r)}.`).join(" "));
      }
    };
    game.makeMap = makeMap;
    const made = makeGame(kind === "race" ? { race: Math.min(at, rivals.length - 1) } : { watch: true }, game.where(), hear);
    game.game = made;
    setPhoto(null);
    game.onPhoto = setPhoto;
    game.onFrame = (g) => {
      if (clock.current) clock.current.textContent = s(g.seconds);
    };
    setView(kind === "race" ? { at: "race", hint: true } : { at: "watch" });
    setSaid("");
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
    else if (view.at === "watch") closer.current?.focus({ preventScroll: true });
    else if (view.at === "result" || view.at === "watched") first.current?.focus({ preventScroll: true });
  }, [view.at]);

  const open = view.at !== "closed";
  useEffect(() => onOpen(open), [open, onOpen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      // Clicked beside the game: Space still swings, and doesn't scroll.
      else if (e.key === " " && pad.current && document.activeElement === document.body) {
        e.preventDefault();
        pad.current.focus({ preventScroll: true });
        if (!e.repeat) press(true);
      }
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
        <div className="absolute left-6 md:left-14 top-4 flex items-center gap-4 md:gap-6">
          <p aria-hidden="true" className="font-display font-bold text-xl md:text-4xl tracking-[-0.04em] leading-none text-primary-text">Race a small neural network</p>
          <button ref={opener} type="button" aria-label="Try it: race a small neural network" onClick={() => begin("race")} onPointerEnter={(e) => e.pointerType === "mouse" && stage.current.dare(true)} onPointerLeave={() => stage.current.dare(false)} onFocus={() => stage.current.dare(true)} onBlur={() => stage.current.dare(false)} className={`${MAIN} pointer-events-auto`}>
            Try it
          </button>
        </div>
      )}

      {view.at === "race" && (
        <button
          ref={pad}
          type="button"
          aria-label={`Race against the AI, generation ${generation}. Hold to swing, let go to fly.`}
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

      {/* Racing, in the top menu's place: it's out of the way by then. */}
      {busy && (
        <div className={`absolute inset-x-6 md:inset-x-14 top-3 flex items-center justify-between gap-4 ${view.at === "race" ? "lg:fixed z-20" : ""}`}>
          <p className="text-base font-medium text-primary-text">
            {view.at === "race" ? (
              view.hint ? (
                <>
                  Hold <span className="pointer-coarse:hidden">the mouse or Space </span>to swing, let go to fly. <span className="text-primary-secondary">First to the last A wins.</span>
                </>
              ) : (
                <>
                  You <span ref={clock} className="tabular-nums" />
                  <span className="text-primary-secondary">, AI generation {generation}</span>
                </>
              )
            ) : (
              <>
                <span ref={clock} className="tabular-nums" /> <span className="text-primary-secondary">Five points of its training, same start</span>
              </>
            )}
          </p>
          <button ref={closer} type="button" onClick={close} className={`${PLAIN} pointer-events-auto gap-1.5`}>
            <X size={15} aria-hidden="true" /> Close
          </button>
        </div>
      )}

      {(view.at === "result" || view.at === "watched") && (
        <div role="group" aria-label="Result" className="pointer-events-auto absolute left-1/2 top-1 -translate-x-1/2 w-[min(92vw,600px)] rounded-2xl border border-primary-text/15 bg-background p-5 md:p-6 text-center">
          {view.at === "result" && photo && <Photo photo={photo} you={view.you} rival={view.rival} />}
          {view.at === "result" ? (
            <>
              <p className="text-xl md:text-2xl font-semibold tracking-tight text-primary-text">
                {view.rival && view.you >= view.rival ? `Generation ${rivals[view.level].generation} got you.` : view.level === rivals.length - 1 ? "You beat the AI." : `You beat generation ${rivals[view.level].generation}.`}
              </p>
              <p className="mt-1 text-sm text-primary-secondary">
                You {s(view.you)}, {view.rival ? `it took ${s(view.rival)}` : "it's still out there"}.{view.falls ? ` The ground got you ${times(view.falls)}${view.rival && view.you >= view.rival ? " too" : ""}.` : ""}
                {view.best ? " Your best yet." : ""}
              </p>
            </>
          ) : (
            rules.current && <Learned rules={rules.current} runs={view.runs} />
          )}
          {rivals.length > 1 && (
            <div role="group" aria-label="Which AI to race" className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {rivals.map((r, i) => (
                <button key={r.generation} type="button" aria-pressed={i === level} onClick={() => setLevel(i)} className="min-h-11 px-3.5 rounded-full border border-primary-text/20 text-sm tabular-nums text-primary-text aria-pressed:border-accent transition-colors">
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
