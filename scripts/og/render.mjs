// Renders the pictures a shared link shows (LinkedIn, Slack, X...), 1200 x
// 630, in the site's own fonts and dark colours: public/og.png, with the
// name and the claim, and public/og/<slug>.png for each case
// study, with its first number. Run it again whenever that copy changes:
//
//   npm run og
//
// Chrome comes from CHROME_PATH (or the usual install place), as in
// scripts/perf/budgets.mjs.
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

// Inlined, since a page set from a string may not read local files.
const font = (file) => `data:font/woff2;base64,${fs.readFileSync(path.resolve("public/fonts", file)).toString("base64")}`;
const CHROME =
  process.env.CHROME_PATH ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "/usr/bin/google-chrome";

// Vite reads the site's own TypeScript, so the pictures can't say anything else.
const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { caseStudies } = await vite.ssrLoadModule("/src/data/caseStudies.ts");
const { projects } = await vite.ssrLoadModule("/src/data/projects.ts");
await vite.close();

const page = (body, css) => `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @font-face { font-family: "Inter"; src: url("${font("inter-latin.woff2")}") format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "Inter Tight"; src: url("${font("inter-tight-latin.woff2")}") format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "Instrument Serif"; src: url("${font("instrument-serif-italic-latin.woff2")}") format("woff2"); font-style: italic; }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 1200px; height: 630px; }
  body {
    position: relative; overflow: hidden; color: #f8fafc; font-family: "Inter", sans-serif;
    background: radial-gradient(70% 90% at 78% 30%, #17204a 0%, transparent 70%), radial-gradient(70% 80% at 20% 80%, #1d1440 0%, transparent 70%), #0a0a0d;
  }
  .name { position: absolute; left: 64px; top: 52px; font: 700 34px/1 "Inter Tight"; letter-spacing: -0.04em; }
  .role { position: absolute; right: 64px; top: 56px; font-size: 24px; line-height: 1; color: #cbd5e1; }
  em { font-family: "Instrument Serif", serif; font-style: italic; font-weight: 400; letter-spacing: 0; color: #f97316; }
  ${css}
</style>
</head>
<body>${body}</body>
</html>`;

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// The first screen: the name, the brand line and the claim.
const home = () => `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @font-face { font-family: "Inter"; src: url("${font("inter-latin.woff2")}") format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "Inter Tight"; src: url("${font("inter-tight-latin.woff2")}") format("woff2"); font-weight: 100 900; }
  @font-face { font-family: "Instrument Serif"; src: url("${font("instrument-serif-italic-latin.woff2")}") format("woff2"); font-style: italic; }
  @font-face { font-family: "JetBrains Mono"; src: url("${font("jetbrains-mono-latin.woff2")}") format("woff2"); font-weight: 100 900; }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 1200px; height: 630px; }
  body {
    position: relative;
    overflow: hidden;
    background: radial-gradient(90% 70% at 70% 40%, #16161f 0%, #0a0a0d 70%);
    color: #f8fafc;
    font-family: "Inter", sans-serif;
  }
  .corner { position: absolute; width: 22px; height: 22px; border-color: rgba(248, 250, 252, 0.4); border-style: solid; border-width: 0; }
  .tl { top: 32px; left: 36px; border-top-width: 1.5px; border-left-width: 1.5px; }
  .tr { top: 32px; right: 36px; border-top-width: 1.5px; border-right-width: 1.5px; }
  .bl { bottom: 32px; left: 36px; border-bottom-width: 1.5px; border-left-width: 1.5px; }
  .br { bottom: 32px; right: 36px; border-bottom-width: 1.5px; border-right-width: 1.5px; }
  .hud {
    position: absolute; top: 62px; left: 72px; right: 72px;
    display: flex; justify-content: space-between;
    font-family: "JetBrains Mono", monospace; font-size: 15px; font-weight: 500;
    letter-spacing: 0.18em; text-transform: uppercase; color: #94a3b8;
  }
  .dot { color: #f97316; }
  h1 {
    position: absolute; left: 66px; top: 150px;
    font-family: "Inter Tight", sans-serif; font-weight: 800;
    font-size: 176px; line-height: 0.82; letter-spacing: -0.055em;
  }
  .line {
    position: absolute; left: 72px; right: 72px; top: 372px; height: 4px; border-radius: 4px;
    background: linear-gradient(90deg, #3b6cff, #e0457b 55%, #ff7a3d);
  }
  .claim {
    position: absolute; left: 72px; bottom: 74px;
    font-family: "Inter Tight", sans-serif; font-weight: 600;
    font-size: 46px; letter-spacing: -0.035em; line-height: 1.05;
  }
  .claim em { font-family: "Instrument Serif", serif; font-style: italic; font-weight: 400; letter-spacing: 0; color: #f97316; }
  .url {
    position: absolute; right: 72px; top: 398px;
    font-family: "JetBrains Mono", monospace; font-size: 15px; letter-spacing: 0.12em; color: #94a3b8;
  }
</style>
</head>
<body>
  <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
  <div class="hud"><span>AI / ML engineer</span><span><span class="dot">●</span> Available for work</span></div>
  <h1>Rohan Mukka</h1>
  <div class="line"></div>
  <p class="claim">I build <em>AI systems</em> that can prove they work.</p>
  <p class="url">portfolio-rohan03.vercel.app</p>
</body>
</html>`;

const project = (title, study) => {
  const { tagline } = projects.find((p) => p.title === title);
  const [first] = study.numbers;
  return page(
    `<p class="name">Rohan Mukka</p><p class="role">AI/ML engineer</p>
     <div class="what"><h1>${escape(title)}</h1><p><em>${escape(tagline)}</em></p></div>
     <div class="number"><strong>${escape(first.value)}</strong><span>${escape(first.label)}</span></div>`,
    `.what { position: absolute; left: 60px; top: 158px; right: 64px; }
     .what h1 { font: 700 148px/0.95 "Inter Tight"; letter-spacing: -0.055em; }
     .what p { margin-top: 18px; font-size: 52px; line-height: 1.05; }
     .number { position: absolute; left: 64px; right: 64px; bottom: 56px; padding-top: 30px; border-top: 2px solid rgb(248 250 252 / 0.18); display: flex; align-items: center; gap: 32px; }
     .number strong { font: 700 92px/0.9 "Inter Tight"; letter-spacing: -0.05em; white-space: nowrap; }
     .number span { font-size: 28px; line-height: 1.3; color: #cbd5e1; max-width: 620px; }`,
  );
};

const pictures = [
  ["public/og.png", home()],
  ...Object.entries(caseStudies).map(([title, study]) => [`public/og/${study.slug}.png`, project(title, study)]),
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
try {
  fs.mkdirSync("public/og", { recursive: true });
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  for (const [out, html] of pictures) {
    await tab.setContent(html, { waitUntil: "load" });
    const missing = await tab.evaluate(async () => {
      const faces = ["700 1em 'Inter Tight'", "italic 1em 'Instrument Serif'", "400 1em 'Inter'", "500 1em 'JetBrains Mono'"];
      await Promise.all(faces.map((f) => document.fonts.load(f)));
      return faces.filter((f) => !document.fonts.check(f));
    });
    if (missing.length) throw new Error(`fonts didn't load: ${missing.join(", ")}`);
    await tab.screenshot({ path: path.resolve(out), type: "png" });
    console.log(`wrote ${out}`);
  }
} finally {
  await browser.close();
}
