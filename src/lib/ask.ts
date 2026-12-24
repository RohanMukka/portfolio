import { caseStudies } from "../data/caseStudies";
import { projects } from "../data/projects";

// Questions about the projects, answered with a passage of this site's own
// text. It's the keyword half of NexusRAG's search: BM25 as its
// backend/app/services/vector_store.py uses it (rank_bm25's BM25Okapi, with
// that library's own settings). The half that matches meaning needs an
// embedding model, so it isn't here. Three things are added for questions
// typed by hand: punctuation goes, so do words like "what" and "the", and a
// plural finds its singular.

const K1 = 1.5;
const B = 0.75;
const EPSILON = 0.25;

const SKIPPED = new Set(
  "a an and any anything are as at be by can could did do does for from had has have he her his how i if in into is it its me my no not of on one or our she should so that the their them then there these they this to use used uses using was we were what when where which who whose why will with would you your about tell show know happen happens work works keep keeps project projects built build made make rohan rohan's".split(" "),
);

const root = (word: string) => (word.length > 3 && /[^su]s$/.test(word) ? word.slice(0, -1) : word);
const wordsOf = (text: string) => text.toLowerCase().replace(/[’']s\b/g, "").split(/[^a-z0-9.+#]+/).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean);
const terms = (text: string) => wordsOf(text).map(root);

export type Page = { title: string; tagline: string; passages: string[] };

const sentences = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-Z])/);
export const PAGES: Page[] = projects.map(({ title, tagline, description, tags }) => {
  const study = caseStudies[title];
  // Its score was on a random split, which isn't one to quote on its own.
  const plain = description.replace(/: about 90% on a random split/, "");
  return {
    title,
    tagline,
    passages: [...sentences(plain), ...(study ? sentences(study.summary) : []), ...(study ? study.decisions.map((d) => `${d.title}: ${d.body}`) : []), `Built with ${(study?.stack ?? tags).join(", ")}.`],
  };
});

// What's searched: each passage, with its project's name.
const chunks = PAGES.flatMap((page, p) => page.passages.map((text, i) => ({ page: p, passage: i, words: terms(`${page.title} ${text}`) })));
const long = chunks.reduce((n, c) => n + c.words.length, 0) / chunks.length;
const counts = chunks.map(({ words }) => words.reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map<string, number>()));
const idf = (() => {
  const holds = new Map<string, number>();
  for (const c of counts) for (const w of c.keys()) holds.set(w, (holds.get(w) ?? 0) + 1);
  const all = [...holds].map(([w, n]) => [w, Math.log(chunks.length - n + 0.5) - Math.log(n + 0.5)] as const);
  // Words in more than half of the passages get a little instead of less than nothing.
  const floor = (EPSILON * all.reduce((n, [, v]) => n + v, 0)) / all.length;
  return new Map(all.map(([w, v]) => [w, v < 0 ? floor : v]));
})();

export type Answer = {
  /** The words it looked for. */
  looked: string[];
  /** Pages from the best match on, with the passage that matched. */
  found: { page: number; passage: number; score: number }[];
};

export const ask = (question: string): Answer => {
  const looked = [...new Set(wordsOf(question).filter((w) => !SKIPPED.has(w)))];
  const best = new Map<number, { page: number; passage: number; score: number }>();
  chunks.forEach(({ page, passage, words }, i) => {
    let score = 0;
    for (const w of looked.map(root)) {
      const n = counts[i].get(w) ?? 0;
      if (n) score += ((idf.get(w) ?? 0) * n * (K1 + 1)) / (n + K1 * (1 - B + (B * words.length) / long));
    }
    if (score > (best.get(page)?.score ?? 0)) best.set(page, { page, passage, score });
  });
  return { looked, found: [...best.values()].sort((a, b) => b.score - a.score) };
};

/** A passage in pieces, those that matched marked. */
export const marked = (text: string, looked: string[]) => {
  const wanted = new Set(looked.map(root));
  return text.split(/([A-Za-z0-9.+#]*[A-Za-z0-9+#])/).filter(Boolean).map((piece) => ({ text: piece, hit: wanted.has(root(piece.toLowerCase())) }));
};
