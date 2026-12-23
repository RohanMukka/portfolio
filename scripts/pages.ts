import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { caseStudies } from "../src/data/caseStudies";
import { projects } from "../src/data/projects";

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// After the build, writes dist/work/<slug>/index.html for each case study:
// the same page, with that project's title, description and preview picture
// (public/og/<slug>.png, from scripts/og/render.mjs). Link previews and search
// engines read those without running any script.
export const caseStudyPages = (site: string): Plugin => ({
  name: "case-study-pages",
  apply: "build",
  writeBundle({ dir }) {
    const home = fs.readFileSync(path.join(dir!, "index.html"), "utf8");
    for (const [title, study] of Object.entries(caseStudies)) {
      const project = projects.find((p) => p.title === title)!;
      const url = `${site}/work/${study.slug}`;
      const name = `${title}: ${project.tagline} · Rohan Mukka`;
      // Every tag has to be found, so a change to index.html can't quietly
      // leave these pages with the home page's preview.
      const swap = (html: string, find: RegExp, put: string) => {
        if (!find.test(html)) throw new Error(`case-study-pages: ${find} isn't in index.html`);
        return html.replace(find, () => put);
      };
      const meta = (html: string, key: string, value: string) =>
        swap(html, new RegExp(`<meta (property|name)="${key}" content="[^"]*" ?/>`), `<meta ${key.startsWith("og:") ? "property" : "name"}="${key}" content="${attr(value)}" />`);
      let page = swap(home, /<title>[^<]*<\/title>/, `<title>${attr(name)}</title>`);
      page = swap(page, /<link rel="canonical" href="[^"]*" ?\/>/, `<link rel="canonical" href="${url}" />`);
      page = meta(page, "description", project.description);
      page = meta(page, "og:url", url);
      page = meta(page, "og:title", name);
      page = meta(page, "og:description", project.description);
      page = meta(page, "og:image", `${site}/og/${study.slug}.png`);
      page = meta(page, "og:image:alt", `${title}: ${project.tagline}`);
      const out = path.join(dir!, "work", study.slug);
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(path.join(out, "index.html"), page);
    }
  },
});
