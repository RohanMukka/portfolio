// Renders the pictures a shared link shows (LinkedIn, Slack, X...), 1200 x
// 630: public/og.jpg is the site's own first screen, with the name in dots
// and Runner on it, and public/og/<slug>.jpg has each case study's first
// number beside its system as the case study draws it. Run it again whenever
// that copy or those drawings change:
//
//   npm run og
//
// Chrome comes from CHROME_PATH (or the usual install place), and
// SOFTWARE_GL=1 is for a machine without a graphics card, as in
// scripts/perf/budgets.mjs.
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const CHROME =
  process.env.CHROME_PATH ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "/usr/bin/google-chrome";
const GL_FLAGS = process.env.SOFTWARE_GL ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [];
const SIZE = { width: 1200, height: 630 };
const PHOTO = { type: "jpeg", quality: 88 };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Vite serves the site's own code, so the pictures can't say anything else.
const vite = await createServer({ server: { port: 4391 }, logLevel: "error" });
await vite.listen();
const site = "http://localhost:4391";
const { caseStudies } = await vite.ssrLoadModule("/src/data/caseStudies.ts");
const { projects } = await vite.ssrLoadModule("/src/data/projects.ts");
const { walks } = await vite.ssrLoadModule("/src/sections/casestudy/walks.ts");
const { diagrams } = await vite.ssrLoadModule("/src/data/diagrams.ts");

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** The hero, laid out as on a laptop and larger for a small picture. */
const home = async (tab) => {
  await tab.setViewport({ ...SIZE, deviceScaleFactor: 1 });
  await tab.evaluateOnNewDocument(() => localStorage.setItem("theme", "dark"));
  await tab.goto(`${site}/?full`);
  await tab.addStyleTag({
    content: `
    #hero a, #hero .absolute:has(.scroll-cue), vite-error-overlay { display: none !important; }
    #hero [data-hero-copy] > div:first-child { max-width: none; }
    #hero [data-hero-copy] p { font-size: 50px !important; }
    #hero [data-hero-copy] p + p { display: none; }
    #hero .hud span { font-size: 21px !important; letter-spacing: 0.06em !important; }`,
  });
  // The name has formed, and Runner has crossed it and caught his breath.
  await tab.waitForFunction(() => document.querySelector("[data-runner] canvas")?.style.display === "", { timeout: 90_000 });
  await sleep(Number(process.env.OG_WAIT ?? 15000));
};

/** A case study's name and first number, with its system beside them. */
const study = async (tab, title, { slug, numbers }) => {
  await tab.setViewport({ ...SIZE, deviceScaleFactor: 1 });
  await tab.goto(`${site}/robots.txt`);
  const { tagline } = projects.find((p) => p.title === title);
  const [first] = numbers;
  await tab.evaluate(
    async ({ html, diagram, kinds }) => {
      document.documentElement.dataset.theme = "dark";
      document.head.innerHTML = '<link rel="stylesheet" href="/index.css">';
      document.body.innerHTML = html;
      const [{ paint }, { layOut }, { eyeOf, fitted }] = await Promise.all(["paint", "system", "view"].map((name) => import(`/src/sections/casestudy/${name}.ts`)));
      const canvas = document.querySelector("canvas");
      const [width, height] = [1200, 630];
      const system = layOut(diagram, kinds, 3.15, 4);
      await Promise.all(["700 40px 'Inter Tight'", "400 20px Inter", "italic 40px 'Instrument Serif'"].map((f) => document.fonts.load(f)));
      const view = fitted(system.parts, { ...system.middle, dist: 90, yaw: 0.34, pitch: 0.74, ox: 0.71, oy: 0.52, lens: 7 }, width, height, { x: 640, y: 530 });
      const c = canvas.getContext("2d");
      paint(c, { system, eye: eyeOf(view, width, height), theme: "dark", width, height, built: system.parts.map(() => 1), lit: system.parts.map((_, i) => (i ? 0 : 1)), roadLit: system.roads.map(() => 0), time: 2, names: true });
    },
    {
      diagram: diagrams[title],
      kinds: walks[slug].kinds,
      html: `<style>
        html, body { width: 1200px; height: 630px; margin: 0; overflow: hidden; }
        canvas { position: absolute; inset: 0; }
        .words { position: absolute; left: 56px; top: 52px; bottom: 52px; width: 520px; display: flex; flex-direction: column; color: #f8fafc; }
        .words p { margin: 0; }
        .who { font: 700 30px/1 "Inter Tight"; letter-spacing: -0.03em; }
        .who span { font: 400 22px/1 Inter; letter-spacing: 0; color: #cbd5e1; margin-left: 14px; }
        h1 { margin: auto 0 0; font: 700 ${title.length > 10 ? 82 : 98}px/0.95 "Inter Tight"; letter-spacing: -0.055em; white-space: nowrap; }
        .tag { margin-top: 14px !important; font: italic 400 42px/1.05 "Instrument Serif"; color: #f97316; }
        .number { margin: auto 0 0 !important; }
        .number strong { display: block; font: 700 76px/1 "Inter Tight"; letter-spacing: -0.045em; white-space: nowrap; }
        .number span { display: block; margin-top: 10px; max-width: 400px; font: 400 23px/1.35 Inter; color: #cbd5e1; }
      </style>
      <div class="backdrop" style="position:absolute;inset:0"></div>
      <canvas width="1200" height="630"></canvas>
      <div class="words">
        <p class="who">Rohan Mukka<span>Software engineer</span></p>
        <h1>${escape(title)}</h1><p class="tag">${escape(tagline)}</p>
        <p class="number"><strong>${escape(first.value)}</strong><span>${escape(first.label)}</span></p>
      </div>`,
    },
  );
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GL_FLAGS });
try {
  fs.mkdirSync("public/og", { recursive: true });
  const shoot = async (out, fill) => {
    const tab = await browser.newPage();
    await fill(tab);
    await tab.screenshot({ path: path.resolve(out), ...PHOTO });
    await tab.close();
    console.log(`wrote ${out}`);
  };
  await shoot("public/og.jpg", home);
  for (const [title, about] of Object.entries(caseStudies)) await shoot(`public/og/${about.slug}.jpg`, (tab) => study(tab, title, about));
} finally {
  await browser.close();
  await vite.close();
}
