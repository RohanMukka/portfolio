import React, { lazy, Suspense, useId } from "react";
import type { Project } from "../../data/projects";
import { diagrams } from "../../data/diagrams";

const Preview = lazy(() => import("../casestudy/Preview"));

// What a project looks like in Work: its system as a small world, or a
// type-only cover. Footage of it running is in its case study (InUse.tsx),
// large enough to read.
const W = 400;
const H = 300;

const Blueprint = ({ id }: { id: string }) => (
  <>
    <defs>
      <pattern id={id} width="20" height="20" patternUnits="userSpaceOnUse">
        <path d="M20,0 L0,0 L0,20" fill="none" stroke="var(--text-primary)" strokeOpacity="0.07" strokeWidth="1" />
      </pattern>
    </defs>
    <rect width={W} height={H} fill="var(--bg-elevated)" />
    <rect width={W} height={H} fill={`url(#${id})`} />
  </>
);

const TypeCover = ({ project }: { project: Project }) => {
  const gridId = useId();
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-full" role="img" aria-label={project.title}>
      <Blueprint id={gridId} />
      <text x="28" y="44" fill="var(--accent)" style={{ font: "700 10px var(--font-display)", letterSpacing: "0.25em" }}>
        {project.category.toUpperCase()}
      </text>
      <text
        x="26"
        y="200"
        fill="var(--text-primary)"
        style={{ font: `700 ${Math.min(46, 620 / project.title.length)}px var(--font-display)`, letterSpacing: "-0.05em" }}
      >
        {project.title}
      </text>
      <text x="28" y="240" fill="var(--text-secondary)" style={{ font: "500 13px var(--font-display)" }}>
        {project.tags.join("  ·  ")}
      </text>
    </svg>
  );
};

export const factFor = (project: Project) => diagrams[project.title]?.fact;

const ProjectVisual = ({ project }: { project: Project }) => {
  if (!diagrams[project.title]) return <TypeCover project={project} />;
  return (
    <Suspense fallback={null}>
      <Preview title={project.title} />
    </Suspense>
  );
};

export default ProjectVisual;
