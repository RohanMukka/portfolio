# Runner

The 3D figure who turns up around the page. There is one of him, in one place
at a time: a section asks for him, he leaves the last place, then arrives.

- `poses.ts` – the poses and `mix(a, b, t)`; no three.js. `figure.ts` re-exports both.
- `model.ts` – loads `public/figures/runner.bin` (gzipped) once, for everyone.
- `figure.ts` – `makeRunner()`: one posable Runner on his own canvas.
- `director.ts` – picks the scene from the scroll and draws him: `registerScene`, `wakeRunner`, `borrowRunner`, `runnerHeight(id)`.
- `RunnerLayer.tsx` – the fixed layer (over the page, under the top menu), and when he loads.

## Adding a scene

Put `scenes/<id>.ts` in place with a `Scene` (see `director.ts`) as its
default export. It's found and loaded by itself; nothing else needs a change.

- `wants()` 0 to 1 from where the section is on screen; `enter`, `update(dt)` → `Drawn`, `exit`, `gone()`.
- Read the section's box in `update`, so he moves with the page. Skip layout writes.
- `height` is `runnerHeight(id)`, about 130 px for the hero and 100 px for About and Skills. It doesn't change during a scene.
- He leaves by moving out of the window, never by fading. After 2.5 s, or once outside, he's taken away.
- `settled: true` within 5 seconds of arriving or of the last input; then nothing runs. Scrolling, the pointer, resizing and the theme wake him by themselves, `wakeRunner()` does it for anything else.
- `anchor`: `"feet"` (soles), `"grip"` (right hand, for hanging) or `"seat"` (for `POSES.sit`).
- The canvas is 360 px square around his hips; `line` is a separate element and can be any length.

Handled once, in the director, so a scene needn't: the nav's pause button
(`update` is run ahead to where it settles, then called with 0; it's the one
switch, the OS's reduced-motion setting isn't followed), hidden tabs, an open case study, fast scrolling. Below 1024 px and
without a graphics card there are no scenes here, only the footer. He loads
after the hero's intro, when the browser is idle; if that takes more than
6 s after the intro, the hero's scene is skipped for the visit.

## Differences from the first draft of this interface

- Scenes are default exports found by file name, not registered by the section.
- `Drawn.anchor` can also be `"seat"`. `POSES` also has `fly`, `reach`, `climb2` and `wave2` (mix to and fro with `climb` and `wave`), and `swingAt(v)` gives any point of a swing.
- `wave` uses the left hand, so the right can hold the line.
- Yaw turns him towards +x: 0 faces the visitor, 1 is nearly side on, facing right.
- Poses are in his own space, before yaw, pitch and roll. They're drawn exactly as given; ease between them with `mix`.
- The footer isn't a scene. It draws him in among its letters, and uses `borrowRunner(ready)`: `ready` is called once he has left the page above, and the function it returns gives him back.

## Looking at it

`npm run dev`, then `/?runner=hero` shows only that scene (development only;
`?runner=none` shows none). In headless Chrome with no graphics card, start it
with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`
and open `/?full&runner=hero`: `?full` keeps the site out of lite mode. The
intro takes 3 to 5 seconds before he comes.
