import React, { useEffect, useRef } from "react";
import { motionPaused, onMotionPaused } from "../../lib/motion";
import { scrollToTop } from "../../lib/smoothScroll";
import { isSoftwareRendering } from "../../lib/rendering";
import { whenIdle } from "../../lib/slices";
import { useTheme } from "../../lib/theme";
import { stageState } from "../../stage/store";
import { makeBuildings, type Buildings } from "./buildings";
import { buildCity } from "./city";
import { borrowRunner } from "../../runner/director";
import { LINE } from "../../runner/figure";
import { makeCityRunner, type CityRunner, type Moment } from "./runner";
import { FINISH_S, makeCamera } from "./camera";
import { makeSwinger } from "./swinger";
import type { Game, Map } from "./game";
import { POSTED_S, boxAt, mailbox, play } from "../contact/mailbox";

// The city in the footer: the name rises from the floor as the visitor
// arrives, then Runner crosses it and stands on the last letter.
// Click a letter and he swings over to it; "Back to top" sends him up his
// line. It draws only while something moves, and is a still picture with
// motion paused or without a graphics card.

const STEP = 1 / 120;
/** This long without anything, and he nods off. */
const BORED_MS = 20_000;
/** The top menu, in pixels. */
const MENU = 72;
/** The city has him once this much of it is in the window, and gives him back
    to the page when only this much is left. */
const TAKES = 0.5;
const GIVES = 0.18;
const PARTY = ["#5c8dff", "#e0457b", "#ff7a3d", "#ffd257"];
const ease = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Once the page has stood still for this long, or `box` is in the window. */
const atRest = (box: HTMLElement, ms: number) =>
  new Promise<void>((done) => {
    let timer = 0;
    const later = () => {
      clearTimeout(timer);
      if (box.getBoundingClientRect().top < innerHeight) return now();
      timer = window.setTimeout(now, ms);
    };
    const now = () => {
      removeEventListener("scroll", later);
      done();
    };
    addEventListener("scroll", later, { passive: true });
    later();
  });

/** The graphics card wouldn't build it: dots from here on. */
let refused = false;
/** The city's own life (traffic, windows, the eye) runs on this long after the
    last thing the visitor does, and then slows to a stop. */
const LIVELY_S = 6;

/** What the game panel (Play.tsx) and the scene share. */
export type Stage = {
  /** The game being played, if any. */
  game: Game | null;
  /** Lays the game over the city; set with the first game (game.ts). */
  makeMap: ((city: ReturnType<typeof buildCity>) => Map) | null;
  /** Where Runner is, in the game's units. */
  where: () => { x: number; y: number };
  /** Draws again, after a press or a new game. */
  wake: () => void;
  /** The button is being looked at, or no longer. */
  dare: (yes: boolean) => void;
  /** The race's finish, as a photo. */
  onPhoto: (photo: HTMLCanvasElement) => void;
  /** Called with each drawn frame of a game. */
  onFrame: (game: Game) => void;
};

const Scene = ({ stage, onReady }: { stage: React.RefObject<Stage>; onReady: () => void }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  // Where things had got to, kept when the size or the theme changes.
  const reached = useRef({ risen: 0, crossed: false, splat: false, begun: false, lit: new Set<number>() });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    // The city fills this box. The canvas reaches further up, so nobody who
    // leaps above the letters is cut off, and lets clicks through.
    const box = el?.parentElement;
    if (!el || !ctx || !box) return;
    let stop = () => {};

    const start = () => {
      stop();
      const width = box.clientWidth;
      const height = box.clientHeight;
      if (!width || !height) return;
      // Out of the way while the page is measured, or it would be measured too.
      el.style.height = "0";
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const solid = !refused && !isSoftwareRendering();
      const city = buildCity(width, height, ratio, theme, !solid);
      const tall = Math.min(108, Math.max(56, height * 0.19));
      // Up to the window's top edge with the page scrolled to its end.
      const above = box.getBoundingClientRect().top + window.scrollY - (document.documentElement.scrollHeight - window.innerHeight);
      // Or to over Contact's mailbox, which he's shot out of.
      // It may not be there yet: it stands level with the form's last field.
      const form = document.querySelector("#contact form")?.getBoundingClientRect();
      const post = boxAt()?.top ?? (form && form.bottom - 190);
      const upTo = post ? box.getBoundingClientRect().top - post + tall * 1.6 : 0;
      const sky = Math.ceil(Math.max(tall * 1.8, Math.min(820, Math.max(above, upTo))));
      // Down to the page's end too: the street runs on under the footer.
      const under = Math.round(Math.max(0, document.documentElement.scrollHeight - (box.getBoundingClientRect().bottom + window.scrollY)));
      el.width = Math.round(width * ratio);
      el.height = Math.round((height + sky + under) * ratio);
      el.style.top = `${-sky}px`;
      el.style.height = `${height + sky + under}px`;
      const state = reached.current;
      const glow: number[] = city.towers.map((_, i) => (state.lit.has(i) ? 1 : 0));
      // What he sets off: dots shed at speed, windows lit as he passes, and
      // each landing's wave through the letters.
      const passing = city.towers.map(() => 0);
      const shed: { x: number; y: number; vx: number; vy: number; age: number; life: number; warm: boolean; ink?: string }[] = [];
      const burst = (x: number, y: number, count: number, up: number, inks: string[], life = 0.9) => {
        for (let n = 0; n < count; n++) shed.push({ x, y, vx: (Math.random() - 0.5) * tall * 7, vy: -tall * (0.3 + Math.random()) * up, age: 0, life: life * (0.6 + Math.random() * 0.8), warm: true, ink: inks[n % inks.length] });
      };
      /** Seconds since somebody won: the letters jump one after another. */
      let cheer = 9;
      const CHEER_S = 2.4;
      const hop = (i: number) => {
        if (cheer > CHEER_S || i === city.towers.length - 1) return 0;
        const t = cheer * 1.9 - (city.towers.length - 1 - i) * 0.16;
        return t > 0 && t < 2 ? -tall * 0.34 * Math.abs(Math.sin(Math.PI * t)) * (t > 1 ? 0.5 : 1) : 0;
      };
      const wave = { x: 0, tower: -1, age: 9 };
      const WAVE_S = 1.1;
      const runner = makeSwinger(city, tall, sky, (i, landed) => {
        state.lit.add(i);
        if (!landed) return;
        const { perch, top } = city.towers[i];
        Object.assign(wave, { x: perch, tower: i, age: 0 });
        for (let n = 0; n < 34; n++) {
          const side = n % 2 ? 1 : -1;
          shed.push({ x: perch + side * Math.random() * tall * 0.2, y: top, vx: side * tall * (0.6 + Math.random() * 3), vy: -tall * Math.random() * 2.6, age: 0, life: 0.35 + Math.random() * 0.45, warm: n % 3 === 0 });
        }
      });
      /** How far the landing has thrown the dots at x upwards just now. */
      const jolt = (x: number) => {
        const far = Math.abs(x - wave.x);
        const t = wave.age - far / (tall * 9);
        if (t <= 0 || wave.age > WAVE_S) return 0;
        return -tall * 0.17 * Math.exp(-t * 7 - far / (tall * 2.4)) * Math.sin(t * 26);
      };
      const asStill = () => motionPaused() || isSoftwareRendering();
      let map: Map | null = null;
      const mapped = () => (map ??= stage.current.makeMap?.(city) ?? null);

      // He comes as pictures of himself, drawn beside this canvas.
      let figure: CityRunner | null = null;
      let buildings: Buildings | null = null;
      let idle = 0;
      /** Where the pointer has the eye lean (-1 to 1 each way), and where it is. */
      const lean = { x: 0, y: 0, atX: 0, atY: 0 };
      /** His still picture, where the browser has no WebGL at all. */
      let photo: HTMLImageElement | null = null;
      /** The AI's, one figure for each ghost in the game. */
      const ghosts: (CityRunner | null)[] = [];
      let stopped = false;
      const copy = document.createElement("canvas");
      const inkFigure = (f: CityRunner, line: { x: number; y: number; out: number } | null, faint = 0) => {
        copy.width = f.canvas.width;
        copy.height = f.canvas.height;
        copy.getContext("2d")!.drawImage(f.canvas, 0, 0);
        const left = f.at.x - f.side / 2;
        const top = f.at.y - f.side / 2;
        {
          // The city steps back around it, so its outline always reads.
          ctx.globalAlpha = faint || 1;
          if (!solid) {
            ctx.globalCompositeOperation = "destination-out";
            for (let i = 0; i < 10; i++) ctx.drawImage(copy, left + Math.cos(i * 0.628) * tall * 0.045, top + Math.sin(i * 0.628) * tall * 0.045, f.side, f.side);
            ctx.globalCompositeOperation = "source-over";
          }
          ctx.drawImage(copy, left, top, f.side, f.side);
        }
        // Its line, from the near hand.
        if (line && line.out > 0.02) {
          ctx.lineCap = "round";
          ctx.strokeStyle = LINE[theme];
          ctx.lineWidth = Math.max(1.6, tall * 0.022);
          ctx.beginPath();
          ctx.moveTo(f.hand.x, f.hand.y);
          const x = f.hand.x + (line.x - f.hand.x) * line.out;
          const y = f.hand.y + (line.y - f.hand.y) * line.out;
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.fillStyle = city.lit;
          ctx.beginPath();
          ctx.arc(x, y, tall * 0.045, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      };

      /** The sign over somebody's head. */
      const inkMark = (f: CityRunner, mark: Moment["mark"]) => {
        if (!mark) return;
        const size = Math.round(tall * 0.34);
        const { x, y } = f.over;
        ctx.fillStyle = mark === "sweat" || mark[0] === "z" ? LINE[theme] : "#ff7a3d";
        if (mark === "sweat") {
          const r = size * 0.24;
          ctx.beginPath();
          ctx.moveTo(x + r * 2.4, y - r);
          ctx.quadraticCurveTo(x + r * 3.5, y + r, x + r * 2.4, y + r * 1.4);
          ctx.quadraticCurveTo(x + r * 1.3, y + r, x + r * 2.4, y - r);
          ctx.fill();
          return;
        }
        ctx.font = `800 ${size}px "Inter Tight", sans-serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        ctx.strokeStyle = theme === "dark" ? "rgba(6,8,24,0.85)" : "rgba(244,241,234,0.9)";
        ctx.lineWidth = 5;
        ctx.strokeText(mark, x, y - size * 0.15);
        ctx.fillText(mark, x, y - size * 0.15);
      };

      const grain = tall / 40;

      /** Names over the runners and the finish. Two that meet go one above the
          other; more than that wait until their runners part. None is ever
          written on the player: the AI's goes under its feet instead. */
      const low = new Set<unknown>();
      const label = (game: Game, m: Map) => {
        const size = Math.round(Math.min(14, Math.max(12, tall * 0.14)));
        ctx.font = `600 ${size}px "Inter Tight", sans-serif`;
        ctx.textAlign = "center";
        ctx.lineJoin = "round";
        const ink = theme === "dark" ? "#ffffff" : "#001f5c";
        // On the canvas as it's shown, so the words keep their size.
        ctx.setTransform(ratio, 0, 0, ratio, 0, sky * ratio);
        const tallest = m.tall * (camera.active ? camera.view.zoom : 1);
        const you = figure && camera.on(figure.at);
        const ground = camera.on({ x: 0, y: city.base }).y;
        const past = (x: number, text: string) => (x > width ? `${text} →` : x < 0 ? `← ${text}` : text);
        const list: ({ text: string; x: number; y: number; ink: string } | null | undefined)[] = game.names.map(({ of, text }) => {
          if (of === game.you) return you && { text, x: you.x, y: you.y - tallest * 0.72, ink };
          const which = game.ghosts.indexOf(of);
          const at = ghosts[which] && camera.on(ghosts[which]!.at);
          if (!at) return null;
          const over = at.y - tallest * 0.8 * game.size(which);
          const under = at.y + tallest * 0.62 + size;
          const wide = tallest * 0.42 + ctx.measureText(text).width / 2;
          const on = (y: number, more = 0) => you && Math.abs(at.x - you.x) < wide + more && y > you.y - tallest * 0.6 - more * 0.3 && y < you.y + tallest * 0.62 + size + more;
          // Back over its head only once there's room to spare.
          if (on(over)) low.add(of);
          else if (!on(over, size * 1.5)) low.delete(of);
          const y = low.has(of) ? under : over;
          return on(y) || y > ground + size * 1.6 ? null : { text: past(at.x, text), x: at.x, y, ink: theme === "dark" ? "#a9c4ff" : "#2b52d6" };
        });
        const last = city.towers[city.towers.length - 1];
        const end = camera.on({ x: last.perch, y: last.top });
        const there = [you, ...ghosts.map((f) => f && camera.on(f.at))].some((at) => at && Math.abs(at.x - end.x) < tallest * 0.75 && at.y > end.y - tallest * 1.1 && at.y < end.y + tallest * 0.9);
        if (game.racing && !there) list.push({ text: past(end.x, "Finish"), x: end.x, y: end.y - size * 0.9, ink });
        // Racing, two that meet step aside instead, the one ahead to the right.
        if (game.racing && game.names.length === 2 && list[0] && list[1]) {
          const [ai, you] = list as { text: string; x: number; y: number }[];
          const need = (ctx.measureText(ai.text).width + ctx.measureText(you.text).width) / 2 + 12;
          const gap = you.x - ai.x;
          if (Math.abs(gap) < need && Math.abs(you.y - ai.y) < size * 1.3) {
            const more = ((gap < -14 ? -need : need) - gap) / 2;
            const x = Math.max(ai.x - more, 20);
            you.x += more + (x - (ai.x - more));
            ai.x = x;
          }
        }
        const placed: { x: number; y: number; w: number }[] = [];
        for (const l of list.reverse()) {
          if (!l) continue;
          const w = ctx.measureText(l.text).width + 8;
          const x = Math.min(width - w / 2 - 12, Math.max(w / 2 + 12, l.x));
          // Clear of the words and the button in the top corners.
          const corner = 1 - clamp01(Math.min(x - 340, width - 170 - x) / 160);
          let y = Math.max(74 * corner - (sky - size) * (1 - corner), l.y);
          const meets = () => placed.find((p) => Math.abs(p.x - x) < (p.w + w) / 2 && Math.abs(p.y - y) < size * 1.2);
          const under = meets();
          if (under) y = under.y - size * 1.25;
          if (under && meets()) continue;
          placed.push({ x, y, w });
          ctx.strokeStyle = theme === "dark" ? "rgba(6,8,24,0.85)" : "rgba(244,241,234,0.9)";
          ctx.lineWidth = 4;
          ctx.strokeText(l.text, x, y);
          ctx.fillStyle = l.ink;
          ctx.fillText(l.text, x, y);
        }
      };

      /** How far a letter still is below its place, or above it (pixels). */
      const sunk = (i: number) => (1 - ease(clamp01(state.risen * 1.7 - (i / city.towers.length) * 0.7))) * (city.base - city.towers[i].top + 4) + hop(i);
      /** How much of a letter is lit up; it flickers when he lands on it. */
      const lightOf = (i: number) => Math.max(glow[i], passing[i]) * (i === wave.tower && wave.age < 0.7 && Math.sin(wave.age * 61) * Math.sin(wave.age * 37) <= -0.15 ? 0.15 : 1);
      const drawDots = () => {
        ctx.globalAlpha = clamp01(state.risen * 1.5);
        ctx.drawImage(city.behind, 0, 0, width, height);
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, city.base);
        ctx.clip();
        city.towers.forEach((t, i) => {
          const down = sunk(i);
          if (down > city.base - t.top + 3) return;
          const w = t.sprite.width / ratio;
          const h = t.sprite.height / ratio;
          const near = wave.age < WAVE_S && Math.min(Math.abs(t.left - wave.x), Math.abs(t.right - wave.x), t.left < wave.x && t.right > wave.x ? 0 : Infinity) < tall * 6;
          if (near) {
            // A dot's width at a time, each riding the wave.
            for (let x = 0; x < w; x += city.pitch) {
              const wide = Math.min(city.pitch, w - x);
              ctx.drawImage(t.sprite, x * ratio, 0, wide * ratio, t.sprite.height, t.at[0] + x, t.at[1] + down + jolt(t.at[0] + x), wide, h);
            }
          } else ctx.drawImage(t.sprite, t.at[0], t.at[1] + down, w, h);
          const light = lightOf(i);
          if (!light) return;
          ctx.fillStyle = city.lit;
          ctx.globalAlpha = light * 0.85;
          for (const [x, y] of t.windows) ctx.fillRect(x, y + down + (near ? jolt(x) : 0), city.pitch * 0.56, city.pitch * 0.56);
          ctx.globalAlpha = 1;
        });
        ctx.restore();
      };
      const camera = makeCamera(() => ({ width, height, base: city.base, sky, under, top: -box.getBoundingClientRect().top, tall: innerHeight }));
      /** The canvas in the city's pixels, as the camera sees them. */
      const through = () => {
        const { x, y, zoom } = camera.active ? camera.view : { x: 0, y: -sky, zoom: 1 };
        ctx.setTransform(ratio * zoom, 0, 0, ratio * zoom, -x * zoom * ratio, -y * zoom * ratio);
      };
      const drawBuildings = (b: Buildings) => {
        const u = b.uniforms;
        city.towers.forEach((_, i) => {
          u.uLift.value[i] = sunk(i);
          u.uGlowing.value[i] = lightOf(i);
        });
        u.uRise.value = ease(clamp01(state.risen * 1.3));
        u.uWave.value.set(wave.x, wave.age, 1);
        const him = figure && free && (stage.current.game || !runner.away()) ? figure.at : null;
        u.uMan.value.set(him?.x ?? 0, city.base - (him?.y ?? 0), him ? 1 : 0);
        // From high up as the city rises, down to the street.
        b.eye.x = b.rest.x + (camera.active ? camera.eye.x * width * 0.62 : lean.atX * width * 0.2);
        b.eye.y = b.rest.y * (1 + 2.6 * (1 - ease(state.risen)) + (camera.active ? camera.eye.y * 1.7 : 0.75 * lean.atY));
        b.eye.z = b.rest.z * (1 - camera.eye.near);
        b.draw(camera.active ? camera.view : undefined);
      };

      const draw = () => {
        ctx.setTransform(ratio, 0, 0, ratio, 0, sky * ratio);
        ctx.clearRect(0, -sky, width, height + sky + under);
        through();
        if (buildings) drawBuildings(buildings);
        else if (!solid) drawDots();
        for (const d of shed) {
          ctx.globalAlpha = (1 - d.age / d.life) * 0.9;
          ctx.fillStyle = d.ink ?? (d.warm ? city.lit : city.tower);
          ctx.fillRect(d.x, d.y, grain, grain);
        }
        ctx.globalAlpha = 1;
        const { game } = stage.current;
        const m = game && mapped();
        if (game && m) {
          game.ghosts.forEach((g, i) => {
            const f = ghosts[i];
            const faint = game.faint(i);
            if (f && faint > 0.01) inkFigure(f, game.line(g, m), faint);
          });
          if (figure) inkFigure(figure, game.line(game.you, m));
          game.ghosts.forEach((g, i) => ghosts[i] && game.faint(i) > 0.5 && inkMark(ghosts[i]!, game.moment(g, m).mark));
          if (figure) inkMark(figure, game.moment(game.you, m).mark);
          if (game.next >= 0) {
            // What a press would catch.
            const { perch, top } = city.towers[game.next];
            ctx.strokeStyle = city.lit;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(perch, top, tall * 0.09, 0, Math.PI * 2);
            ctx.stroke();
          }
          label(game, m);
          return;
        }
        if (figure && free && !runner.away()) {
          inkFigure(figure, runner.line);
          inkMark(figure, runner.moment().mark);
        } else if (photo) {
          // 160 by 320, his soles at the bottom, 300 tall.
          const { perch, top } = city.towers[city.towers.length - 1];
          const h = (tall * 1.4 * 320) / 300;
          ctx.drawImage(photo, perch - h / 4, top - h, h / 2, h);
        }
      };

      /** The finish as it's drawn now, for the result to show. */
      const takePhoto = (finish: { x: number; y: number }) => {
        if (!buildings) return null;
        const at = camera.on(finish);
        const [w, h] = [Math.min(width, 520), 390];
        const x = Math.min(width - w, Math.max(0, at.x - w / 2));
        const y = at.y + sky - h * 0.52;
        const photo = document.createElement("canvas");
        photo.width = w * 2;
        photo.height = h * 2;
        const print = photo.getContext("2d")!;
        const air = print.createLinearGradient(0, 0, 0, photo.height);
        (theme === "dark" ? ["#0b0d2c", "#3a1c55"] : ["#f7f4ee", "#ecdcd0"]).forEach((c, i) => air.addColorStop(i, c));
        print.fillStyle = air;
        print.fillRect(0, 0, photo.width, photo.height);
        for (const from of [buildings.canvas, el]) {
          const k = from.width / width;
          print.drawImage(from, x * k, y * k, w * k, h * k, 0, 0, photo.width, photo.height);
        }
        return photo;
      };
      let snapped: Game | null = null;

      let frame = 0;
      let before = 0;
      let seen = false;
      let spare = 0;
      let free = false;
      let giveBack: (() => void) | null = null;
      /** The mailbox is about to let him out. */
      let posting = false;
      let boredom = 0;
      const popped = new Set<unknown>();
      const arrived = () => {
        const { top } = box.getBoundingClientRect();
        return clamp01((window.innerHeight * 0.96 - top) / (height * 0.8));
      };
      const tick = (now: number) => {
        frame = 0;
        const { game } = stage.current;
        if (!seen || stageState.covered || (asStill() && !game)) return;
        const passed = (now - before) / 1000;
        const dt = Math.min(0.04, passed);
        before = now;
        let busy = false;
        const to = solid && !buildings ? state.risen : Math.max(state.risen, arrived());
        if (to - state.risen > 0.0005) {
          state.risen = Math.min(to, state.risen + Math.max(dt * 0.12, (to - state.risen) * dt * 5));
          busy = true;
        }
        if (buildings) {
          idle += Math.min(0.5, passed);
          if (game) idle = 0;
          const alive = clamp01(1 + (LIVELY_S - idle) / 2);
          buildings.uniforms.uTime.value += dt * alive;
          lean.atX += (lean.x - lean.atX) * (1 - Math.exp(-3 * dt));
          lean.atY += (lean.y - lean.atY) * (1 - Math.exp(-3 * dt));
          if (alive > 0 || Math.abs(lean.x - lean.atX) + Math.abs(lean.y - lean.atY) > 0.002) busy = true;
        }
        if (!game && state.risen > 0.5 && runner.away() && !state.crossed && figure && free) {
          const out = boxAt();
          const seenIt = !!out && out.sill > MENU + tall * 0.3;
          if (seenIt && !mailbox.act && !posting) {
            // It rattles and opens first.
            posting = true;
            play("post");
          }
          if (!posting || !seenIt || mailbox.act !== "post" || mailbox.t >= POSTED_S) {
            posting = false;
            state.crossed = true;
            const at = box.getBoundingClientRect();
            // The first time he flies right into a letter. Near the top menu he
            // drops out of the box: shot up, he'd be out of sight.
            runner.cross(!state.splat, seenIt && out!.sill > MENU + tall * 2.6, out && { x: out.x - at.left, y: Math.max(-sky - tall, Math.max(out.sill, 0) - tall * 0.3 - at.top) });
            state.splat = true;
            if (out) figure.be(tall * 0.7);
          } else busy = true;
        }
        for (spare += dt; spare >= STEP; spare -= STEP) if (!game && !runner.away()) busy = runner.tick(STEP) || busy;
        const m = game && mapped();
        let c = runner.moment();
        let speed = runner.speed();
        if (game && m) {
          game.tick(dt);
          state.risen = 1;
          c = game.moment(game.you, m);
          speed = c.mode === "swing" || c.mode === "air" ? Math.hypot(game.you.run.vx, game.you.run.vy) / 30 : 0;
          if (game.you.run.hook >= 0) state.lit.add(game.you.run.hook);
          stage.current.onFrame(game);
          for (const g of game.ghosts) {
            if (!g.popped || popped.has(g)) continue;
            popped.add(g);
            const f = ghosts[game.ghosts.indexOf(g)];
            if (f) burst(f.at.x, f.at.y, 90, 5, ["#3f78ff", "#7ff0ff", "#cfe0ff"]);
          }
          if (game.you.time && !popped.has(game.you)) {
            popped.add(game.you);
            if (game.you.won !== false) {
              cheer = 0;
              city.towers.forEach((t, i) => i % 2 && burst(t.perch, t.top, 26, 7, PARTY, 1.3));
            }
          }
          const rival = game.ghosts.length === 1 && !game.ghosts[0].popped ? game.moment(game.ghosts[0], m) : null;
          const last = city.towers[city.towers.length - 1];
          const next = game.next >= 0 ? city.towers[game.next] : null;
          if (buildings && !game.watching)
            busy = camera.follow({ you: c, speed: speed * 30, rival, hook: next && { x: next.perch, y: next.top }, tall: m.tall, over: game.you.time ? game.you.after : -1, finish: { x: last.perch, y: last.top - m.tall * 0.4 } }, dt) || busy;
          if (game.ended) {
            stage.current.game = null;
            runner.rest();
          } else if (game.moving) busy = true;
          game.ghosts.forEach((g, i) => {
            const f = ghosts[i];
            if (f) {
              f.grow(m.tall * game.size(i), 9);
              busy = (game.faint(i) > 0.01 && f.update(game.moment(g, m), dt)) || busy;
            }
            else if (f === undefined) {
              ghosts[i] = null; // on its way
              makeCityRunner(m.tall, Math.min(3, ratio * 1.4), theme, true).then(
                (made) => {
                  if (stopped || !stage.current.game) {
                    delete ghosts[i];
                    return made.dispose();
                  }
                  ghosts[i] = made;
                  kick();
                },
                (e) => console.error(e),
              );
            }
          });
        }
        if (!stage.current.game || stage.current.game.watching) busy = camera.rest(dt) || busy;
        if (!stage.current.game && ghosts.some(Boolean)) {
          ghosts.forEach((f) => f?.dispose());
          ghosts.length = 0;
        }
        if (speed > 6) {
          // The faster he goes, the more he sheds.
          for (let n = Math.min(5, Math.floor((speed - 4) / 2)); n > 0; n--) {
            shed.push({ x: c.x + (Math.random() - 0.5) * tall * 0.4, y: c.y + (Math.random() - 0.7) * tall * 0.6, vx: 0, vy: 0, age: 0, life: 0.25 + Math.random() * 0.4, warm: Math.random() < 0.45 });
          }
        }
        for (let i = shed.length - 1; i >= 0; i--) {
          const d = shed[i];
          d.age += dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vy += tall * 7 * dt;
          if (d.age >= d.life) shed.splice(i, 1);
        }
        wave.age += dt;
        cheer += dt;
        if (cheer < CHEER_S) busy = true;
        city.towers.forEach((t, i) => {
          passing[i] = speed && c.x > t.left && c.x < t.right ? 1 : Math.max(0, passing[i] - dt * 1.6);
          if (passing[i]) busy = true;
        });
        if (shed.length || wave.age < WAVE_S) busy = true;
        state.lit.forEach((i) => {
          if (glow[i] < 1) {
            glow[i] = Math.min(1, glow[i] + dt * 2.2);
            busy = true;
          }
        });
        if (figure) busy = figure.grow(stage.current.game && m ? m.tall : tall * 1.4, dt) || busy;
        if (figure && stage.current.game && m) busy = figure.update(c, dt) || busy;
        else if (figure && !runner.away() && figure.update(runner.moment(), dt)) busy = true;
        draw();
        document.documentElement.toggleAttribute("data-racing", camera.active && (game && !game.watching ? !game.you.time || game.you.after < FINISH_S + 0.4 : camera.view.zoom > 1.02));
        const ran = stage.current.game;
        if (ran && m && !ran.watching && ran.you.time && ran.you.after > 0.95 && snapped !== ran) {
          snapped = ran;
          const { perch, top } = city.towers[city.towers.length - 1];
          const photo = takePhoto({ x: perch, y: top - m.tall * 0.4 });
          if (photo) stage.current.onPhoto(photo);
        }
        if (asStill() && !stage.current.game) return still();
        if (busy) frame = requestAnimationFrame(tick);
        else if (!stage.current.game && runner.on >= 0) {
          clearTimeout(boredom);
          boredom = window.setTimeout(() => {
            if (!seen || !free || document.hidden || stage.current.game) return;
            runner.doze();
            kick();
          }, BORED_MS);
        }
      };
      const kick = () => {
        if (frame || !seen || (asStill() && !stage.current.game)) return;
        before = performance.now();
        frame = requestAnimationFrame(tick);
      };

      const still = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        state.risen = 1;
        state.crossed = true;
        runner.rest();
        figure?.grow(tall * 1.4, 9);
        figure?.update(runner.moment(), 9);
        draw();
      };
      const followMotion = () => (asStill() && !stage.current.game ? still() : kick());

      const towerAt = (e: MouseEvent) => {
        const at = box.getBoundingClientRect();
        const x = e.clientX - at.left;
        const y = e.clientY - at.top;
        return { x, y, tower: city.towers.findIndex((t) => x >= t.left - 6 && x <= t.right + 6 && y >= t.top - tall && y <= city.base) };
      };
      const onMove = (e: PointerEvent) => {
        if (asStill()) return;
        const { x, y, tower } = towerAt(e);
        idle = 0;
        lean.x = (x / width) * 2 - 1;
        lean.y = 1 - (y / height) * 2;
        box.style.cursor = tower >= 0 ? "pointer" : "";
        clearTimeout(boredom);
        runner.rouse();
        runner.lookAt(x, y);
        kick();
      };
      const onClick = (e: MouseEvent) => {
        const { tower } = towerAt(e);
        if (tower < 0 || asStill() || stage.current.game) return;
        if (tower === runner.on) runner.poke();
        else runner.go(tower);
        kick();
      };
      const onTop = (e: MouseEvent) => {
        if (!(e.target as Element | null)?.closest?.("[data-to-top]") || asStill() || stage.current.game) return;
        const { bottom } = box.getBoundingClientRect();
        if (bottom < tall * 2 || !runner.zip()) return;
        // The page waits a moment, or it would leave before he does.
        e.preventDefault();
        e.stopPropagation();
        window.setTimeout(scrollToTop, 380);
        kick();
      };

      const watch = new IntersectionObserver(
        (entries) => {
          // A busy page hands over several at once: the last is how it is now.
          const entry = entries[entries.length - 1];
          seen = entry.isIntersecting;
          // There's one of him on the page: here he waits until he has left
          // the section above, and there until he has left the city.
          const part = entry.intersectionRatio;
          if (!giveBack && (part >= TAKES || stage.current.game)) {
            giveBack = borrowRunner(() => {
              free = true;
              if (asStill() && !stage.current.game) still();
              else kick();
            });
          } else if (giveBack && part < GIVES && !stage.current.game) {
            giveBack();
            giveBack = null;
            free = posting = false;
            runner.leave();
            draw();
          }
          // Gone, he comes in again on the next visit.
          if (runner.away() && part < GIVES) state.crossed = false;
          kick();
        },
        { threshold: [0, GIVES, TAKES] },
      );
      watch.observe(box);
      box.addEventListener("pointermove", onMove);
      box.addEventListener("click", onClick);
      document.addEventListener("click", onTop, true);
      const onScroll = () => {
        idle = 0;
        kick();
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      const offMotion = onMotionPaused(followMotion);

      stage.current.wake = kick;
      stage.current.dare = (yes) => {
        if (asStill() || stage.current.game) return;
        clearTimeout(boredom);
        runner.dare(yes);
        kick();
      };
      stage.current.where = () => {
        const { x, y } = runner.moment();
        return mapped()!.back(x, y);
      };
      if (asStill() && !stage.current.game) still();
      else {
        if (state.crossed) runner.rest();
        draw();
      }
      const build = async () => {
        if (stopped) return;
        // Seen, being quick matters more than being smooth.
        const pace = box.getBoundingClientRect().top < innerHeight ? 24 : 4;
        const made = await makeBuildings(city, sky, under, Math.min(1.5, ratio), theme, pace, () => stopped).catch(() => null);
        if (!made && !stopped) {
          refused = true;
          start();
        }
        if (!made) return;
        await made.ready().catch(() => undefined);
        if (stopped) return made.dispose();
        made.canvas.style.cssText = `position:absolute;left:0;top:${-sky}px;width:${width}px;height:${sky + height + under}px;pointer-events:none`;
        box.insertBefore(made.canvas, el);
        buildings = made;
        if (asStill() && !stage.current.game) still();
        else {
          draw();
          kick();
        }
      };
      const built = solid ? build() : Promise.resolve();
      // About 1.4 times what the swinging counts as his height.
      built.then(() => whenIdle(400)).then(() => (stopped ? null : makeCityRunner(tall * 1.4, Math.min(3, ratio * 1.4), theme))).then(
        (f) => {
          if (!f) return;
          if (stopped) return f.dispose();
          figure = f;
          onReady();
          if (asStill() && !stage.current.game) still();
          else {
            if (state.crossed) figure.update(runner.moment(), 9);
            draw();
            kick();
          }
        },
        () => {
          const picture = new Image();
          picture.onload = () => {
            if (stopped) return;
            photo = picture;
            draw();
          };
          picture.src = `${import.meta.env.BASE_URL}figures/runner.webp`;
        },
      );

      stop = () => {
        cancelAnimationFrame(frame);
        document.documentElement.removeAttribute("data-racing");
        stopped = true;
        clearTimeout(boredom);
        giveBack?.();
        figure?.dispose();
        buildings?.canvas.remove();
        buildings?.dispose();
        buildings = null;
        ghosts.forEach((f) => f?.dispose());
        ghosts.length = 0;
        figure = null;
        watch.disconnect();
        box.removeEventListener("pointermove", onMove);
        box.removeEventListener("click", onClick);
        document.removeEventListener("click", onTop, true);
        window.removeEventListener("scroll", onScroll);
        offMotion();
        stop = () => {};
      };
    };

    // The letters are cut from the page's own font.
    let size = "";
    const resize = new ResizeObserver(() => {
      const next = `${box.clientWidth}x${box.clientHeight}`;
      if (next === size) return;
      // The first time at once. Again (another size or theme) once nothing
      // else is going on, if it's out of sight.
      if (reached.current.begun) atRest(box, 900).then(() => !gone && start());
      else start();
      reached.current.begun = true;
      size = next;
    });
    let gone = false;
    document.fonts.load('800 200px "Inter Tight"').finally(() => {
      if (!gone) resize.observe(box);
    });
    return () => {
      gone = true;
      resize.disconnect();
      stop();
    };
  }, [theme, stage, onReady]);

  return <canvas ref={canvas} className="absolute left-0 w-full h-0 pointer-events-none" />;
};

export default Scene;
