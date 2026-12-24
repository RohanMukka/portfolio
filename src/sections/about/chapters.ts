// About's copy. Every fact is from the résumé or projects.ts.

export const TITLE = "Six years,\n*two countries.*";

export const INTRO =
  "I'm Rohan. I studied computer science in Hyderabad, took an ML internship the summer I graduated, and crossed the world to Oklahoma for the M.S. I now work at the university as a software engineer. This is the path, and what I built along it.";

export type Chapter = {
  when: string;
  where: string;
  heading: string;
  body: string;
};

export const CHAPTERS: Chapter[] = [
  {
    when: "2020 — 2024",
    where: "Hyderabad",
    heading: "Computer science in Hyderabad, with a minor in AI/ML.",
    body: "Four years at CVR College of Engineering, finished at 9.1/10. One of my last projects there was a diagnostic system that tries medical rules first and falls back to a learned model when they can't decide.",
  },
  {
    when: "Summer 2024",
    where: "Internpe, remote",
    heading: "An ML engineering internship, the summer I graduated.",
    body: "I tuned predictive models in Python, TensorFlow and scikit-learn until they were 20% more accurate, and reworked their preprocessing so they trained 15% faster.",
  },
  {
    when: "2024 — 2026",
    where: "Oklahoma",
    heading: "Then across the world, for the M.S. at Oklahoma.",
    body: "Class projects became systems: OU's internship management system with a team, BEneFIT's ETH-staked fitness goals, and the RAG, streaming and MLOps work above.",
  },
  {
    when: "2026 — now",
    where: "University of Oklahoma",
    heading: "Software Engineer.",
    body: "Since July 2026 I build Python automation, REST APIs and dashboards for the identity and access systems that serve 35,000+ students, faculty and staff, and I cut the latency of their SQL reports by 40%. From January to May I was a student programmer there, rebuilding a department's website with Python and React.",
  },
  {
    when: "Alongside",
    where: "Research",
    heading: "22 languages, and four emotions read from EEG.",
    body: "A SemEval 2026 Task 9 study with Kamal Poshala and Kushi Reddy Kankar compared mBERT, mT5, LoRA adapters and LLM prompting on polarization; multilingual LoRA generalized best. The EEG model fuses a random forest with a CNN: about 90% on a random split. Testing it on people it has never seen is next.",
  },
];
