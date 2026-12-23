import React, { useId, useState } from "react";
import { checkAnswer, THRESHOLD } from "../../../lib/answerCheck";
import { chip, TryPanel } from "./shared";

// From ReviewGuard's description on this page.
const SOURCE = "A timestamp alone scored 0.965 AUC, so dates were dropped and models were scored on businesses they never saw.";
const ANSWERS = [
  { label: "The truth", text: "Dates were dropped" },
  { label: "The opposite", text: "Dates were not dropped" },
  { label: "Nonsense", text: "Dates grow on tall trees" },
];

const LOOK = {
  found: "bg-[var(--dot-genuine)] text-white",
  missing: "border border-accent text-accent",
  ignored: "text-primary-tertiary line-through decoration-1",
};

// NexusRAG's answer check, to try: it compares words, so the visitor can
// see for themselves what it catches and what gets past it.
const AnswerCheck = () => {
  const [answer, setAnswer] = useState(ANSWERS[1].text);
  const id = useId();
  const { words, share, supported } = checkAnswer(answer, SOURCE);
  const opposite = supported && /\b(not|no|never|n't)\b/i.test(answer.replace(/n’t/g, "n't")) && share > 0;

  return (
    <TryPanel
      title="Can you fool its answer check?"
      file="hallucination.py"
      href="https://github.com/RohanMukka/NexusRAG/blob/15f7673f9ce9f3fd1229030c5680d2894afaa497/backend/app/services/hallucination.py#L51"
    >
      <p className="mt-5 hud text-primary-tertiary">The source</p>
      <p className="mt-1.5 text-[15px] leading-relaxed text-primary-secondary">{SOURCE}</p>

      <label htmlFor={id} className="block mt-5 hud text-primary-tertiary">An answer, yours or one of these</label>
      <input
        id={id}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        maxLength={90}
        autoComplete="off"
        spellCheck={false}
        className="mt-2 w-full rounded-xl border border-primary-text/20 bg-surface-subtle px-4 py-3 text-primary-text outline-none focus:border-accent transition-colors"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {ANSWERS.map((a) => (
          <button key={a.label} type="button" aria-pressed={answer === a.text} onClick={() => setAnswer(a.text)} className={chip(answer === a.text)}>
            {a.label}
          </button>
        ))}
      </div>

      <div className="mt-6" aria-live="polite">
        <p className="min-h-8 flex flex-wrap items-center gap-1.5 text-sm" aria-hidden="true">
          {words.map((w, i) => (
            <span key={i} className={`px-2 py-1 rounded-md ${LOOK[w.is]}`}>{w.text}</span>
          ))}
        </p>
        <div className="relative mt-4 h-1.5 rounded-full bg-primary-text/10" aria-hidden="true">
          <span className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-500" style={{ width: `${share * 100}%`, background: supported ? "var(--dot-genuine)" : "var(--accent)" }} />
          <span className="absolute -inset-y-1 w-0.5 bg-primary-text" style={{ left: `${THRESHOLD * 100}%` }} />
        </div>
        <p className="mt-4 flex items-baseline justify-between gap-4">
          <span className="font-display font-bold text-3xl md:text-4xl tracking-[-0.04em] text-primary-text">{supported ? "Supported" : "Not supported"}</span>
          <span className="text-sm text-primary-secondary tabular-nums">{Math.round(share * 100)}% of words found</span>
        </p>
        <p className="mt-2 min-h-[3em] text-sm leading-relaxed text-primary-secondary">
          {opposite
            ? "It skips “not”, so the opposite passes. A model that judges meaning would catch it."
            : supported
              ? "More than 40% of its words are in the source, which is all it asks."
              : "Too few of its words are in the source, so it’s flagged."}
        </p>
      </div>
    </TryPanel>
  );
};

export default AnswerCheck;
