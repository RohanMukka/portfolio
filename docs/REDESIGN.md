# Portfolio redesign: handoff notes

Everything a new chat needs to pick up the 3D redesign where the last one
left off. Keep this file current: update "Where it stands" and the plan
after every step.

## Where it stands

- The redesign was merged into `main` on 2026-12-15 (the owner's word), so
  the 3D site is live at https://portfolio-rohan03.vercel.app (deployed by
  Vercel from `main`). Machines without a GPU get the same page with a
  still picture (lite mode). Redesign work still starts on `rohan/hero-redesign-wip` and
  reaches `main` only when the owner approves.
- The page is one 3D story: a fixed WebGL stage behind every section where
  ~24k particles take a new shape per section (data stream → project network
  → About haze → ring around Contact's "Let's talk."). Dark theme by default;
  light theme kept. The page is Hero, Work, About, Skills, Credentials,
  Contact. Entries below are in the order things happened; where two
  disagree, the later one wins.
- Steps 1 (cinematic lens), 2 (camera flight), 3 (scroll-pinned scenes),
  4 (playable particles), 5 (3D transitions) and 6 (custom cursor) are
  done and approved. Step 7 (real project media) is built and waits for
  the owner's review; the owner will record more projects locally.
- Review fixes (approved): a five-reviewer audit found six critical bugs,
  now fixed. Work's stacked tour captions blocked each
  other's buttons (only the active caption takes the pointer now, the rest
  are `inert`); the Monkeytype ApeKey was in the client bundle (now behind
  `api/monkeytype.ts`, key in the `MONKEYTYPE_APE_KEY` env var; the old key
  must be rotated); tabbing into About scrolled its sticky box sideways for
  good (`overflow: clip`, and focus scrolls the page to the panel); the
  2.25 MB portrait PNG is now a 9 KB 224px WebP and the intro no longer
  waits on it; the particles' shaders compile with `compileAsync` before the
  first frame (the intro waits on `stageReady`) instead of blocking for
  1.2 s; and the case study traps focus, makes the page inert and hands
  focus back on close (it renders in a portal on `<body>`).

- Second audit (2026-10-16): `docs/AUDIT-2026-10-16.md`. The six fixes
  hold on the branch (the live site still ships the Monkeytype key until
  `main` is merged; rotate it). Re-scored 55/100. It proposes steps A–F
  (correctness and a11y debt, a demand-driven render loop, X-Ray mode with
  telemetry, live project stops, safe zones, load path), each waiting on
  the owner's go-ahead.
- **Audit Step A** (correctness and a11y debt) is done and approved by the
  owner (2026-10-29), committed on the branch but not pushed. Each item was
  checked on a production build in headless Chrome:
  - The hero name hand-off waits for a drawn frame (`scene.ts` `handOffName`,
    `firstFrame`); on slow 3G + 4× CPU the name never leaves the screen (it
    used to vanish for ~1.2 s), and the canvas fades in only once it has
    drawn.
  - `src/lib/useModal.ts` (inert outside, Tab wrap, Escape, focus back) runs
    the case study and the phone menu. The menu is now a dialog, carries a
    Resume link, and closes itself if the window grows past phone size.
  - The floating Resume is an `<a download>`: the download starts on the
    click (it waited 3.5 s), keyboards reach it, and it's named. The floating
    buttons are inert until they show, and phones no longer get them (they
    covered the tour's Code button and the email).
  - The More-work preview sits above (or below) its row and never covers it;
    it no longer starts in the top-left corner.
  - Tour captions take input only while mostly showing (no clickable
    7%-opacity buttons); the ticks are named "01 NexusRAG" etc.; dragging
    to spin no longer selects text.
  - The hero line and the Skills sentence reach screen readers as one
    sentence each (`sr-only` copy, animated words `aria-hidden`). The total
    of single-word text leaves went 224 → 152; the rest are words that stand
    alone (tags, nav links, numbers), so the audit's "< 40" target was the
    wrong measure.
  - The case study's diagram packets (SMIL) pause off screen: 60 → ~2
    layouts/s with the diagram out of view.
  - `src/lib/breakpoints.ts`: the stage uses the page's lg breakpoint, so
    768–1023 px puts shapes above the text as on phones. Some overlap is
    left (More work, Credentials) for Step E's safe zones.
  - Skill logos are local SVGs in `public/icons` (from the simple-icons
    package, in brand colours) instead of Wikimedia hotlinks; `robots.txt`
    added; footer icons, the newsletter button and heading levels fixed.
  - axe now reports only colour contrast (dark 63, light 148). That's step
    A′, which waits on the owner's before/after call (brand colours).
  - Still open for later steps: the fake newsletter (Step D).
- **Audit Step B** (a render loop that sleeps) is done and approved by the
  owner (2026-10-29), committed on the branch but not pushed:
  - `src/stage/clock.ts`: the stage draws only while something it shows is
    changing. Once all has settled its drift plays for 3.8 s, slows to a
    stop over about a second, and then nothing runs (no frames, no draw
    calls) until input wakes it within a frame or two. The shapes' own
    motion runs on the clock's time, so it eases out and back in. The store's
    setters (`setFocus`, `setDive`, `setCovered`, …) wake it; scroll, wheel,
    pointer, resize, theme and layout changes do too; an open case study
    stops it.
  - Lenis no longer asks for a frame forever (`lib/smoothScroll.ts` runs its
    loop only during a smooth scroll); the cursor stops re-checking what's
    under it while the stage sleeps.
  - A pause-motion button in the navbar (`lib/motion.ts`, remembered, off by
    default; nothing is gated on `prefers-reduced-motion`). Paused, the
    stage's drift, the hero's scroll cue, the footer's blinking cursors,
    clips and diagram packets hold still; scrolling still moves the camera.
  - `post.ts`: the bloom is UnrealBloomPass's, pass for pass, with the
    full-screen passes folded together: 16 draw calls a frame (was 18) in the
    dark theme, 4 (was 5) in light, two full-screen passes instead of four.
    Compared with the old chain on identical frames, the mean difference is
    0.03–0.24 of 255.
  - On a production build at rest: 0 draw calls, 0 animation frames, 0
    layouts and ~0.2% main thread, at the hero, About, Work, Credentials,
    the footer and with a case study open (it was 1,080 draws/s and ~4% at
    the footer). Scrolling is unchanged (p95 17 ms).
  - `npm run perf` (`scripts/perf/budgets.mjs`) checks bundle sizes, the
    at-rest counts, waking, an open case study and axe against a build;
    `.github/workflows/perf.yml` runs it on every push (software WebGL).
- Separate small fix, approved with Step B: "Let's talk." had its last letter's edge
  clipped and its period hanging low where the page comes to rest
  (`SectionHeader.tsx` lines clip only vertically; `FinalCTA.tsx` finishes
  the letters' rise earlier).
- **Audit Step C** (X-Ray and telemetry) is done and approved by the owner
  (2026-10-30), committed on the branch but not pushed:
  - `src/xray/XRay.tsx`, a lazy 3 KB chunk opened by `?xray`, the X key
    (not in text fields) or "Measure this page" under About's "I don't trust
    a system I can't measure" panel; Escape or × closes it. It shows the
    clock's mode, what woke it, its time scale, % asleep this visit and the
    last minute as a colour strip; CPU and GPU ms per frame (GPU where the
    browser exposes WebGL timer queries, else "not exposed"), draw calls,
    a sparkline; the lens's passes and sizes; GPU memory (point attributes
    plus render targets) and JS heap (Chromium); this visit's LCP, CLS and
    INP (`lib/vitals.ts`, no library); and the last 7 days of visits.
  - The stage writes these into `stageStats` (`stage/store.ts`); the lens
    describes its passes (`describe()` in `post.ts`).
  - Telemetry: `lib/telemetry.ts` sends LCP, CLS, INP, % asleep and the
    render mode once as a visit ends (production only) to
    `api/telemetry.ts`, which only increments per-day bucket counts in the
    same Upstash Redis as `/api/views` (no IP, browser string, cookie or ID;
    days expire after 14); `api/stats.ts` serves 7-day p75s (bucket upper
    edges) to X-Ray. Logic in `api/_telemetry.ts`, unit-tested against an
    in-memory store. It records nothing until the branch is live on Vercel.
  - Not done from the audit's list: the 3D scene overlay (camera path,
    focal plane, pointer radius drawn into the scene).
- **Audit Step E** (legibility) is done and approved by the owner
  (2026-10-30), committed and pushed to the branch:
  - Text safe zones: blocks of text carry `data-stage-safe` (tour captions,
    About's headings and body, the More-work list, the Skills sentence, the
    Credentials column); the stage passes up to 8 on-screen ones to the
    particle shader as rectangles, and points behind them fade to 12%.
    Glow under tour titles fell to 0–0.2% of title pixels under 3:1; on
    tablets the network and crystal fade behind the text.
  - Hero → About: while travelling, depth-of-field blur is held to a quarter
    and points are capped at 12 px (`uTravel`), so the flight is fine points
    rather than a cloud of discs; the hero's copy fades out by a quarter of
    the hero's scroll instead of nearly half.
  - Skills: words paint from the quietest text colour to full colour
    (`color-mix` on a `--paint` variable) instead of from 14% opacity, so
    the sentence is readable before it's painted.
  - axe now finds no WCAG violations in either theme, and the budget check
    no longer tolerates any (`KNOWN_AXE` is empty).
  - Not done from the audit's list: time-based caption swaps in the tour.
- **Audit Step F** (load path) is done and approved by the owner
  (2026-10-30), committed and pushed to the branch:
  - `index.html` draws the intro's first frame itself (`#boot`: the brand
    line at the name's height on the page background, and the loading
    counter), so something shows before the scripts arrive; `HeroIntro`
    fades it out once its own line is in place (within 2–9 px).
  - Fonts are self-hosted (owner approved the download, 2026-10-30): the
    Latin subsets of Inter, Inter Tight, Instrument Serif italic and
    JetBrains Mono from Google Fonts (SIL OFL), one variable WOFF2 per
    family, 147 KB in `public/fonts`, declared at the top of index.css. The
    page no longer contacts Google at all. They aren't preloaded: measured
    on slow 3G, an early font download slowed the main script by ~1 s,
    which delayed the intro (it waits on the script and the 3D chunk).
  - Slow 3G + 4× CPU on a phone: first paint 8.6 → 4.6 s, loading line
    on screen 8.5 → 4.6 s, LCP 13.5 → 12.5–12.8 s, intro opening ~14.5 →
    14.1–14.4 s. The remaining wait is the 161 KB main script and the 3D
    chunk; cutting those (e.g. framer-motion's LazyMotion, prerendering
    the hero) is the next lever.
- **Audit step A′** (contrast) is done: the owner compared before/after and
  chose the new colours (2026-10-30). Light secondary/tertiary text is more
  opaque (#003399d9 / #003399b8), dark tertiary is #718096, orange text on
  paper is #a94d1c (the brand orange stays for lines, dots and fills), and
  white-on-orange buttons are fixed (deeper orange on paper, near-black text
  on the dark orange). axe's contrast failures went from 63 (dark) and 150
  (light) to 46 each, all of them the Skills sentence's not-yet-painted
  words (Step E's paint rework).
- **Third and fourth audits (2026-10-30)**: `docs/AUDIT-2026-10-30-full.md`
  (measured: build, Lighthouse, a desktop and phone walk, links, every
  README; scored 60/100; live site still ships the Monkeytype key, four
  project descriptions are false or wrong) and `docs/AUDIT-2026-10-30.md`, on positioning,
  copy and proof of work (the owner chose AI/ML engineer as the target role,
  and to keep the 3D story and brand colours). Scored 61/100. It found false
  project descriptions (SafeFlow, JAI) and undersold research (SemEval 2026,
  EEG), rewrites the hero, About, case studies and footer, and plans three
  phases (copy and truth, layout and system, widgets and polish). Each step
  waits on the owner's go-ahead.
- **Phase 0 (owner, 2026-10-31):** the leaked Monkeytype ApeKey is deleted
  (a new one exists; if the footer card stays it goes in Vercel as
  `MONKEYTYPE_APE_KEY`, Production only). The public email is
  `rohanmukka07@gmail.com`; the site already uses it everywhere, and only
  the résumé PDF (the OU address) still differs.
- **Phase 1, step 1 (project descriptions)** is done and approved by the
  owner (2026-11-06), committed on the branch (`023b46b`) but not pushed:
  - `projects.ts`: every description rewritten from its README. SafeFlow
    (a five-agent ADK system, now ML) and JAI (Gemini résumé tailoring) were
    false; Spend Smart is a budgeting simulator, FeeAutomation a Stripe fee
    portal (now Web), IPMS is the *Internship Program* Management System
    (team project, Rohan's modules); FitPrep is JavaScript, not TypeScript;
    Fake Review Detection's text mentioned transformers it never ran;
    NexusRAG never reranked; StreamSense's load is synthetic and there's no
    "Flink-style" stage. Filler adjectives are gone.
  - New `Research` category (filter in More work, kicker in the tour and
    case study): Fake Review Detection, Polarization (SemEval 2026 Task 9,
    with co-authors), EEG emotion recognition, the diagnostic system.
  - `diagrams.ts`: Spend Smart's diagram is the simulator's loop; the
    ReviewGuard fact says "business-level". `caseStudies.ts`: NexusRAG's
    15–20% is labelled the README's estimate, StreamSense's events
    synthetic, ReviewGuard's 0.805 business-level.
  - Titles, featured order and the hero are unchanged (steps 2 and 3).
- **Phase 1, step 2 (hero and role)** is done and approved by the owner
  (2026-11-06), committed on the branch but not pushed. The owner picked
  hero option A from audit #3 §2.1:
  - Headline "I build *AI systems* that can prove they work." with a
    sub-line (retrieval that checks its answers, models gated, benchmarks
    audited). Top row: "AI / ML engineer", "M.S. CS, Oklahoma · 4.0",
    "Available for work"; on phones the degree takes its own row.
  - Link row: Resume (download), GitHub, Email, LinkedIn. Email copies
    the address (a live region says so; "Copied" for 1.8 s) and falls back
    to the mailto link if the clipboard is blocked. "View work" and "Get in
    touch" are gone (the scroll cue and the Email link cover them).
    `src/lib/contact.ts` holds the address and profile links for the hero
    and Contact.
  - `<title>`, description and OG text now say AI/ML engineer; so does the
    footer's label.
  - About panel 4's heading is now "Every system ships with its own
    instruments." (the hero makes the old heading's point); X-Ray keeps
    "I don't trust a system I can't measure" as its own subtitle.
- **Phase 1, step 3 (featured work)** is done and approved by the owner
  (2026-11-06), committed on the branch but not pushed. Facts come from
  the SafeFlow and ReviewGuard READMEs.
  - Featured order (`FEATURED_TITLES`, the tour, the stage's node tags and
    the case-study order): ReviewGuard, NexusRAG, MLFlowForge, SafeFlow,
    EduLens AI, StreamSense, JobForge, Multi-Agent Course Builder. Spend
    Smart moves to More work (its diagram stays for the hover preview).
  - "Fake Review Detection" is renamed ReviewGuard (the repo's own name;
    the slug was already `reviewguard`), tagline "Fake Review Detection,
    Audited". Its case study gains a fourth decision, "Report it when
    fusion loses": behavior alone 0.917 against fusion's 0.853, 5 of 5
    folds, with label-free business profiles.
  - SafeFlow has a case study (`#/work/safeflow`: 5 agents, 0.5 s state
    pushes, 3 alert languages; decisions: tools that change the stadium
    go through the gateway, it reads its own traces before acting, a
    person approves operational actions) and a diagram whose fact is
    "Agents never write to the database themselves" (the description
    already covers traces and approval). The README's Cloud Run demo is
    down, so there's no demo link; it says "built for" the hackathon,
    not that it placed.

- **Fifth audit (2026-11-12):** `docs/AUDIT-2026-11-12.md`. The owner opened
  everything to challenge ("nothing is protected") and asked for a measured
  audit, a comparison with current award-level sites, ranked gaps and one
  proposed step. Measured: Lighthouse phone 74 / 100 / 96 / 100 (LCP 4.7 s),
  desktop 95; 60 fps on a laptop GPU, 50 to 53 fps in Skills and Work with
  the CPU slowed 4×; scroll locked 3.3 s on desktop and 6 to 11 s on slow
  phones; desktop layout shift 0.15 from the font swap (Lighthouse misses
  it); every project number matches its README. The branch already beats
  the award 3D sites measured on speed and accessibility; it trails them on
  art direction and trails engineers' sites on proof (case studies are 242
  words). Thirteen ranked gaps; the top ones are that `main` is 44 commits
  behind, the footer, the résumé PDF, thin proof and the first 10 seconds.
  The owner approved its first proposal, the footer (below).
- **Audit #5, gap 2 (footer)** is done and approved by the owner
  (2026-11-12): committed as `a4a1edc`, pushed to the branch.
  - `Footer.tsx` went from 588 lines to about 200: the role label, seven
    text links (GitHub, LinkedIn, Devpost, LeetCode, Monkeytype, Source,
    Resume as a download), the copyright, one line on how the page is built
    with an "Open X-Ray" button, the views counter and "Back to top". Gone:
    the newsletter (there was no newsletter) and the sitemap column (the
    navbar is on screen).
  - **The owner wants the stat cards and the views counter kept** (said
    2026-11-12, after a first version removed them: "no one reads all the
    X-Ray view"). They are back, without their costs:
    `components/FooterCards.tsx` is a lazy 8 KB chunk fetched the first time
    a mouse or the keyboard reaches the GitHub, LeetCode or Monkeytype link
    (never for a tap, which follows the link), and each card asks its source
    only then. Each card opens just above its own link, centred on it and
    kept on screen near the edges (the owner asked for that; a first version
    pinned them to the row's right edge). GitHub shows the contribution calendar in the brand colours
    (the `github-readme-stats` image is gone: that public service answers
    503); LeetCode is the leetcard image; Monkeytype reads the public
    profile endpoint, which needs no key.
  - The views counter is the same "./get_views" command to press, now a
    real button (`Views` in `Footer.tsx`, `lib/views.ts`): a first visit
    adds one, later visits read it, and a production build opened on
    localhost doesn't call `/api` at all (the dev server proxies the live
    count). When the printed line pushes the box under the bottom of the
    screen, the page scrolls down after it.
  - `api/monkeytype.ts` is deleted (no key is needed any more); the owner
    can remove `MONKEYTYPE_APE_KEY` from Vercel. Packages removed:
    `react-activity-calendar` as a direct dependency, `@tabler/icons-react`
    (unused) and `simple-icons` (the footer was its last import; the skill
    logos are already files in `public/icons`).
  - The floating Resume and Back-to-top buttons leave while the footer is
    on screen (`atFooter` in `App.tsx`), where the footer's own Resume and Back to top are.
  - **The big name along the bottom is gone** (the owner compared both and
    chose the footer without it, 2026-11-12); the review switch is removed.
  - Measured on a build: main script 160.4 → 151.6 KB gzip, CSS 12.6 →
    12.2 KB; no console errors and no outside requests on load (the three
    card sources are contacted only on hover); all 14 budgets pass. Before
    the cards came back, Lighthouse read phone 74 → 79 (LCP 4.7 → 3.9 s),
    desktop 95 → 97, best practices 96 → 100; it wasn't re-run after.
  - Hero degree line (owner, 2026-11-12): now "M.S. CS 2026 · 4.0". The
    year shows the degree is finished; the owner dropped "Oklahoma".
    About's heading says "500+ algorithm problems" (LeetCode shows 514).
  - Seen while measuring, not caused by this: the font-swap layout shift
    (audit gap 11) also shows on phones at 412 px wide (0.087, the same on
    the build from before this step). Lighthouse catches it or not
    depending on when the fonts land.
- **Audit #5, gap 5 (the first 10 seconds)** is done and approved by the
  owner (2026-11-12): committed as `fe6bfac`, pushed to the branch.
  - **The hero's copy is HTML from the first paint.** `index.html` carries
    the top row, the claim, the sub-line and the four links inside `#root`,
    with the same classes `Hero.tsx` uses, so they are on screen and
    clickable before any script arrives; React renders the same markup in
    the same place and takes over (measured: the copy doesn't move a pixel).
    They no longer animate in. Change the two files together; `npm run perf`
    has a check that their words match ("hero copy in index.html matches the
    page"). The copy sits above the intro (`z-[25]`).
  - **The intro's first frame** (the line and the counter) is in that same
    static markup, at the middle of the space the name takes, which is
    where `HeroIntro` measures its seam: identical to a tenth of a pixel
    at six window sizes. The old fixed `#boot` overlay and its fade are
    gone. The counter moved from the bottom-right corner (now the links')
    to under the line's right end.
  - **The page never locks.** Smooth scrolling starts at mount
    (`App.tsx`); the intro plays in the hero whether or not you scroll.
  - **The intro waits less.** Its 1.2 s minimum counts from the page's
    start, not from when the script arrived; it no longer waits for the
    window's load event; and it gives the 3D stage 1.5 s (`STAGE_MS`),
    then opens on the page's own name and lets the points take over
    (`handOffName` in `scene.ts`, unchanged).
  - **Fonts.** Each family has a stand-in (`index.css`: a system font
    resized with `size-adjust` and metric overrides to the measured width
    of the real one). The first paint uses only the stand-ins; `index.tsx`'s
    first line adds `.fonts` to `<html>` and the real fonts load then
    (`--face-*`), so no font competes with the main script. Asking for the
    fonts from the first paint was tried and measured worse (Lighthouse
    phone 79 against 83; interactive 0.5 s later on slow 4G).
  - **The particle name on phones** uses finer points that sit tighter on
    the letters (`nameShape` in `particles.ts`, `uMobile`; 5,400 points
    instead of 4,500).
  - The Resume link's label now starts with its visible text ("Resume
    (downloads the PDF)"); axe flagged the old one once the link was
    visible from the start.
  - Measured on a build. Layout shift: desktop 0.15 → 0.005, phone 0.09 →
    0.005. Slow 4G phone with a 4× slower CPU: copy on screen 0.6 s (the
    largest paint was 7.3 s), interactive 2.1 s, name in points 3.2 s,
    scroll free from the start (it unlocked at 6.1 s). Lighthouse phone
    79 → 83, desktop 97 → 98. All 15 budgets pass.
  - **Not reached:** the audit hoped for a phone score near 90. Lighthouse
    takes the name's letters as the page's largest paint, and the name
    appears when the intro opens (3.8 s simulated). Getting under 2.5 s
    means showing the name before the intro, which changes the intro; that
    is the owner's call.
  - **Not done:** slimming framer-motion (`LazyMotion`). It is used in 22
    files; it's a step of its own.
- **Audit #5, gap 4 (proof), first project: ReviewGuard** is done and
  approved by the owner (2026-11-12), committed and pushed to the branch
  with two small asks of the owner's:
  - **Case studies have a theme button** in their header, beside "Case
    study 01 / 08" (they cover the navbar, so its button was out of reach).
    The button is now one component, `components/ThemeButton.tsx`, used
    there and in the navbar; both read the theme from the page through
    `useTheme()` in `lib/theme.ts` (which the footer cards use too), so
    they always agree. `components/ThemeToggle.tsx` and its CSS were
    already unused before this; they're among audit gap 8's dead files.
  - **"Emotion Recog" is "Emotion Recognition"** in More work (and in this
    repo's README). Its row wraps to two lines, like Patient Assistant DB.
- **Audit #5, gap 9 (ready to go live)** is done and approved (2026-11-12),
  committed and pushed to the branch. The merge to `main` waits on the
  owner's word only.
  - **`vercel.json`** (headers only; Vercel still detects the Vite build
    itself). Hashed `/assets/` files are cached for a year (`immutable`);
    fonts and project media for 30 days. Every response gets a
    Content-Security-Policy plus HSTS, nosniff, `X-Frame-Options: DENY`,
    a referrer policy, `Cross-Origin-Opener-Policy` and a Permissions-Policy
    turning off camera, microphone, location, payment, USB and topics.
  - **The policy:** scripts only from the site, plus index.html's one inline
    script (the saved theme, before first paint) by its SHA-256 hash. Outside
    requests only to `api.monkeytype.com`, `github-contributions-api.jogruber.de`
    (the footer cards) and `formsubmit.co` (the contact form); images also
    from `leetcard.jacoblin.cool`. Styles allow inline (framer-motion and
    React set styles; the risk is low). No frames, no plugins, no workers.
    **Change the inline script and its hash must change** (`npm run perf`
    fails and prints the new one). `.gitattributes` pins `index.html` to LF
    so the hash is the same on every checkout.
  - **Link preview:** `public/og.jpg`, 1200×630, rendered by `npm run og`
    (`scripts/og/render.mjs`): a photo of the site's own first screen, the
    name in dots with Runner on it, with the role and the claim larger.
    `public/og/<slug>.jpg` has a case study's title and first number beside
    its small world. Re-render them when that copy or those drawings change.
    `index.html` now has `og:image` (with size and alt),
    `twitter:card` `summary_large_image`, a canonical link, and a JSON-LD
    Person (name, job title, URL, GitHub, LinkedIn, Devpost, LeetCode; no
    school, since the owner took it off the hero). `public/sitemap.xml`
    lists the one page; `robots.txt` points to it. Case studies stay on hash
    routes, so search engines see only the home page (the audit's other half
    of gap 9; not done).
  - **`npm run perf` now serves the build with `vercel.json`'s headers** and
    has two new checks: the policy lists the inline script's hash, and the
    page (including the three footer cards' requests, which it now hovers)
    sets off no policy violations. axe runs with the policy bypassed (it's
    injected inline, which the policy rightly refuses). Proved the check can
    fail: with Monkeytype taken out of the policy it fails and names the
    blocked request. All 18 budgets pass. A one-off walk of all eight case
    studies (one plays a video), X-Ray and the whole page, desktop and
    phone, found nothing blocked and no errors.
  - **Without a GPU** (checked before the merge, 2026-11-12, at 1366×768
    with Chrome's GPU off): with software WebGL the site already went lite
    and scrolled at 60 fps. With **no WebGL at all** (what recent Chrome
    does on many machines without a usable GPU) it didn't go lite, the 3D
    failed quietly and the GPU-only effects ran on the CPU: about 8 fps.
    Fixed in `lib/rendering.ts`: no fast WebGL, software or none, means
    lite mode. Both setups now scroll at 60 fps with no errors; a machine
    with a GPU still gets the 3D. Still true without a GPU: the right half
    of About and the Work tour and the Skills stack are empty where the 3D
    would be (calm, not broken; stills of each scene would fill them).
    Software WebGL also has one 1.1 s task at startup (not chased).
    To look yourself: Chrome with `--disable-gpu --disable-webgl
    --disable-webgl2 --user-data-dir=<a throwaway folder>`, or `?lite` in
    the address on any machine.
  - **Not verified on Vercel itself:** the branch's preview deploys are
    behind Vercel's login (they redirect), so their headers couldn't be read
    from here. Check them on the live site right after the merge
    (`curl -I https://portfolio-rohan03.vercel.app/`), and paste the URL
    into LinkedIn's Post Inspector to refresh its cached preview.
  - ReviewGuard's case study has a **Results** section ("Find the leaks
    yourself.") between its numbers and Architecture. The visitor picks
    what the model sees (review text, behavior, graph edges, and the two
    leaks: timestamp, business fake rate), the split (reviewer- or
    business-disjoint) and where business profiles come from (training rows
    only, or every review with no labels). The score counts to what the
    repo measured for exactly that setup, with each of the five folds
    ticked on a 0.5–1.0 scale and a ring for the same inputs on the other
    split. Leaks turn red and say "Leak"; a setup the repo never ran says
    "Not run" and why. Six numbered stories set the controls for the
    visitor and tell the argument in order: the usual split, unseen
    businesses, profiles a platform has, add the text (fusion loses on
    5 of 5 folds), add the graph (two degree counts recover most of the
    GNN's gain), the timestamp.
  - Under it, the table of all seven models (AUC, average precision,
    Macro-F1, fake-class recall, mean ± s.d.) follows the chosen split and
    profiles, highlights the model in the readout, and links its source
    file in the repo at the pinned commit.
  - **Numbers are generated, not typed.** `scripts/proof/reviewguard.mjs`
    reads the repo's `results/metrics/*.json` at commit `b76e328` and
    writes `src/data/proof/reviewguard.json` (rounded to three places, as
    the repo's paper tables print them; checked equal to those tables).
    The README states only a dozen of these numbers, so the source is the
    metrics files its tables are generated from, not the README. Captions
    compute their numbers from the data. How each leak was scored was read
    from the repo's code: the timestamp on one random 80/20 split, the fake
    rate against every review's label; the notes say so.
  - It is its own chunk (`ReviewGuardProof`, 7.2 KB gzipped), loaded only
    when that case study opens (`PROOF` in `CaseStudy.tsx`, keyed by slug:
    the place for the next project's). `Rise` and `Label` moved to
    `work/shared.tsx` so the chunk can use them. New colour token `--leak`
    (`#b42318` on paper, 5.8:1; `#f87171` on dark, 7.2:1).
  - On phones the readout comes before the controls, right under the
    stories, so a tap shows its result without scrolling; the table
    scrolls sideways inside its own focusable box. No page-wide sideways
    scroll at 375 px.
  - `npm run perf` now budgets the chunk (9 KB) and runs its "case study
    open, at rest" checks on ReviewGuard with a story clicked (was
    NexusRAG). All 16 budgets pass; axe is clean in both themes, including
    with each leak selected.
  - Left as it was: the case study's numbers row and its decisions 3 and 4
    state some of the same numbers the stories reach. The stories show
    them moving; the decisions say why. Worth trimming if the owner finds
    it repetitive.

- **Sixth audit (2026-11-15, in chat, not saved as a file):** the owner said
  About disappoints and the site feels below the mark. Findings: one look
  (violet-to-orange particles on the dot floor) in every section, almost
  no real images, every section the same label / huge heading / paragraph,
  ~22 screens for ~1,100 words; About is résumé lines on a track that never
  holds still (1,100 px panels on a 1,440 px screen, the next one cut off),
  5,000 px for 174 words, panel 4 restating the hero; Skills still the old
  full-stack list; "Production-grade" and "my inbox is always open" remain.
- **About rebuilt as "Short path" (2026-11-15)**, approved by the owner,
  committed and pushed to the branch. The owner was shown two mock-ups
  (A: the sideways track held still one chapter at a time; B: Short path),
  disliked both while About's 3D timeline was still there ("the middle
  particles like a nerve": the glowing line with pulses through five bright
  stops), and chose B once that was gone.
  - **Layout** (`sections/about/AboutPath.tsx`): nothing pins. The portrait,
    a first-person intro and the five chapters' "when · where" list hold on
    the left; the chapters scroll past on the right like a normal page. The
    chapter nearest the middle of the screen is at full strength and lit in
    the list; the others dim to the quietest text colour (by colour, not
    opacity, so axe stays clean). Phones and tablets get a stack
    (`AboutStack.tsx`). The sideways track (`AboutSideways.tsx`) is deleted.
    Desktop: About is 2,426 px (was 5,004) and Work starts at 3,326 px (was
    5,904).
  - **Copy** (`about/chapters.ts`, facts only from the résumé and
    `projects.ts`): title "Six years, *two countries*." (was "Journey"); the
    intro; chapters Where it started (CVR, 9.1, the diagnostic system), First
    real work (Internpe), The move (Oklahoma, IPMS, BEneFIT), **Research**
    (SemEval 2026 Task 9 with Kamal Poshala and Kushi Reddy Kankar; the EEG
    model) in place of "How I work", which restated the hero, and Outside
    code ("a few hackathons" is now "hackathons"). The networking / Java
    full stack certifications line is gone. X-Ray's "Measure this page"
    link went with "How I work"; the footer's "Open X-Ray" and the X key
    still open it.
  - **3D:** About's shape is now `haze()` in `particles.ts`: the points
    scatter into a faint, deep dust field behind the text and drift slowly.
    The timeline shape, its stops (`data-stop`, `STOP_COUNT`, `uStops`,
    `uAbout`, `frame.stops/stop/aboutAt`, `placeStops`) are deleted.
  - **The owner still wants a line in their own words** on why they do this
    work; the intro states only facts until then.
- **The merge to `main`** (2026-12-15), when machines without a GPU also
  started getting the old site at `/classic/`. Plan step 7 replaced that; the
  old site is commit `a860d17`.
  - An older local About experiment (Doorways / Editorial switch,
    2026-11-13, never committed) was superseded by Short path; it is kept
    in `git stash` ("Local About WIP (Doorways/Editorial switch…").

- **Seventh review (2026-12-23):** the owner has the review and its plan as
  documents. Earlier audits checked the site against the READMEs;
  this one checked it against the code. The owner asked for one plan, done
  one step at a time. **Check a claim in the repo's code before it goes on
  the site.** The steps: 1 correct the claims; 2 ReviewGuard's paper, poster
  and co-author; 3 the visit statistics; 4 résumé, job and GitHub; 5 the
  projects behind the claims; 6 cut the page down; 6b review and fix the UI
  and UX; 7 `/classic/`, README and dead files; 8 prove the 37 days; 9 new
  first screen; 10 take the date away; 11 test my own claims; 12 the ending;
  13 phone, motion settings and links; 14 try it on real people.
- **Plan step 1 (correct the claims)**: words only, in the hero's sub-line (and `index.html`, with the
  meta description), `projects.ts`, `caseStudies.ts`, `diagrams.ts` and
  `about/chapters.ts`. Projects now say what their code does, and targets
  are called targets. The headline stays until step 9, so `og.png` is
  unchanged.
- **Plan steps 2 and 3**: ReviewGuard
  has a Paper button and its case study a "The paper" section naming the
  co-author. The two statistics endpoints import `./_telemetry.js` with its
  extension, which Vercel's ES modules need; confirm live after a push.
- **Plan step 6 (cut the page down)**, partly undone on 2026-12-23 (below):
  - Work comes straight after the hero. Three projects lead in the page's
    normal flow (`LEAD_COUNT`), four more get a line each, and the other ten
    sit behind "Show the other 10 projects". The pinned tour, its filters
    and hover previews are gone.
  - The 3D network has one node per project named on the page (7,
    `FEATURED_TITLES`); a node lights while its project is mid-screen or its
    line is hovered. Tags carry the name only, on a plate so the network's
    lines don't run through it.
  - About follows the work in short rows, with the two degrees at the end
    and the current job.
  - Skills, Architecture and Credentials are gone, with their 3D shapes.
    So are the Portfolio and Course Builder projects.
  - At 1366×768 the page is 9.3 screens, and ReviewGuard's heading shows
    within the second.
- **Plan step 6b (UI and UX review)**, worst first:
  - The floating Résumé and Back to top buttons sat on the page's own links
    and grades on tablets. They're gone: the navbar carries Résumé, and its
    name goes back to the top.
  - "Read the case study" is the filled button; Code was.
  - On phones and tablets the ring ran through "Available for work"; the
    line now sits with the email.
  - The glow round a bright point ended in a square: the bloom's kernels were
    cut off too early (`gaussian` in `post.ts`).
  - The light theme's network was thin grey dust: brighter (`DIM`).
  - Contact's ring showed small beside Work and About's text as a stray
    circle: it now waits until the camera leaves About.
  - Contact's text started 24 px left of the other sections; the hero, the
    navbar and the footer now share one edge as well.
  - A failed contact form showed a tick. Its fields now autofill.
  - Phones: the hero's links are two by two, small caps are 11 px, the case
    study's stack runs in lines, and Contact is shorter.
  - The case study's bar is solid, so text no longer shows through it.
  - The second section counter is gone (the navbar has one).
- **Plan step 7 (classic page, README, dead files)**:
  - `/classic/` is gone. It was frozen, so it kept claims step 1 corrected.
    Machines without a graphics card get this page with a still picture
    instead of the 3D (`src/lib/rendering.ts`, `?lite`), which is what the
    review recommended. `/classic/` and `/resume.pdf` redirect
    (`vercel.json`), and `npm run perf` checks the still page.
  - The README describes this site rather than the one before it.
  - Deleted: `Experience.tsx`, `ThemeToggle`, the two old résumé and portrait
    copies, tool icons, and settings files nothing read.
- **Previous hero, ReviewGuard's chart, pinned projects (2026-12-23)**: the
  owner's requests after seeing the steps below and above.
  - The hero is the particle name again (`src/sections/Hero.tsx`). The chart
    heroes, the `?hero=` switch and the stage's chart code are deleted.
  - **The dates are not real.** For all 45,954 rows of `yelpchi.csv`, date =
    2010-01-01 00:00 + the number in `review_id`, in minutes, so a column of
    the chart is 1,440 IDs, not a day. Never say days or dates posted; say
    "my copy of the data".
  - The chart rains in beside ReviewGuard
    (`src/sections/work/try/ReviewChart.tsx`, a 2D canvas that draws only
    while dots move; layout in `src/lib/reviewChart.ts`).
  - The three leads are one pinned stage (`work/Leads.tsx`): the camera flies
    node to node (`placeTour` in `scene.ts`), text on the left, the working
    piece on the right. Phones, windows under 600 px tall and lite mode get
    them in normal flow.
  - The next four share one panel that changes as you point at, focus or tap
    a name (`work/Explorer.tsx`).
- **After the projects, the previous look (2026-12-23)**: the owner liked the
  page up to the projects and not what followed.
  - Order: Hero, Work, About, Skills, Credentials, Contact. Skills (the
    sentence that paints, the four rings that lock into place) and Credentials
    (the crystal, GPAs, certificates) are back from `8e4ca2a`, with a shorter pin (190vh, was 260vh). The stage has six
    places again (`world.ts`, `timeline.ts`).
  - About lights the step being read and dims the rest, as the old path did.
    The degrees are only in Credentials.
  - Contact is the old layout from `8e4ca2a` (the four labelled fields, the
    sentence above the email), plus the resume button.
  - About, Skills, Credentials and Contact sit in the centred `max-w-6xl`
    column; only the hero and Work use the wide 120rem edge.
- **A moment for each top project (2026-12-23)**: the owner likes
  ReviewGuard's rain, so NexusRAG and SafeFlow got their own.
  - The dots are 2D, in each panel (`work/try/dots.ts`), not on the 3D stage:
    they stand next to the thing they explain, work in lite mode and on phones,
    and leave the stage script alone.
  - NexusRAG (`Retrieval.tsx`, `Pages.tsx`), one thing at a time: three pages
    of text, then a passage on each lights up and is pulled down to the
    source, then the answer check with two answers to pick. The pages are an
    illustration, no numbers. Typing your own answer is in the case study only
    (`AnswerCheck.tsx`): all of it at once made the panel crowded and the
    pages tiny on a laptop.
  - SafeFlow (`Reroute.tsx`): a crowd fills the gates as full as the demo data
    says, a group waits at the full one and goes to the gate the visitor picks,
    or is turned back when the rule refuses.
  - Paused motion shows each scene finished.
- **Stills without a graphics card (2026-12-23)**: Skills, Credentials, the
  Work heading and Contact were bare there, so `components/LiteStill.tsx`
  shows each section's 3D shape as a picture (`LiteShape.tsx`, a canvas
  painted once; its script loads only in lite mode). Under 1024 px only
  Contact's ring shows, since the others would sit on the text. Check with
  Chrome's `--disable-gpu --disable-software-rasterizer`, or `?lite`.
- **The change between the top projects (2026-12-23, the owner picked "stack"
  over boxes turning on a ring and boxes breaking into dots)**: the boxes
  stay; what felt flat was getting from one to the next. Each project holds
  still, then the next box comes up from below, tilted back, and lands on top
  (`tourChange` and `settle` in `stage/store.ts`, `work/change.ts`).
  - The first version went by too fast. A change now takes about 95% of a
    screen of scrolling, with 75% at rest between, and a quick flick still
    takes about a second to land: what's drawn follows the scroll at a
    limited speed, and the wheel itself is never held (`Leads.tsx`).
  - Stop part way and the change finishes by itself on the nearest project.
    Only the drawing moves, not the page.
  - Names roll letter by letter behind a mask, then the tagline, then the
    details; screen readers get the whole name. The first project arrives and
    the last leaves the same way.
  - In place, a box leans toward the pointer with a light on its edge.
  - Phones and lite mode: normal scrolling, boxes tilt up into place. Paused
    motion: a crossfade.
  - Tried and dropped the same day: ReviewGuard full screen with no box.
- **ReviewGuard's data**: `npm run data:reviewguard-days` counts the raw file
  in ReviewGuard's repo into `src/data/proof/reviewguard-days.json`;
  `scripts/proof/reviewguard-ranks.py` ranks the reviews for the chart's
  second and third steps (0.965 → 0.73 → 0.917). An earlier first screen
  drew the same reviews full size; the owner chose the name in particles.
- **Plan step 13 (motion, addresses, previews)**:
  - Motion still plays for everyone, since the owner's own computer asks for
    less and the preference below stands. The navbar's pause
    button turns it off (`src/lib/motion.ts`). Paused, sections fade in without moving and
    scrolling isn't smoothed.
  - Case studies live at `/work/<slug>` (`src/lib/caseStudyPath.ts`); old
    `#/work/<slug>` links still open them. The build writes a page for each
    (`scripts/pages.ts`) with its own title and preview picture. `npm run og`
    redraws the pictures from the site's own data.
  - A skip link comes first for the keyboard, and in-page links move its focus.
- **Second UI pass**:
  - NexusRAG and SafeFlow each have a piece that runs on the page
    (`src/sections/work/try/`), beside their description and in their case
    study: NexusRAG's word-matching answer check (`src/lib/answerCheck.ts`)
    and SafeFlow's reroute rule on its own demo stadium (`src/lib/gates.ts`).
    Both are ports of the projects' code; change them only with it.
    ReviewGuard's piece is its chart. The network's name tags hide
    while one is on screen.
  - One left edge for the whole page (24 px on phones, 56 px above), instead
    of the hero and navbar at one and the sections at another. Type grows a
    step from 1800 px wide.
  - The big grey out-of-focus dust discs are gone (they read as smudges), and
    the floor of lights is fainter behind text.
  - Three case-study numbers that only the READMEs claimed (NexusRAG's 50 ms,
    StreamSense's 40%, EduLens's 3.2 s) gave way to ones the code shows.

- **Runner (2026-12-23, picked by the owner over two others; not live yet)**:
  one 3D figure in an orange hoodie, a visor and a backpack, who turns up
  around the page, one of him in one place at a time. `src/runner/README.md`
  has the rules and how a section adds a scene. He loads after the hero's
  intro when the browser is idle, stops drawing once he's settled, and
  follows the navbar's pause button. Below 1024 px and without a graphics
  card he's only in the footer.
- **The city in the footer (same review)**: ROHAN MUKKA in dots of light,
  each letter a tower (`src/sections/skyline/city.ts`), where the page ends.
  Runner swings across by himself and stands on the last A; click a letter
  and he goes there, and Back to top sends him up his line. Without WebGL
  there's a still picture of him (`public/figures/runner.webp`).
- **"Try it" (same review; the owner chose the button's words)**: the city is
  also a game. Hold to swing, let go to fly, from the R to the last A (mouse, touch, Space or
  Enter; Escape closes it). Nothing starts by itself.
  - The words never say or suggest that the owner trained the network by
    hand: "a small neural network", "the AI", and what it did to learn.
  - The rules are `src/lib/swing.ts`, pure and in fixed steps, so the page and
    the training run the same code. A fall puts him back on the last letter
    he got past.
  - The opponent (`src/lib/swingAi.ts`) sees 11 numbers a player could read
    off the screen, has 16 hidden units (209 weights) and the same one button.
    `npm run train` trains it with an evolution strategy: 160 generations,
    92,160 tries, fixed seed, about a minute. It leaves the site alone until
    `npm run train -- --use`, and the game reads its generations from the file. The page has
    five real points of that run: generation 0 (stays at the start), 1, 4
    (19.8 s, 5 falls), 50 (9.2 s, 1 fall) and 57, the quickest (6.8 s, no
    falls). Generation 57 got across from 200 of 200 starts it had never seen.
  - `node scripts/swing/check.mjs` checks all that. Its scripted average
    player takes 9.7 s and beats generation 4 every time, 50 in 29% of runs
    and 57 in none, so a visitor starts against 4 and moves up by winning.
    57 can be beaten by hand: a scripted player who knows every letter by
    heart, sees 0.2 s late and slips by 50 ms wins about 98% of races. "You
    beat the AI." is kept for beating 57.
  - "You" and "AI" are written over the two all race long, the AI is a blue
    Runner with an antenna, and the two stand apart at the start
    (the owner couldn't tell which one was the player). Only the drawing is
    apart: both play from the same point. The AI's name is never written on
    the player; it goes under the AI's feet when they meet.
  - The canvas reaches above the city, up to the window's top edge at the end
    of the page, so nobody who leaps high is cut off. It lets clicks through.
  - "Watch it learn" runs all five networks at once from the same start and
    ends 2.6 s after 57 is across. (One after another took over a minute.)
    Its chart is `curve` in `src/data/swing-ai.json`, every generation's own
    run, written by the training script.
  - Things tried and dropped: letting a fall restart from the letter he was
    reaching for (the network learned to fall on purpose), a high price on
    falls from the start (it learned never to jump), and a shorter line
    (he seemed to hang on the letter, not swing).
- **Runner in every section (2026-12-23, asked for by the owner: "more crazy, funny, creative"; approved and live)**. One clear joke a section, about what the section is about. He can show a face on his visor, carry props (`src/runner/props`, one file each), be squashed and stretched, hide behind boxes and answer a click; `src/runner/README.md` says how. No words were added to the page.
  - Hero: lands on the R, which sinks like a piano key; tries it again, runs over the letters pressing each one, a double twist onto the k of Mukka. Holding the mouse button drags him off sideways. The letters give way through `footholds` (`src/stage/store.ts`).
  - Projects: in the empty aisle beside each box he plays what the box shows (an umbrella against the rain of reviews, a page pulled out for NexusRAG, marshalling SafeFlow's crowd), and reacts to its buttons. Nobody is run over there, on purpose: it's a crowd safety project.
  - About: one short act a step. Skills: a trampoline, a sprint, a ring on his head, a cannonball; pointing at a tool's name has him act it out.
  - Credentials: the crystal is a ball he runs on, collecting a cap for each degree and a paper for each certificate.
  - Contact: the ring is a hamster wheel, then he lives in a mailbox beside the form. He covers his eyes, still, while anyone types.
  - The city: the mailbox rattles and shoots him out, the first time flat into the M. The AI is a blue Runner with an antenna, and falls asleep on the last A if he has to wait. The younger networks are smaller.
  - Between sections (`src/runner/travel.ts`): parachute, skateboard, somersault, a ring that throws him, a skydive; always a balloon on the way back up. A menu jump takes him away and brings him in late, out of breath.
- **Third pass over the whole site (2026-12-24, asked for by the owner; approved and live)**
  - About says what the current job is: the intro names it, and its step has the résumé's facts (35,000+ people served, SQL report latency cut by 40%).
  - Skills follows the résumé of 2026-12-23. The sentence names FastAPI, Kafka, Airflow and PyTorch instead of Angular, Firebase and Jenkins, and the lists under it are the résumé's. Each new name has its joke in `skillPuns.ts`: two laps before anyone looks, a beetle on its back, an umbrella in the wind, the Statue of Liberty.
  - Contact: he drops in beside the words and rolls round the ring's inside to its foot. On phones "Available for work" sits under the ring, not on it.
  - The city is built out of sight, a few milliseconds at a time (`src/lib/slices.ts`): once the hero's Runner is there and the page has stood still for 1.5 s, or when Credentials comes in. About's world is built the same way. Nothing of either starts before the intro is over. Anything new in 3D should do the same: no frame over 50 ms on a first fast scroll.
  - In the race the top menu slides away and the clock and Close take its place (`data-racing` on `html`); it comes back with the result. The camera zooms out, down to the whole city, to keep the AI in the picture; the edge arrow is only for what still doesn't fit.
  - Thrown or steered, Runner stays wholly inside the window's sides, and hops to the nearest free spot rather than rest on text or a button.
  - Scrolled past in the middle of something, he flies off with the page (`missedRing` in `travel.ts`, `thrown` in `director.ts`) instead of hanging in front of the form or vanishing.
  - The menu's Contact link stops with the whole ring in the window, and he lands in it there.
  - Left alone on purpose: Runner's acts beside the projects start with their boxes, because the two are one scene.
- **Two leading projects in 3D (2026-12-24, approved and live)**. Each runs a piece in raw WebGL2, in its own lazy chunk (`src/sections/work/try/world/`): SafeFlow's stadium and NexusRAG's room of pages. ReviewGuard keeps its rain chart. The boxes keep their outer size and place; a 3D view gets its room from the spacing inside (`tight` in `shared.tsx`). NexusRAG's words change when the page lands, not before. The flat versions stay for machines without a graphics card. NexusRAG's answer check moved from the home page to its case study.
- **About's small world (2026-12-24, approved and live)**. Beside the steps, where there was an empty strip with Runner on a line, stands a small solid world (`src/sections/about/planet.ts`, drawn by `World.tsx`, loaded when the visitor is on the way). The scroll turns it so the step's place is on top: Hyderabad, the internship from home, Oklahoma past the sea, the university, research. Runner jumps onto it from the projects, skates in, runs while it turns, flies over the sea and does his act for the step. It can be dragged round and turns back by itself. Nothing draws while it stands still. The portrait and the intro moved up beside the title; the steps keep their look and width. Below lg and without a graphics card About is as it was.
- **The opening, faster (2026-12-25, local, waiting for the owner's review)**. The owner noticed the plain name alone for 2 to 3 seconds before the dots and the background came. Measured on the owner's laptop (Intel Arc, Chrome): everything was in within half a second except the particles' shader program, which Direct3D took 2 to 6 seconds to compile, on every visit (the browser's shader cache doesn't keep it). Now a small program that knows only the hero's shapes (`OPENING` in `particles.ts`) opens the page and the whole one takes over when it's in; each shape is called twice in it instead of three times, because drivers write every call out in full. The stage's soft glows are painted in CSS from the first paint (`.backdrop` in `index.html` and `index.css`; keep them like `THEMES` in `scene.ts`), so there's no plain page before them and the intro's two plates are gone: the loading line itself turns into the points. The build asks for the stage's files with the page (`preload-stage` in `vite.config.ts`), and the intro's minimum is 0.7 s. A new shape for the particles belongs outside `OPENING`. Direct3D also freezes everything for about half a second the first time it draws with the whole program, so that first draw waits until the name has all but formed, or for the first rest in the scrolling, and Runner sets off after it (`stageState.whole`). His files are fetched while the hero opens and he's made as the name comes together (`RunnerLayer.tsx`). He's drawn about 0.4 s after that draw: the hero counts from the stage's first frame (`stageState.drawnAt`), and the footer's city, which has a Runner of its own to make, waits until he has crossed the name (`CROSSED_MS` in `Skyline.tsx`).
- **The name reads at rest (2026-12-25, local, waiting for the owner's review)**. The dots of the name are brighter at its blue end on dark, and fuller on paper, where only the passing shimmer was dark enough to read. The hero's top row is 16 px, with the role in the page's main colour, and the line under the claim is 18 px: a visitor asks what this person does first. `index.html` has the same markup for the first paint; change both.
- **Skills' tower (2026-12-25, local, waiting for the owner's review)**. The four dotted rings beside the sentence said nothing about the tools. Now four solid floors stand there (`src/sections/skills/`): interfaces, services, infrastructure and models, each with a small thing for every tool the sentence names, 18 in all (a page on a screen, server racks, a belt of messages, containers and a wheel, a small network). The top floor is there from the start; the others come in out of the loose dots as the sentence reaches them, and each thing pops up as its word lights; scrolling back takes them away. Pointing at a word makes its thing hop, pointing at a thing names it. Runner drops onto the first, stands, sprints round the back and holds a floor up as he did with the rings, and the floors tilt under him. It's drawn in its own canvas (`floors.ts`, made in slices once the visitor is near) and only while something changes. Below lg the dots still make the rings; without a graphics card there's the still. The lists under it are a size larger.
- **Something always moves in the projects (2026-12-25, local, waiting for the owner's review)**. The page holds still while a top project is read, which felt stuck. Now the project's button at the bottom fills with the scroll until the next one comes. The timing of the change is as the owner approved it. The small monospaced labels are 12 px instead of 11 with a little less space between letters, so they take the same width.
- **Case studies in the tower's colours (2026-12-25, local, waiting for the owner's review)**. The systems were dark blue blocks on flat black. Now the blocks are lilac with a dark edge for the name, like the floors of Skills' tower, every model has its own colour (`MADE` in `casestudy/paint.ts`), the block Runner is at warms to peach, and the page has the site's soft glows (`.backdrop`) behind it. "Also built" shows the same worlds, small and whole, in place of the flat diagrams (`casestudy/Preview.tsx`): only the parts' names, large enough to read, on a flatter lens.
- **One column (2026-12-25, local, waiting for the owner's review)**. Work lined up with the menu, but About, Skills, Credentials and Contact started 160 px further in on a laptop and more on a large screen, so the page's left edge jumped after the projects. Every section now uses `PAGE` (`src/lib/layout.ts`), and so should a new one. Skills' sentence is about a seventh larger with the room it got.
- **"Try it" has a heading (2026-12-25, local, waiting for the owner's review)**. In NexusRAG's and SafeFlow's case studies the box stood alone in the left half. Now a heading and one line say what to do, and the box is on the right, as in ReviewGuard's results (`TRY` in `casestudy/Page.tsx`).
- **Certificates in one line each (2026-12-25, local, waiting for the owner's review)**. Their arrows looked like links but led nowhere, and pointing at a row pushed the rest down to show what its name already said. Now each has its month, name and issuer in one row, and all six fit in a window.
- **The race is announced (2026-12-25, local, waiting for the owner's review)**. "Race a small neural network" was 14 px grey text after the button, out of line with everything. Now it's a title in line with the page, with the owner's "Try it" after it.
- **A page for wrong addresses (2026-12-25, local, waiting for the owner's review)**. `public/404.html` in the site's colours, with Runner lost on top of the 0, instead of Vercel's plain error page. It has its own few styles, because the built stylesheet's name changes.
- **A project change finishes the way it was going** (`Leads.tsx`): stop
  scrolling part way and it lands on the next project, not back on the last
  one. Only a change that hasn't reached the words yet goes back.
- **The menu marks the section you're looking at**: whatever crosses a line
  0.4 of the way down the window, not one just under the menu.
- **Runner never covers a word on his way between sections**: in the air he's
  behind everything on the page (`under` in `travel.ts`), in front again to
  land. Going down to About he takes the gap beside the introduction, and
  he rides the tower's last floor up out of the window, so the list of skills
  never has him behind it. Beside SafeFlow's box he steps right out and stands there
  before he leaps in: half of him behind it looked like a fault.
- **What came of each job is set large in About** (`results` in
  `chapters.ts`), like the grades in Credentials, and the text beside it no
  longer repeats the numbers. Only for jobs, and only figures from the résumé.
- **The other projects say what they are**: one plain line each, from their own
  descriptions in `projects.ts`, in place of slogans. Their list is half the
  width, so the network's names no longer run into its arrows.
- **The network stays faint behind a project's words during the change too**
  (`placeSafeZones` in `scene.ts`), not only once they're in place. A change
  finishes 0.12 s after the wheel stops; the creep of the smooth scroll counts
  as stopped.
- **Skills' dots draw the tower before it's built** (`floorPlan` in
  `particles.ts`): the outline of each floor to come waits in its exact place,
  beside the title already, and fills when the sentence gets to it. It uses the
  tower's own numbers (`place.ts`); change them together.
- **Runner reaches the city sooner**: once the letters are half up, and straight
  over the window's top edge when the mailbox he's shot from is out of sight
  or nearly. The city's canvas reaches up over the mailbox, so he comes out whole.
- **In a project change the old words leave first** (`change.ts`): two projects'
  lines sit at different heights, so the old ones are gone before the new come
  through that spot. The change itself takes as long as before.
- **Leaving the mailbox** (2026-12-25): the city's canvas is measured before Contact's mailbox is on the page, so it stopped short of it and cut Runner at the waist. It now goes by the form's last field instead. Near the top menu he drops at once rather than flying up out of sight.
- **The paper and the recording** (2026-12-25) each filled half a screen. ReviewGuard's paper now has two of its own pages beside its title (page 1 and page 6, drawn from `paper/main.pdf` in its repo, without the authors' email addresses; draw them again if the paper changes), fanning out as they scroll in and opening the PDF. EduLens's recording has its title and text beside it, like "Try it".
- **Blocks beside the words** (2026-12-25): each stop of a case study's walk is framed once (`frame.ts`): the picture moves over, or turns the other way, until the blocks its words name stand clear of them. What still has no room goes down into the floor with its roads, instead of being cut off by the fade at the map's edge. The mouse and the scrolling in between don't change it.
- **The way between two stops** (2026-12-25): the camera is on a spring that sets off and comes in gently (`steer`), and while it catches up with Runner the picture moves over rather than let a block cross the words. A named block low in the window is lifted until its label shows, or seen from a little further when it would be cut at the right. The blocks he still has to cross stay up (`under` in system.ts), and the road he's on is there before the block it leads to, which waits for its room. The small maps in "Also built" now light every part, not only the walk's stops.
- **Bright paper in the light theme** (2026-12-25): its darker rim, on the 3D stage (`post.ts`) and in `.backdrop` alike, made the cream page look grey beside the menu, so the light theme has none now. The dark theme keeps its rim.
- **The small maps in "Also built"** (2026-12-25) had lost what each part uses. Once a map is in view its blocks light up in turn, in the walk's order, with the part's name and what it uses in the corner (`Preview.tsx`); pointing at a block shows that one.
- **The mailbox opens first** (2026-12-25): Runner's box always rattles and opens before he leaves it, for as long as it's on screen; near the top menu he then drops out of it instead of being shot up.
- **The other ten projects** (2026-12-25) say where each row leads: "Case study" or "Code". The one with a case study (StreamSense) comes first; it was last, looking like the rest. FitPrep and Spend Smart link their live demos, which the list left out.
- **Safari shows the words again.** In Safari's engine the 3D stage painted over About's words and the "Also built" list, because of a sideways clip on the page's main part that the body already does. The clip is gone; Firefox and Safari's engine were both walked from top to bottom.
- **Phones: calmer boxes, readable lists.** The project boxes tilt in with a longer perspective, so a tall one no longer bulges past the screen; the glow keeps off the skills lists and the small section labels as it does off the text.
- **Skills backs its list with the projects.** The full list says how many projects use each tool; pointing at one lights those projects up beside it, and pointing at a project lights its tools (`skills/UsedIn.tsx`, from `data/usedIn.ts`, which only holds what each project's page here already says). Until the visitor picks one, six tools light in turn; paused, none do. A new project needs a line in `usedIn.ts`.
- **Section titles keep their tails.** The y in "Six years" and the g in "Degrees" were cut off at the bottom in every browser, and Safari's engine cut a title off at the side while its letters rose; each line now has the room and a layer of its own (`SectionHeader.tsx`).
- **No line between the credentials and the crystal (owner, 2026-12-29).** A thread of light from the row being read to the crystal was live for some hours and taken out: the owner didn't like it. The list and the crystal stand side by side with nothing drawn between them.
- **Software Engineer, University of Oklahoma (owner, 2026-12-25).** The role on the first screen, in the page title, description, link previews, structured data and footer is now "Software Engineer", as on the résumé, in place of "AI/ML engineer"; the employer under it is a suggestion and easy to take out (`Hero.tsx` and its copy in `index.html`).
- **Runner leaps in from the left.** He used to drop from above onto the R, straight through the role in the corner. Now he comes in under it, in one stride from off the left edge (`landing` in `heroMoves.ts`, `aside`); where and when he lands, and everything after, are as before. A slanted drop can't clear the words: they end just above his head.
- **What the small numbers mean, and a button that looks like one.** The numbers by the tools in Skills read as footnotes, so a line under the project names says what they count. "Show the other 10 projects" was plain text a visitor could miss; it's an outlined button now.
- **Runner stands on the letters (owner, 2026-12-29).** Let go of over the name, he could stand in the air: he was given the page's own letters, unseen behind the points, which rise and stretch toward the pointer. He now gets each letter from the page's layout, as the points do, and stays only where there's ink under his feet; off a shoulder or between an M's uprights he hops to the nearest place that holds him (`play/level.ts`, `firm`). What he stands on is followed every frame, so scrolling carries him along.
- **Runner in About and Skills** is one journey (`src/runner/journey.ts`), shared by `scenes/about.ts` and `scenes/skills.ts`; what he does at each stop is in `journeyAbout.ts` and `journeySkills.ts`.
  - The scroll picks where he should be; he gets there on his own time and is still within 4.5 seconds.
  - `ringPoint()` and the tower's drawing share one geometry, `src/sections/skills/place.ts`.

## Upgrade plan: one step at a time

The owner wants these done **one at a time**, shown in the local preview
and approved before the next starts.

1. ✅ **Cinematic look**: bloom, particle depth of field, grain, vignette
   (`src/stage/post.ts`).
2. ✅ **Camera flight**: scrolling flies the camera through one
   continuous 3D world, each section a place you travel to (USAvionix-style)
   instead of shapes morphing in place (`src/stage/world.ts`). The swarm
   travels with you and re-forms at each place; faint "ghost" copies of the
   other places' shapes stand in the distance; dust hangs along the path and
   a floor of light points lies below. The owner compared three flight
   speeds and kept the original: the flight spans 0.8 screen heights of
   scroll (`timeline.ts`) and the camera eases at rate 4.5 (`scene.ts`).
3. ✅ **Scroll-pinned scenes** (all removed by plan step 6):
   - Work is a guided tour (`src/sections/work/WorkTour.tsx`): the scene
     pins and the camera flies close to each featured project's node in
     turn while a caption beside it changes (number, name, tagline, fact,
     tags, case study and code links). Numbered ticks jump to a stop and
     "Skip to more work" jumps past. The tour and the camera share one
     stretch of scroll (5% → 95%; `placeTour` in `scene.ts`). After it,
     "More work" lists the other 11 projects (09 → 19) with filters. The
     owner once rejected a pinned index of all 19 projects, which is why the
     tour stops only at the 8 featured ones and can be skipped.
   - Skills pins its sentence while it paints, and the 3D stack builds a
     layer as each layer's tool lights up (React → Interfaces, Node.js →
     Services, Docker → Infrastructure, TensorFlow → Models; thresholds set
     in `Skills.tsx`, read by the stage through `stageState.layerAt`).
   - About already pinned and travelled its timeline; unchanged. (Since
     2026-11-15 About no longer pins: see "About rebuilt as Short path".)
4. ✅ **Playable particles**:
   - The hero name is drawn by the particles (`src/stage/name.ts`): each
     word of the page's heading (`data-hero-name`) is redrawn on a canvas
     at its layout position and size, and most of the hero's points take
     positions from the inked pixels (a float texture read in
     `nameShape()`). The heading stays for layout, search and screen
     readers but hides while the points draw it (`html[data-stage-name]`
     in index.css). Lite mode keeps the normal heading. On paper the name
     stays in the blues.
   - Cursor gravity: points near the pointer are pulled in and twisted
     round it; holding the mouse button pulls harder and wider.
   - Work's node tags are buttons (mouse targets): hover lights the node,
     click opens the case study (Spend Smart, without one, opens its code).
   - Dragging the right side of the screen while the network is in view
     spins it (`.stage-drag`, "Drag to spin · Click a node"); a flick
     coasts, then the network drifts back to face the viewer.
5. ✅ **3D transitions**: opening a case study from around
   Work (`canDive()` in `store.ts`) dives the camera straight into that
   project's node (`placeDive` in `scene.ts`) until its glow fills the
   frame; the page then opens out of the middle as a growing circle
   (`CaseStudy.tsx`). Closing shrinks it back into the node and the camera
   pulls out. Shared links and lite mode open without the dive. While a
   case study fully covers the page the stage stops drawing
   (`stageState.covered`).
6. ✅ **Custom cursor** (`src/components/Cursor.tsx`): a dot
   on the pointer and a ring trailing it on a spring. Links grow the ring;
   `data-cursor="…"` turns it into a labelled pill (View / Details / Close
   on Work rows, Open on network nodes, Drag on the spin area);
   `data-cursor-hint="…"` shows a small hint beside it over open space
   (Hold, on the hero, for the particles' stronger pull). Text fields get
   the system caret. Mouse-only; hidden until the first move and when the
   pointer leaves the window (the owner once removed an old cursor that
   sat stranded in the top-left corner). It also looks again under a
   resting pointer, on scroll and once a frame up to five times a second,
   so a pill never outlives what it named (a swaying node tag, a case
   study opening over the page).
7. **Real project media** (built, awaiting review): footage of the
   projects actually running, never mock-ups. A project's `media` in
   `src/data/projects.ts` holds a still (WebP), an optional clip (muted MP4
   loop), the address it was captured at, the date and what it shows (also
   the alt text). Files live in `public/projects/`.
   - Case studies get an **In use** section (`src/sections/work/InUse.tsx`)
     above Architecture: the clip in a screen that lies tilted back like a
     laptop lid and lifts flat as it scrolls up (tied to the case study's
     own scroller), with a bar showing the address, "Recorded <date>" and a
     pause button. It plays only while in view and is capped by viewport
     height so it always fits under the header.
   - Hover previews (`ProjectVisual`) show footage before the diagram; the
     floating card only plays a clip while it is showing. Architecture
     keeps the diagram (`<ProjectVisual architecture />`).
   - What exists (2026-10-16): no featured repo's README has screenshots,
     and the only featured project with a working public demo is EduLens
     AI. Its clip is one real run of the live Evidence Mode demo
     (`#/demo`) on the demo's own built-in weak answer, recorded headlessly
     (Chrome screencast frames, encoded to H.264 by MediaRecorder; 9 s,
     1440×900, 770 KB). FitPrep's still is its existing screenshot as a
     16 KB WebP. The Course Builder and SafeFlow Cloud Run demos are gone
     (404), so their demo links were removed.
   - **Recording more (the owner, locally):** run the project (e.g. `docker
     compose up`), record 6–12 s of it doing its main thing at 16:10
     (1440×900 or larger), muted, under ~3 MB as MP4 (H.264), and save a
     WebP still of the most telling frame. Put both in `public/projects/`
     as `<slug>-demo.mp4` / `<slug>-demo.webp` and add `media` to the
     project in `projects.ts` (`from` = the address shown, e.g.
     `localhost:3000`). A project's case study and hover preview pick it up
     with no other changes. A future chat can also record any public demo
     the same way EduLens was recorded, but must not type into or submit a
     demo's forms without asking.
8. **Ambient sound**: off by default, soft ambient bed and subtle UI clicks.

## How it's built

- `src/stage/scene.ts`: renderer, camera, backdrop (glows + dot grid), dust,
  the scroll timeline, label projection, adaptive quality. Lazy-loaded.
- `src/stage/particles.ts`: the formations, all computed on the GPU from
  per-point seeds; moving between sections blends two formations.
- `src/stage/post.ts`: the lens (bloom, grain, vignette, fringing).
- `src/stage/clock.ts`: when the stage draws (only while something changes;
  then it sleeps). Anything that changes what it shows must wake it: use
  the store's setters, or `wakeStage(reason)`.
- `src/stage/world.ts`: where each chapter's place is, the rest view of
  each, and the camera path between them. Shapes are written in their
  place's own frame (rest view on +z, 10 units away) and carried to it.
- `src/stage/timeline.ts`: sections carry `data-chapter="hero|work|
  about|skills|credentials|contact"`; the stage reads scroll progress from them.
  Contact's heading carries `data-ring` (the ring follows it).
- `src/stage/Labels.tsx`: HUD tags on Work's nodes and Skills' layers.
  `src/stage/store.ts`: hover focus, intro timing, label events (no three.js).
- Machines without a graphics card run in lite mode (`src/lib/rendering.ts`:
  no WebGL; the hero paints the stream as a still SVG,
  `hero/LiteStream.tsx`).
  `?full` / `?lite` in the URL force a mode for the tab.

## The owner's preferences (keep these)

- **Brand colours are fixed**: royal-blue text in light mode, royal blue /
  slate with orange in dark mode. Never swap them as part of a redesign.
- **Every section gets its own effect and copy**: no reusing another
  section's motion, no restating another section's content (e.g. the name
  shows once, not in a loader and again in the hero).
- **Motion for everyone**: don't gate motion on `prefers-reduced-motion`
  (the owner's own PC reports it).
- **Facts only from the repos, résumé and existing text**; never invent
  numbers or claims.
- The hero's top row shows no location (owner removed "Norman, OK").
- When unsure between designs, build working demos side by side (a
  local-only switcher) and let the owner pick.
- Rejected before: the three.js wireframe globe, a pinned 19-project index,
  name shown in a loader then again in the hero, colour-drop and grid fly-in
  intros, a 2D route map / numbers / big-portrait versions of About, the
  liquid-glass centrepiece.

## Git rules

- Commits authored solely by Rohan Mukka <rohanmukka09@gmail.com>, with no
  Co-Authored-By or Claude trailers (see CLAUDE.md). Check with
  `git log --format='%an <%ae>'` before pushing.
- Show the change on the owner's laptop first. Once the owner approves it,
  commit and push to `main` (the owner's rule since 2026-12-23). Pull the
  latest first.

## Running it

```bash
npm install
npm run dev
```

Then open http://localhost:3000 in a browser with hardware acceleration
(Chrome on a laptop with a GPU). Useful while developing:

- `?full` forces the 3D on a machine that would get lite mode
  (the preview pane is one).
- `window.__stageStep(n, simDt)` (dev only) draws n frames by hand, for
  checking the scene when the tab is hidden and the browser has stopped
  animating (`simDt` 0 holds the shapes still; `window.__stageSetTime(t)`
  sets their time, for comparing two renders exactly).
- `window.__stageClock` (dev only) is the clock: its `mode`, `timeScale`
  and what last woke it (`reason`).
- `window.__stageFrame` (dev only) is the stage's eased state;
  `window.__stageState` the shared state (e.g. set `focus` by hand);
  `window.__stageNodes()` Work's nodes projected to the screen.
- `npm run build && npm run perf` checks the performance and accessibility
  budgets (`scripts/perf/budgets.mjs`; CI runs it on every push). It needs
  Chrome (`CHROME_PATH` if it isn't in the usual place) and `SOFTWARE_GL=1`
  on a machine without a graphics card.
