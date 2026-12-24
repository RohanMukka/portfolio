import React, { useCallback, useState } from "react";
import { checkAnswer } from "../../../lib/answerCheck";
import Pages from "./Pages";
import { chip, TryPanel } from "./shared";

// From ReviewGuard's description on this page.
const SOURCE = "A timestamp alone scored 0.965 AUC, so dates were dropped";
const ANSWERS = [
  { label: "The truth", text: "Dates were dropped" },
  { label: "The opposite", text: "Dates were not dropped" },
];

// NexusRAG beside its description, one thing at a time: the pages, the
// passages that match, then the answer check. Its case study has the full
// check, where visitors type their own answer (AnswerCheck).
const Retrieval = () => {
  const [found, setFound] = useState(false);
  const [answer, setAnswer] = useState(ANSWERS[0]);
  const [asked, setAsked] = useState(false);
  const onFound = useCallback(() => setFound(true), []);
  const { supported } = checkAnswer(answer.text, SOURCE);
  const verdict = supported ? "Supported" : "Not supported";
  const why = answer === ANSWERS[0] ? "Its words are in the source." : "It skips “not”, so the opposite passes too.";

  return (
    <TryPanel
      title="Find the passage, check the answer"
      file="hallucination.py"
      href="https://github.com/RohanMukka/NexusRAG/blob/15f7673f9ce9f3fd1229030c5680d2894afaa497/backend/app/services/hallucination.py#L51"
    >
      <Pages onFound={onFound} />
      <div data-act={!asked ? "haul" : answer === ANSWERS[0] ? "truth" : "opposite"} inert={!found} className={`transition-[opacity,translate] duration-700 ${found ? "" : "opacity-0 translate-y-3"}`}>
        <p className="mt-3 text-[15px] leading-relaxed text-primary-secondary">
          <span className="text-accent">Source:</span> {SOURCE}.
        </p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="An answer to check">
          {ANSWERS.map((a) => (
            <button key={a.label} type="button" aria-pressed={answer === a} onClick={() => {
                setAnswer(a);
                setAsked(true);
              }} className={chip(answer === a)}>
              {a.label}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          <p className="mt-4 font-display font-bold text-2xl md:text-[1.75rem] leading-tight tracking-[-0.03em] text-primary-text">&ldquo;{answer.text}&rdquo;</p>
          <p className="mt-1.5 min-h-[3em] md:min-h-0 text-[15px] leading-relaxed text-primary-secondary">
            <span className="font-semibold text-primary-text">{verdict}.</span> {why}
          </p>
        </div>
      </div>
    </TryPanel>
  );
};

export default Retrieval;
