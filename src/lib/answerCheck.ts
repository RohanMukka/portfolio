// NexusRAG's answer check, ported line for line from its
// backend/app/services/hallucination.py (check_claim_support), so the page
// runs the project's own rule: an answer counts as supported when more than
// 40% of its words, short common ones aside, are in the source.

const IGNORED = new Set(
  "the a an is are was were in on at to for of with by from and or but not this that it its as be has had have can will do does did been being would could should".split(" "),
);
export const THRESHOLD = 0.4;

export type Word = { text: string; is: "found" | "missing" | "ignored" };

export const checkAnswer = (answer: string, source: string) => {
  const has = new Set(source.toLowerCase().split(/\s+/).filter(Boolean));
  const words = answer.split(/\s+/).filter(Boolean).map((text): Word => {
    const word = text.toLowerCase();
    return { text, is: IGNORED.has(word) ? "ignored" : has.has(word) ? "found" : "missing" };
  });
  const counted = new Set(words.filter((w) => w.is !== "ignored").map((w) => w.text.toLowerCase()));
  const found = [...counted].filter((w) => has.has(w)).length;
  // An answer with nothing left to look up counts as supported, as there.
  const share = counted.size ? found / counted.size : 1;
  return { words, share, supported: counted.size === 0 || share > THRESHOLD };
};
