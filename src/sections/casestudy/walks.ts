import type { Kind } from "./system";

// The walk through each case study's system: the parts Runner stops at, in
// order, and what's said there. Every line comes from that project's entry
// in data/caseStudies.ts and its diagram, or from its code. `decision` takes
// the heading and the words from the case study's key decisions.

export type Stop = {
  at: string;
  /** Other parts lit with it. */
  with?: string[];
  decision?: number;
  title?: string;
  body?: string;
  /** What Runner does there (courier.ts). */
  act?: "waits" | "searches" | "reads" | "shows" | "proud" | "caught" | "points";
};
export type Walk = { heading: string; carries?: string; kinds: Record<string, Kind>; stops: Stop[] };

export const walks: Record<string, Walk> = {
  nexusrag: {
    heading: "Follow one question *through it*",
    kinds: { src: "docs", ui: "screen", router: "fork", dense: "cloud", fusion: "bars", sparse: "words", llm: "mind", check: "gate" },
    stops: [
      { at: "ui", title: "A question comes in", body: "The chat keeps five turns of conversation, so a follow-up question still makes sense.", act: "waits" },
      { at: "router", decision: 2, act: "points" },
      { at: "dense", with: ["src"], decision: 1, act: "searches" },
      { at: "fusion", with: ["dense", "sparse"], decision: 0, act: "reads" },
      { at: "llm", title: "Write the answer from what it found", body: "GPT-4o-mini gets the passages that came out on top, and the answer streams back to the chat.", act: "shows" },
      { at: "check", title: "Compare the answer with its sources", body: "Each claim's words are looked up in the sources. It can't yet catch a “not”, which you can try for yourself further down.", act: "caught" },
    ],
  },
  reviewguard: {
    heading: "Follow one review *through it*",
    kinds: { text: "docs", sem: "words", user: "people", beh: "bars", fusion: "mind" },
    stops: [
      { at: "text", decision: 1, act: "searches" },
      { at: "sem", title: "Turn the words into numbers", body: "TF-IDF picks out the words that matter, and SVD squeezes them into 256 dimensions.", act: "reads" },
      { at: "fusion", with: ["sem", "beh"], decision: 0, act: "points" },
      { at: "beh", decision: 3, act: "caught" },
      { at: "user", decision: 2, act: "searches" },
    ],
  },
  safeflow: {
    heading: "Follow one alarm *through it*",
    kinds: { ui: "screen", api: "gate", db: "store", sup: "mind", analysis: "mind", mitigation: "mind", comms: "mind", phoenix: "loop", report: "docs" },
    stops: [
      { at: "ui", title: "See the crowd build up", body: "The 3D command center gets the state of the stadium every half second, and the agents' reasoning as it streams.", act: "searches" },
      { at: "api", with: ["db"], decision: 2, act: "caught" },
      { at: "sup", title: "One supervisor, four specialists", body: "The supervisor runs the four agents one after another, each on its own job.", act: "points" },
      { at: "analysis", with: ["phoenix"], decision: 1, act: "reads" },
      { at: "mitigation", decision: 0, act: "proud" },
      { at: "comms", title: "Tell everyone, in their language", body: "Every alert goes out in English, Spanish and Portuguese.", act: "shows" },
      { at: "report", title: "Write down what happened", body: "The last agent writes the after-action report.", act: "reads" },
    ],
  },
  mlflowforge: {
    heading: "Follow one model *to production*",
    kinds: { ingest: "queue", validate: "gate", features: "bars", registry: "store", gate: "gate", train: "mind", serve: "screen", drift: "loop", retrain: "loop" },
    stops: [
      { at: "ingest", title: "Start with 284k transactions", body: "Airflow runs the pipeline from here to production, one step after another.", act: "waits" },
      { at: "validate", title: "Check the data first", body: "Great Expectations validates it before anything is trained.", act: "searches" },
      { at: "features", decision: 0, act: "points" },
      { at: "train", title: "Train two kinds of model", body: "One with XGBoost, one with PyTorch, both tracked in MLflow.", act: "reads" },
      { at: "gate", with: ["registry"], decision: 1, act: "proud" },
      { at: "serve", title: "Serve it", body: "The production model answers requests through FastAPI.", act: "shows" },
      { at: "drift", with: ["retrain"], decision: 2, act: "searches" },
    ],
  },
  edulens: {
    heading: "Follow one answer *through it*",
    kinds: { student: "people", gate: "gate", diag: "mind", sm2: "loop", remedy: "docs", bloom: "bars", teacher: "screen" },
    stops: [
      { at: "student", decision: 0, act: "waits" },
      { at: "gate", decision: 1, act: "searches" },
      { at: "diag", title: "Find the misconception", body: "The diagnostic agent reads the explanation for six types of misconception.", act: "reads" },
      { at: "bloom", title: "Grade how deep it goes", body: "A classifier places the explanation on Bloom's taxonomy, across four levels.", act: "points" },
      { at: "teacher", decision: 2, act: "shows" },
      { at: "remedy", with: ["sm2"], title: "Choose what comes next", body: "The next question adapts to the answer, and SM-2 schedules the review.", act: "proud" },
    ],
  },
  jobforge: {
    heading: "Follow one job *through it*",
    kinds: { api: "screen", streams: "queue", workers: "mind", dash: "screen", health: "loop", retry: "bars", dlq: "store" },
    stops: [
      { at: "api", title: "A job comes in", body: "FastAPI takes it and puts it on a Redis stream.", act: "waits" },
      { at: "streams", decision: 1, act: "points" },
      { at: "workers", with: ["health"], decision: 0, act: "proud" },
      { at: "retry", decision: 2, act: "searches" },
      { at: "dlq", title: "Set aside what keeps failing", body: "Failed jobs go to a dead-letter queue.", act: "caught" },
    ],
  },
  streamsense: {
    heading: "Follow one click *through it*",
    kinds: { prod: "people", kafka: "queue", cons: "bars", dlq: "docs", redis: "store", pg: "store", api: "fork", dash: "screen" },
    stops: [
      { at: "prod", title: "Synthetic clicks pour in", body: "Producers push e-commerce events, built for a target of 5,000 a second.", act: "waits" },
      { at: "kafka", with: ["dlq"], decision: 2, act: "searches" },
      { at: "cons", decision: 0, act: "points" },
      { at: "redis", with: ["pg"], decision: 1, act: "proud" },
      { at: "dash", with: ["api"], title: "Watch it live", body: "The dashboard asks for the latest numbers every 2 seconds.", act: "shows" },
    ],
  },
};
