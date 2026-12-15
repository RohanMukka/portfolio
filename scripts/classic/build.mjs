// Builds the classic site (the page without the 3D stage: `main` as it was
// before the 3D redesign merged into it, commit a860d17)
// into public/classic/, so it ships with this one at /classic/. index.html
// sends visitors without a graphics card there (see its first script).
//
//   npm run classic            builds a860d17
//   npm run classic -- <ref>   builds another branch, tag or commit
//
// The output is committed: Vercel builds only one branch, so it can't build
// the old site itself.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const REF = process.argv[2] ?? "a860d17";
const OUT = path.join(ROOT, "public", "classic");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-classic-"));
const SITE = "https://portfolio-rohan03.vercel.app";

const run = (cmd, args, cwd = ROOT) => execFileSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
// The shell on Windows (for npm.cmd) splits arguments at spaces.
const quote = (s) => (process.platform === "win32" ? `"${s}"` : s);
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();

const sha = git("rev-parse", "--short", REF);
console.log(`classic: building ${REF} (${sha}) in ${TMP}`);
// The ref's files, copied out of git (a worktree can't be removed reliably
// inside a OneDrive folder).
for (const file of git("ls-tree", "-r", "-z", "--name-only", REF).split("\0").filter(Boolean)) {
  const to = path.join(TMP, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, execFileSync("git", ["show", `${REF}:${file}`], { cwd: ROOT, maxBuffer: 64 << 20 }));
}
try {
  run("npm", ["ci", "--no-audit", "--no-fund"], TMP);
  run("npx", ["vite", "build", "--base", "/classic/", "--outDir", quote(OUT), "--emptyOutDir"], TMP);
} finally {
  try {
    fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5 });
  } catch {
    console.warn(`classic: couldn't remove ${TMP}; delete it by hand`);
  }
}

// Google's ownership check belongs to the site's root only.
for (const f of fs.readdirSync(OUT)) if (/^google[0-9a-f]+\.html$/.test(f)) fs.rmSync(path.join(OUT, f));

// Fixes to the built files, which `main` can't take without a merge.
const assets = path.join(OUT, "assets");
for (const f of fs.readdirSync(assets).filter((f) => f.endsWith(".js"))) {
  const file = path.join(assets, f);
  const code = fs.readFileSync(file, "utf8");
  const fixed = code
    // An absolute path that skips the base; this site's /projects has no PNG.
    .replaceAll('"/projects/', '"/classic/projects/')
    // The Monkeytype key in `main` is revoked; don't ship it again.
    .replace(/ApeKey [A-Za-z0-9_-]+/g, "ApeKey revoked");
  if (fixed !== code) fs.writeFileSync(file, fixed);
}

// Search engines should treat the 3D page as the one page.
const html = path.join(OUT, "index.html");
fs.writeFileSync(
  html,
  fs
    .readFileSync(html, "utf8")
    .replace(
      /(<meta charset="UTF-8" \/>)/,
      `$1\n    <!-- Built from ${REF === sha ? sha : `${REF} (${sha})`} by scripts/classic/build.mjs; don't edit by hand. -->\n    <link rel="canonical" href="${SITE}/" />`,
    ),
);
console.log(`classic: done, ${path.relative(ROOT, OUT)}`);
