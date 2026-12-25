// Which of the tools in skills.ts each project uses, by the names there. Only
// what the project's own page on this site says (tags, stack or description),
// or what follows from it: a FastAPI service is Python, Express is Node.js.
export const usedIn: Record<string, string[]> = {
  ReviewGuard: ["Python", "PyTorch", "Scikit-learn", "NLP", "Model Evaluation"],
  NexusRAG: ["Python", "FastAPI", "Next.js", "Docker", "Gen AI", "LLMs", "RAG", "Hybrid Search (BM25)", "Model Evaluation"],
  SafeFlow: ["Python", "FastAPI", "React.js", "Google Cloud", "Gen AI", "LLMs"],
  MLFlowForge: ["Python", "PyTorch", "XGBoost", "SHAP", "MLflow", "Airflow", "FastAPI", "GitHub Actions"],
  "EduLens AI": ["TypeScript", "React.js", "PostgreSQL", "NLP", "Gen AI", "LLMs"],
  "Polarization Detection": ["Python", "NLP", "LLMs", "Model Evaluation"],
  JobForge: ["Python", "Redis", "FastAPI", "React.js", "Docker", "pytest", "Distributed Systems"],
  StreamSense: ["Python", "Kafka", "Redis", "PostgreSQL", "FastAPI", "Next.js", "Docker", "Distributed Systems"],
  JAI: ["TypeScript", "Next.js", "Gen AI", "LLMs"],
  "Emotion Recognition": ["Python"],
  "Diagnostic AI": ["Python", "Scikit-learn"],
  IPMS: ["React.js", "Node.js"],
  FeeAutomation: ["React.js", "Node.js", "SQL"],
  "Spend Smart": ["TypeScript", "React.js", "Firebase"],
  BEneFIT: ["React.js"],
  FitPrep: ["React.js", "JavaScript"],
  "Patient Assistant DB": ["Java", "SQL"],
};
