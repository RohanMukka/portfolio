# Runner

The 3D figure who turns up around the page. There is one of him, in one place
at a time: a section asks for him, he leaves the last place, then arrives.

- `poses.ts` – the poses and `mix(a, b, t)`; no three.js. `figure.ts` re-exports both.
- `model.ts` – loads `public/figures/runner.bin` (gzipped) once, for everyone.
- `figure.ts` – `makeRunner()`: one posable Runner on his own canvas.
- `run.ts` – running. `running()` crosses footings one by one (the hero's letters); `stride(steps, gait(speed))` runs over ground that moves by at that speed, and `lift()` is how far off it he is. Add `gait(speed).rate * dt` to `steps`, and his feet never slide.
- `weight.ts` – the springs that make his backpack, hood strings, head and loose limbs lag, swing past and settle. They go on top of any pose, so a scene needn't think of them; what he stands on or hangs from stays put.
- `cloth.ts` – the darker gaps, the light on his edges and the creases at his elbows and knees. `node scripts/runner/shade.mjs` works out the gaps again if `runner.bin` changes.
- `director.ts` – picks the scene from the scroll and draws him: `registerScene`, `wakeRunner`, `borrowRunner`, `runnerHeight(id)`.
- `RunnerLayer.tsx` – the fixed layer (over the page, under the top menu), and when he loads.

## Adding a scene

Put `scenes/<id>.ts` in place with a `Scene` (see `director.ts`) as its
default export. It's found and loaded by itself; nothing else needs a change.

- `wants()` 0 to 1 from where the section is on screen; `enter`, `update(dt)` → `Drawn`, `exit`, `gone()`.
- Read the section's box in `update`, so he moves with the page. Skip layout writes.
- `height` is `runnerHeight(id)`, about 130 px for the hero and 100 px for Skills. It doesn't change during a scene. In About the world's size decides it (`world.ts`).
- He leaves by moving out of the window, never by fading. After 2.5 s, or once outside, he's taken away.
- `settled: true` within 5 seconds of arriving or of the last input; then nothing runs. Scrolling, the pointer, resizing and the theme wake him by themselves, `wakeRunner()` does it for anything else.
- `anchor`: `"feet"` (soles), `"grip"` (right hand, for hanging), `"seat"` (for `POSES.sit`) or `"hips"`.
- The canvas is 360 px square around his hips; `line` is a separate element and can be any length.

Handled once, in the director, so a scene needn't: the nav's pause button
(`update` is run ahead to where it settles, then called with 0; it's the one
switch, the OS's reduced-motion setting isn't followed), hidden tabs, an open case study, fast scrolling. Below 1024 px and
without a graphics card there are no scenes here, only the footer. He loads
after the hero's intro, when the browser is idle; if that takes more than
6 s after the intro, the hero's scene is skipped for the visit.

## What he can do

All of it is optional on the `Drawn` a scene returns, and lasts only as long as it's there.

- `face`: what the visor shows (`faces.ts`). `mark`: a sign over his head (`extras.ts`).
- `squash`: below 1 squashed, above it stretched.
- `props`: things he wears, holds or stands on. One file each in `props/`, exporting `make() → { object, update?(t) }`, found by its name. Held `at` a bone, `palmL`, `palmR`, `"world"` (from his hips, not turning with him) or `"page"` (at a point of the window). Sizes and offsets are in his heights.
- `line`, `lines`: ropes, between points of the window and places on him.
- `behind`: boxes of the window that hide him. `within`: the only box he shows in.
- `anchor: "hips"`: the middle of him, for anything in the air. `room`: a larger canvas for a moment.
- `poke(at)`: a visitor clicked on him. `bored()`: 20 seconds without anything. `hear(event)`: something on the page called `tellRunner(event)` (`events.ts`, which also has `nudge`, to push a page element).
- `beats.ts`: `play(beats, t)` turns a list of moments into everything between them.
- `travel.ts`, if there is one, draws the way from one section to the next: from `last` to the next scene's `start()` or `end()`.

Yaw turns him towards +x: 0 faces the visitor, 1 is nearly side on, facing
right. Poses are in his own space, before yaw, pitch and roll. The footer isn't
a scene: it draws him in among its letters and uses `borrowRunner(ready)`.

## Playing with him

`play/` is what a visitor can do with him; a scene needn't know of it.

- A press on him that moves (5 px) picks him up; a short one is still `poke`. Links, buttons and fields under him come first.
- `index.ts` is how he swings, flies, lands and is steered. Everything there is in his heights and seconds. While it's on, `director.ts` draws what it says and no scene is asked.
- `level.ts` reads what there is to stand on from the page: lines of headings, the first line of other text, buttons, boxes, pictures, and the letters of the hero's name.
- `keys.ts`: the arrow keys (or WASD and Space) are his only after left or right while he's out of his scene, or the button after the skip link. Escape, the wheel or going into a field gives them back.
- Alone for 8 s (12 when steered), or scrolled away from, he flies off and the section's scene has him again. Landed in front of words, he runs clear of them at once.
- `Drawn.pin` puts a place on him at a point of the window, whatever his pose.

## Looking at it

`npm run dev`, then `/?runner=hero` shows only that scene (development only;
`?runner=none` shows none). In headless Chrome with no graphics card, start it
with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`
and open `/?full&runner=hero`: `?full` keeps the site out of lite mode. The
intro takes 3 to 5 seconds before he comes.
