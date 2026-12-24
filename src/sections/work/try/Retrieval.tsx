import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import { caseStudies } from "../../../data/caseStudies";
import { projects } from "../../../data/projects";
import type { Answer } from "../../../lib/ask";
import { caseStudyLink } from "../../../lib/caseStudyPath";
import { motionPaused } from "../../../lib/motion";
import { isSoftwareRendering } from "../../../lib/rendering";
import { currentTheme, useTheme } from "../../../lib/theme";
import { stageState } from "../../../stage/store";
import { useArrival, useNear } from "./dots";
import { chip, TryPanel } from "./shared";
import type { Library } from "./world/library";

const Flat = lazy(() => import("./RetrievalFlat"));

// The last one has no answer here, on purpose: the search is for words.
const QUESTIONS = ["What catches fake reviews?", "What uses Kafka?", "Can it cook?"];
const TYPED_MS = 550;

type Tools = typeof import("./world/library");
type Shown = { question: string; answer: Answer; times: number };

// NexusRAG beside its description: ask this site's own text a question. Its
// keyword search runs here (lib/ask.ts) and the pages act it out
// (world/library.ts).
const Retrieval3D = ({ onFail }: { onFail: () => void }) => {
  const view = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const library = useRef<Library | null>(null);
  const tools = useRef<Tools | null>(null);
  const typing = useRef(0);
  const [text, setText] = useState(QUESTIONS[0]);
  const [shown, setShown] = useState<Shown | null>(null);
  // What the page in front says: the answer, once it has landed.
  const [answer, setAnswer] = useState<Answer | null>(null);
  const asked = useRef<Answer | null>(null);
  const [ready, setReady] = useState(false);
  const theme = useTheme();
  const near = useNear(view);

  const show = useCallback((question: string, answer: Answer) => {
    asked.current = answer;
    library.current?.show(answer);
    setShown((was) => ({ question, answer, times: (was?.times ?? -1) + 1 }));
  }, []);
  const search = useCallback(
    (question: string) => {
      clearTimeout(typing.current);
      if (!tools.current || !question.trim()) return;
      show(question, tools.current.ask(question));
    },
    [show],
  );
  useEffect(() => () => clearTimeout(typing.current), []);

  useEffect(() => {
    const el = view.current;
    if (!el || !near) return;
    let gone = false;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 w-full h-full";
    el.prepend(canvas);
    import("./world/library")
      .then(async (all) => {
        const made = await all.mountLibrary(canvas, {
          theme: currentTheme(),
          // Nobody sees them move behind an open case study.
          still: () => motionPaused() || stageState.covered,
          // A page picked by hand comes forward with its first passage.
          onPick: (page) => show("", { looked: [], found: [{ page, passage: 0, score: 0 }] }),
          onLand: () => setAnswer(asked.current),
          onHover: (at) => {
            const t = tag.current;
            if (!t) return;
            t.style.opacity = at ? "1" : "0";
            if (!at) return;
            t.textContent = all.PAGES[at.page].title;
            t.style.translate = `calc(${Math.min(0.88, Math.max(0.12, at.x)) * el.clientWidth}px - 50%) calc(${Math.max(0.08, at.y) * el.clientHeight}px - 100%)`;
          },
        });
        if (gone) return made?.dispose();
        if (!made) return onFail();
        tools.current = all;
        library.current = made;
        search(QUESTIONS[0]);
        setReady(true);
      })
      .catch(() => !gone && onFail());
    return () => {
      gone = true;
      library.current?.dispose();
      library.current = null;
      canvas.remove();
      setReady(false);
    };
  }, [near, onFail, search, show]);

  useEffect(() => library.current?.theme(theme), [theme]);
  const arrive = useCallback(() => library.current?.arrive(), []);
  useArrival(view, ready, arrive);

  const best = answer?.found[0];
  const page = best && tools.current!.PAGES[best.page];
  const act = !shown ? "haul" : !shown.answer.found.length ? `opposite ${shown.times}` : shown.times === 0 ? "haul" : `truth ${shown.times}`;
  const github = page && projects.find((p) => p.title === page.title)?.links.github;

  return (
    <TryPanel
      title="Ask my projects a question"
      file="vector_store.py"
      href="https://github.com/RohanMukka/NexusRAG/blob/15f7673f9ce9f3fd1229030c5680d2894afaa497/backend/app/services/vector_store.py#L156"
      note="Its keyword search, BM25, run on this site’s text. The full one also matches meaning. From"
      tight
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          search(text);
        }}
        className="relative mt-3"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            clearTimeout(typing.current);
            if (next.trim().length > 2) typing.current = window.setTimeout(() => search(next), TYPED_MS);
          }}
          onFocus={(e) => e.target.select()}
          aria-label="A question about my projects"
          maxLength={90}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          className="w-full rounded-full border border-primary-text/20 bg-surface-subtle pl-5 pr-14 py-2.5 text-base text-primary-text outline-none focus:border-accent transition-colors"
        />
        <button type="submit" aria-label="Search" className="absolute right-1 inset-y-1 aspect-square grid place-items-center rounded-full bg-primary-text text-background hover:opacity-90 transition-opacity">
          <Search size={16} aria-hidden="true" />
        </button>
      </form>
      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Questions to try">
        {QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            aria-pressed={shown?.question === q}
            onClick={() => {
              setText(q);
              search(q);
            }}
            className={`${chip(shown?.question === q)} !min-h-8 !px-3 !text-[13px]`}
          >
            {q}
          </button>
        ))}
      </div>

      <div ref={view} data-act={act} className="relative -mx-5 md:-mx-7 h-[260px] md:h-[278px] overflow-hidden" aria-hidden="true">
        <span ref={tag} className="absolute left-0 top-0 px-2 py-0.5 rounded-md bg-background text-primary-text text-xs font-semibold whitespace-nowrap pointer-events-none opacity-0" />
      </div>

      <div className="min-h-24 transition-opacity" style={{ opacity: answer === shown?.answer ? 1 : 0.35 }} aria-live="polite">
        {page && best ? (
          <>
            <p className="flex items-baseline justify-between gap-4">
              <span className="font-display font-bold text-xl tracking-[-0.03em] text-primary-text">{page.title}</span>
              <a
                {...(caseStudies[page.title] ? caseStudyLink(page.title) : { href: github, target: "_blank", rel: "noopener noreferrer" })}
                className="group inline-flex items-center gap-1 text-[13px] font-medium text-primary-secondary hover:text-accent transition-colors"
              >
                {caseStudies[page.title] ? "Case study" : "Code"}
                <span className="sr-only"> for {page.title}</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </p>
            <p className="text-sm leading-relaxed text-primary-secondary line-clamp-4 md:line-clamp-3">
              {tools.current!.marked(page.passages[best.passage], answer.looked).map((piece, i) => (piece.hit ? <mark key={i} className="found">{piece.text}</mark> : piece.text))}
            </p>
          </>
        ) : (
          answer && (
            <>
              <p className="font-display font-bold text-xl tracking-[-0.03em] text-primary-text">Nothing here says that</p>
              <p className="mt-1 text-[15px] leading-relaxed text-primary-secondary">
                {answer.looked.length ? `None of the ${tools.current!.PAGES.length} projects has the word ${answer.looked.map((w) => `“${w}”`).join(" or ")}. A keyword search can’t guess what you meant, which is why the full one adds embeddings.` : "Those are all words the search skips. Try naming a tool or a topic."}
              </p>
            </>
          )
        )}
      </div>
    </TryPanel>
  );
};

const Retrieval = () => {
  const [flat, setFlat] = useState(isSoftwareRendering);
  const onFail = useCallback(() => setFlat(true), []);
  if (!flat) return <Retrieval3D onFail={onFail} />;
  return (
    <Suspense fallback={<div className="min-h-[36rem]" />}>
      <Flat />
    </Suspense>
  );
};

export default Retrieval;
