# Rohan Mukka's portfolio

The source of [portfolio-rohan03.vercel.app](https://portfolio-rohan03.vercel.app):
three projects up front, four more behind them, a case study for each, and one
3D scene behind the page that takes a new shape for every section.

## What's worth a look

- **The ReviewGuard case study** (`src/sections/work/proof/`). Choose what the
  model sees and how it's tested, and the page shows the score that setup got,
  with every fold marked. The numbers come out of the project's own result
  files through `npm run data:reviewguard`; none are typed in by hand.
- **Three projects you can try on the page** (`src/sections/work/try/`).
  ReviewGuard's 45,954 reviews rain in as dots, and a button takes the date
  away. NexusRAG finds a passage and checks an answer against it. SafeFlow
  decides whether a crowd may go to the gate you pick. The last two run the
  projects' own rules, ported from their code.
- **The 3D scene** (`src/stage/`). About 24,000 points whose positions are
  worked out on the GPU from a few random numbers each. It draws only while
  something changes and then stops completely.
- **A race against a small neural network**, at the end of the page. Swing
  across the name with one button; [more below](#the-race-at-the-end-of-the-page).
- **X-Ray** (`src/xray/`). The page measuring itself: draw calls, passes,
  memory and loading times. Open it from the footer.
- **The budgets** (`scripts/perf/budgets.mjs`). Every push is built and checked
  in a real browser: bundle sizes, no work at rest, no blocked requests, and no
  WCAG 2.2 A or AA violations that axe can find.

## The race at the end of the page

ROHAN MUKKA stands there in lights, and "Try it" starts a race over it: hold to
swing on a line, let go to fly, first to the last A wins. The other runner is a
small neural network.

- **What it is.** 209 weights. It gets 11 numbers about what's on the screen
  (where the runner is, how fast, the line, the next two letters) and gives
  one answer, hold or let go, 30 times a second. It has the player's one
  button and the player's physics.
- **How it learned.** By an evolution strategy, with nobody showing it how to
  play. Each of 160 generations tried 96 slightly changed copies, 6 runs each,
  and moved towards the ones that got further and faster: 92,160 runs.
- **How good it is.** Generation 57 was the quickest: across in 6.8 s without a
  fall. It also finished all 200 of 200 slightly different starts it had never
  practised. You race generation 4 first, then 50, then 57.
- **What it isn't.** The finished network only plays in the browser. It doesn't
  go on learning, and nothing about your race is sent anywhere.

The rules are `src/lib/swing.ts`, the network `src/lib/swingAi.ts`, its weights
`src/data/swing-ai.json`, the game `src/sections/skyline/`, and the training
`scripts/swing/train.mjs`. To train it yourself:

```
npm run train                # writes scripts/swing/runs/latest.json, not the site
npm run train -- --seed=8    # another run, another network
npm run train -- --use       # race the last run on your copy of the site
```

The same seed gives the same network: the default, 7, gives the site's own again,
number for number.

## Running it

Needs Node 22.

```
npm install
npm run dev        # http://localhost:3000
```

Without a graphics card the page shows a still picture instead of the 3D
scene. `?full` and `?lite` in the address force one or the other for the tab.

```
npm run build                     # production build in dist/
npx tsc --noEmit                  # type check
npm run perf                      # the budgets, on the build in dist/
npm run og                        # redraw the link previews, public/og.png and og/
npm run data:reviewguard          # rebuild the case study's numbers
npm run train                     # train the race's network again (about a minute)
node scripts/swing/check.mjs      # check it, and the game's rules
```

`npm run perf` uses the Chrome in `CHROME_PATH`, or the usual install place.
Set `SOFTWARE_GL=1` on a machine without a graphics card.

## Where things are

```
index.html          the hero's text, readable before any script runs
src/sections/       Hero, Projects, About, Skills, Credentials, FinalCTA, and the
                    leading projects and case studies in work/
src/data/           projects, case studies, diagrams and the saved results
src/stage/          the 3D scene
src/runner/         Runner, the figure who turns up around the page
src/components/     navbar, footer, cursor, section headings
src/lib/            theme, motion, scrolling, telemetry
api/                view count and page statistics (Vercel functions, Upstash Redis)
scripts/            budgets, link preview, case study data
docs/REDESIGN.md    design decisions and what's next
```

Built with React 19, TypeScript, Vite, Tailwind CSS 4, three.js and Framer
Motion. Deployed by Vercel from `main`.
