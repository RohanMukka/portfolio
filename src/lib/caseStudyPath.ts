import type React from "react";
import { caseStudies } from "../data/caseStudies";

// Each case study has its own address, /work/<slug>, so it can be shared
// with its own preview: the build writes a page per case study
// (scripts/pages.ts). It still opens over the page. The older #/work/<slug>
// links keep working.
const PATH = /^\/work\/([\w-]+)\/?$/;
const HASH = /^#\/work\/([\w-]+)$/;
const CHANGED = "casestudy";

export const casePath = (title: string) => `/work/${caseStudies[title].slug}`;

export const slugFromAddress = () => {
  const old = HASH.exec(location.hash)?.[1];
  if (old) history.replaceState(null, "", `/work/${old}${location.search}`);
  return PATH.exec(location.pathname)?.[1] ?? null;
};

export const openCaseStudy = (title: string) => {
  history.pushState(null, "", casePath(title) + location.search);
  window.dispatchEvent(new Event(CHANGED));
};

/** Opens a case study over the page, but leaves "open in a new tab" to the browser. */
export const caseStudyLink = (title: string) => ({
  href: casePath(title),
  onClick: (e: React.MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openCaseStudy(title);
  },
});

/** Calls back when the address may name another case study, or none. */
export const onCaseStudyChange = (fn: () => void) => {
  const events = [CHANGED, "popstate", "hashchange"];
  events.forEach((name) => window.addEventListener(name, fn));
  return () => events.forEach((name) => window.removeEventListener(name, fn));
};
