// Logos are local SVGs in public/icons, in each brand's colour, made from the
// simple-icons package (CC0). Only the tools named in the Skills sentence
// show one (on hover); tools without a logo there show none.
export interface SkillGroup { category: string; items: { name: string; icon?: string }[] }

const icon = (slug: string) => `${import.meta.env.BASE_URL}icons/${slug}.svg`;

// The résumé's lists, in its order, with what the projects also use.
export const skillGroups: SkillGroup[] = [
  {
    category: "Languages",
    items: [
      { name: "Python", icon: icon("python") },
      { name: "Java", icon: icon("openjdk") },
      { name: "C++", icon: icon("cplusplus") },
      { name: "Go" },
      { name: "JavaScript" },
      { name: "TypeScript", icon: icon("typescript") },
      { name: "C#" },
      { name: "SQL" },
      { name: "Bash" },
      { name: "PowerShell" }
    ]
  },
  {
    category: "AI and ML",
    items: [
      { name: "PyTorch", icon: icon("pytorch") },
      { name: "TensorFlow", icon: icon("tensorflow") },
      { name: "Scikit-learn", icon: icon("scikitlearn") },
      { name: "XGBoost" },
      { name: "NLP" },
      { name: "Gen AI" },
      { name: "LLMs" },
      { name: "RAG" },
      { name: "Hybrid Search (BM25)" },
      { name: "SHAP" }
    ]
  },
  {
    category: "MLOps",
    items: [
      { name: "AI Infra" },
      { name: "Model Evaluation" },
      { name: "MLflow" },
      { name: "Airflow", icon: icon("apacheairflow") }
    ]
  },
  {
    category: "Backend and web",
    items: [
      { name: "FastAPI", icon: icon("fastapi") },
      { name: "Flask" },
      { name: "Django" },
      { name: "Spring Boot" },
      { name: "Node.js", icon: icon("nodedotjs") },
      { name: "React.js", icon: icon("react") },
      { name: "Next.js", icon: icon("nextdotjs") },
      { name: "REST APIs" },
      { name: "gRPC" },
      { name: "Kafka", icon: icon("apachekafka") },
      { name: "Microservices" }
    ]
  },
  {
    category: "Cloud and DevOps",
    items: [
      { name: "AWS" },
      { name: "Google Cloud", icon: icon("googlecloud") },
      { name: "Firebase" },
      { name: "Docker", icon: icon("docker") },
      { name: "Kubernetes", icon: icon("kubernetes") },
      { name: "GitHub", icon: icon("github") },
      { name: "GitHub Actions" },
      { name: "GitLab" },
      { name: "CI/CD" },
      { name: "Linux" }
    ]
  },
  {
    category: "Data and foundations",
    items: [
      { name: "PostgreSQL" },
      { name: "Redis" },
      { name: "Oracle" },
      { name: "Data structures and algorithms" },
      { name: "Distributed Systems" },
      { name: "pytest" },
      { name: "Agile/Scrum" }
    ]
  }
];
