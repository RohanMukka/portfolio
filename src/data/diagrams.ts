// System diagrams for the Work section, drawn from each repo's README.
// Nodes sit on a 3 × 4 grid (col 0–2, row 0–3; halves allowed). An edge runs
// vertical-then-horizontal by default; "hv" goes horizontal first.

export interface DiagramNode {
  id: string;
  label: string;
  sub?: string;
  col: number;
  row: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
  route?: "vh" | "hv";
}

export interface Diagram {
  fact: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export const diagrams: Record<string, Diagram> = {
  NexusRAG: {
    fact: "Dense and BM25 retrieval, fused with RRF",
    nodes: [
      { id: "src", label: "Sources", sub: "PDF · CSV · web", col: 0, row: 0 },
      { id: "ui", label: "Chat UI", sub: "Next.js · streaming", col: 1, row: 0 },
      { id: "router", label: "Query router", sub: "classify · rewrite", col: 1, row: 1 },
      { id: "dense", label: "Dense", sub: "ChromaDB", col: 0, row: 2 },
      { id: "fusion", label: "RRF fusion", sub: "rank merge", col: 1, row: 2 },
      { id: "sparse", label: "Sparse", sub: "BM25", col: 2, row: 2 },
      { id: "llm", label: "LLM", sub: "context · stream", col: 1, row: 3 },
      { id: "check", label: "Source check", sub: "word overlap", col: 2, row: 3 },
    ],
    edges: [
      { from: "src", to: "dense" },
      { from: "ui", to: "router" },
      { from: "router", to: "dense", route: "hv" },
      { from: "router", to: "sparse", route: "hv" },
      { from: "dense", to: "fusion" },
      { from: "sparse", to: "fusion" },
      { from: "fusion", to: "llm" },
      { from: "llm", to: "check" },
    ],
  },
  StreamSense: {
    fact: "Built for a target of 5,000 events a second",
    nodes: [
      { id: "prod", label: "Producers", sub: "target 5k/s", col: 0, row: 0 },
      { id: "kafka", label: "Kafka", sub: "6 partitions", col: 1, row: 0 },
      { id: "cons", label: "Consumers", sub: "1m · 5m · 15m", col: 2, row: 0 },
      { id: "dlq", label: "Dead letters", sub: "bad events", col: 1, row: 1 },
      { id: "redis", label: "Redis", sub: "hot counters", col: 2, row: 1 },
      { id: "pg", label: "PostgreSQL", sub: "cold history", col: 1, row: 2 },
      { id: "api", label: "FastAPI", sub: "REST", col: 2, row: 2 },
      { id: "dash", label: "Dashboard", sub: "live · 2s poll", col: 2, row: 3 },
    ],
    edges: [
      { from: "prod", to: "kafka" },
      { from: "kafka", to: "cons" },
      { from: "kafka", to: "dlq" },
      { from: "cons", to: "redis" },
      { from: "redis", to: "api" },
      { from: "api", to: "pg" },
      { from: "api", to: "dash" },
    ],
  },
  JobForge: {
    fact: "A task queue built from scratch on Redis Streams",
    nodes: [
      { id: "api", label: "FastAPI", sub: "+ WebSocket", col: 0, row: 0.5 },
      { id: "streams", label: "Streams", sub: "high · normal · low", col: 1, row: 0.5 },
      { id: "workers", label: "Workers", sub: "3 × 4 async", col: 2, row: 0.5 },
      { id: "dash", label: "Dashboard", sub: "React · live", col: 0, row: 1.5 },
      { id: "health", label: "Health", sub: "reclaims stale", col: 1, row: 1.5 },
      { id: "retry", label: "Retries", sub: "backoff ZSET", col: 2, row: 1.5 },
      { id: "dlq", label: "Dead letters", sub: "failed jobs", col: 2, row: 2.5 },
    ],
    edges: [
      { from: "api", to: "streams" },
      { from: "streams", to: "workers" },
      { from: "api", to: "dash" },
      { from: "health", to: "streams" },
      { from: "workers", to: "retry" },
      { from: "retry", to: "dlq" },
    ],
  },
  MLFlowForge: {
    fact: "Fraud models must clear 0.70 AP to ship",
    nodes: [
      { id: "ingest", label: "Ingest", sub: "284k transactions", col: 0, row: 0.5 },
      { id: "validate", label: "Validate", sub: "Great Expectations", col: 1, row: 0.5 },
      { id: "features", label: "Features", sub: "SMOTE · scaling", col: 2, row: 0.5 },
      { id: "registry", label: "Registry", sub: "staging → prod", col: 0, row: 1.5 },
      { id: "gate", label: "Quality gate", sub: "AP ≥ 0.70", col: 1, row: 1.5 },
      { id: "train", label: "Train", sub: "XGBoost · PyTorch", col: 2, row: 1.5 },
      { id: "serve", label: "Serve", sub: "FastAPI", col: 0, row: 2.5 },
      { id: "drift", label: "Drift", sub: "Evidently · PSI", col: 1, row: 2.5 },
      { id: "retrain", label: "Retrain", sub: "on drift", col: 2, row: 2.5 },
    ],
    edges: [
      { from: "ingest", to: "validate" },
      { from: "validate", to: "features" },
      { from: "features", to: "train" },
      { from: "train", to: "gate" },
      { from: "gate", to: "registry" },
      { from: "registry", to: "serve" },
      { from: "serve", to: "drift" },
      { from: "drift", to: "retrain" },
      { from: "retrain", to: "train" },
    ],
  },
  "EduLens AI": {
    fact: "6 misconception types across 4 Bloom's levels",
    nodes: [
      { id: "student", label: "Student", sub: "explains it", col: 0, row: 0.5 },
      { id: "gate", label: "Gatekeeper", sub: "agent", col: 1, row: 0.5 },
      { id: "diag", label: "Diagnostic", sub: "agent", col: 2, row: 0.5 },
      { id: "sm2", label: "Spaced review", sub: "SM-2", col: 0, row: 1.5 },
      { id: "remedy", label: "Remediation", sub: "adaptive", col: 1, row: 1.5 },
      { id: "bloom", label: "Bloom's level", sub: "classifier", col: 2, row: 1.5 },
      { id: "teacher", label: "Teacher view", sub: "live WebSocket", col: 2, row: 2.5 },
    ],
    edges: [
      { from: "student", to: "gate" },
      { from: "gate", to: "diag" },
      { from: "diag", to: "bloom" },
      { from: "bloom", to: "remedy" },
      { from: "remedy", to: "sm2" },
      { from: "bloom", to: "teacher" },
    ],
  },
  // From its description in projects.ts.
  "Polarization Detection": {
    fact: "Four approaches compared across 22 languages",
    nodes: [
      { id: "data", label: "22 languages", sub: "SemEval 2026 Task 9", col: 0, row: 1.5 },
      { id: "mbert", label: "mBERT", col: 1, row: 0 },
      { id: "mt5", label: "mT5", col: 1, row: 1 },
      { id: "lora", label: "LoRA adapters", col: 1, row: 2 },
      { id: "llm", label: "LLM prompting", col: 1, row: 3 },
      { id: "best", label: "Generalized best", sub: "multilingual LoRA", col: 2, row: 1.5 },
    ],
    edges: [
      { from: "data", to: "mbert" },
      { from: "data", to: "mt5" },
      { from: "data", to: "lora" },
      { from: "data", to: "llm" },
      { from: "mbert", to: "best", route: "hv" },
      { from: "mt5", to: "best", route: "hv" },
      { from: "lora", to: "best", route: "hv" },
      { from: "llm", to: "best", route: "hv" },
    ],
  },
  SafeFlow: {
    fact: "Agents never write to the database themselves",
    nodes: [
      { id: "ui", label: "Command center", sub: "React · 3D stadium", col: 0, row: 0 },
      { id: "api", label: "Gateway", sub: "FastAPI · safety rule", col: 1, row: 0 },
      { id: "db", label: "MongoDB Atlas", sub: "gates · stewards", col: 2, row: 0 },
      { id: "sup", label: "Supervisor", sub: "ADK · sequential", col: 1, row: 1 },
      { id: "analysis", label: "Analysis", sub: "reads past traces", col: 0, row: 2 },
      { id: "mitigation", label: "Mitigation", sub: "reroute · dispatch", col: 1, row: 2 },
      { id: "comms", label: "Comms", sub: "EN · ES · PT", col: 2, row: 2 },
      { id: "phoenix", label: "Phoenix", sub: "OTel traces", col: 0, row: 3 },
      { id: "report", label: "Post-mortem", sub: "after-action report", col: 2, row: 3 },
    ],
    edges: [
      { from: "ui", to: "api" },
      { from: "api", to: "db" },
      { from: "api", to: "sup" },
      { from: "sup", to: "analysis", route: "hv" },
      { from: "sup", to: "mitigation" },
      { from: "sup", to: "comms", route: "hv" },
      { from: "phoenix", to: "analysis" },
      { from: "comms", to: "report" },
    ],
  },
  "Spend Smart": {
    fact: "A budget simulator, one event card a month",
    nodes: [
      { id: "budget", label: "Budget", sub: "rent · food · savings", col: 0, row: 1 },
      { id: "card", label: "Event card", sub: "one a month", col: 1, row: 1 },
      { id: "month", label: "Month end", sub: "tax · interest", col: 2, row: 1 },
      { id: "score", label: "Score", sub: "tips · PDF", col: 2, row: 2 },
      { id: "ui", label: "React app", sub: "TypeScript · Recharts", col: 0, row: 2.5 },
      { id: "auth", label: "Firebase", sub: "sign-in", col: 1, row: 2.5 },
    ],
    edges: [
      { from: "budget", to: "card" },
      { from: "card", to: "month" },
      { from: "month", to: "score" },
      { from: "ui", to: "budget" },
      { from: "ui", to: "auth" },
    ],
  },
  ReviewGuard: {
    fact: "0.805 business-level AUC on unseen businesses",
    nodes: [
      { id: "text", label: "Review text", sub: "YelpCHI", col: 0, row: 1 },
      { id: "sem", label: "Text branch", sub: "TF-IDF · SVD 256", col: 1, row: 1 },
      { id: "user", label: "Reviewer", sub: "+ business", col: 0, row: 2 },
      { id: "beh", label: "Behavior", sub: "19 features", col: 1, row: 2 },
      { id: "fusion", label: "Fusion MLP", sub: "focal loss", col: 2, row: 1.5 },
    ],
    edges: [
      { from: "text", to: "sem" },
      { from: "user", to: "beh" },
      { from: "sem", to: "fusion", route: "hv" },
      { from: "beh", to: "fusion", route: "hv" },
    ],
  },
};
