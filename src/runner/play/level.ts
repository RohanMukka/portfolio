// The page as something to stand on: the tops of its headings, lines of
// text, boxes, buttons and pictures, and in the hero the letters of the name.
// Read from the page as it is, never changed, apart from the little dip a
// thing makes when he lands on it.

import { pagePosition } from "../../stage/name";
import { footholds, pressFoothold, stageState } from "../../stage/store";

export type Ledge = {
  /** In CSS pixels of the window, read again every frame. */
  left: number;
  right: number;
  top: number;
  /** He lands on it, this hard (0 to 1). */
  hit?: (hard: number) => void;
  /** Where along it, from its left, there's something under both feet, if
      that isn't everywhere: a letter isn't as high all the way across. */
  firm?: [from: number, to: number][];
};
/** The nearest place to `x` along a ledge with something under his feet. */
export const footing = ({ left, firm }: Ledge, x: number): number => {
  let near = Infinity;
  let best = x;
  for (const [from, to] of firm ?? []) {
    const at = Math.min(left + to, Math.max(left + from, x));
    if (Math.abs(at - x) < near) [best, near] = [at, Math.abs(at - x)];
  }
  return best;
};
type Found = Ledge & { el: Element; dx: number; dy: number; width: number };
export type Words = { left: number; right: number; top: number; bottom: number };

const THINGS = "main :is(h2, h3, h4, p, li, dt, dd, button, a, input, textarea, img, video, figure, table)";
const TEXT = "h2, h3, h4, p, li, dt, dd, a";
/** Narrower than this, in CSS pixels, there's no room for two feet. */
const NARROW = 44;

const pen = document.createElement("canvas").getContext("2d");
/** From the top of a line of text down to the top of its capitals. */
const capitals = (el: Element) => {
  if (!pen) return 0;
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(el);
  pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  const ink = pen.measureText("H");
  return Math.max(0, ink.fontBoundingBoxAscent - ink.actualBoundingBoxAscent);
};
type Line = { left: number; right: number; top: number; bottom: number };
/** The lines of an element's text, as they're drawn: all of a heading's or
    anything else as large, and the first of the rest. */
const linesOf = (el: Element): Line[] => {
  const range = document.createRange();
  range.selectNodeContents(el);
  const all: Line[] = [];
  const many = /^H\d$/.test(el.tagName) || parseFloat(getComputedStyle(el).fontSize) >= 22;
  for (const r of range.getClientRects()) {
    if (r.width < 2 || r.height < 2) continue;
    const line = all[all.length - 1];
    if (!line) all.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    else if (r.top < line.top + (line.bottom - line.top) * 0.5) {
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
    } else if (many) all.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    else break;
  }
  return all;
};

const dip = (el: Element, hard: number) => {
  if (hard < 0.08 || !(el instanceof HTMLElement)) return;
  const by = 3 + 9 * hard;
  // Added to whatever else moves it, and gone by itself.
  el.animate([{ translate: "0 0" }, { translate: `0 ${by}px`, offset: 0.22 }, { translate: `0 ${-by * 0.35}px`, offset: 0.55 }, { translate: "0 0" }], { duration: 460, easing: "ease-out", composite: "add" });
};

type Top = Ledge & { x: number; y: number; width: number };
/** Each letter of the name as it's drawn in points: how high it is, and where
    along it the top is that high. The tall ones have two: the stem, and the
    rest at the height of an x. From layout, as the points are (stage/name.ts):
    the page's own letters, unseen behind them, rise toward the pointer. */
const nameTops = (): Top[] => {
  const heading = document.querySelector<HTMLElement>("[data-hero-name]");
  const page = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!heading || !page) return [];
  const style = getComputedStyle(heading);
  const size = parseFloat(style.fontSize);
  const line = parseFloat(style.lineHeight) || size * 0.8;
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  page.font = font;
  const low = page.measureText("x").actualBoundingBoxAscent;
  const slack = size * 0.03;
  const foot = size * 0.04;
  const found = new Map<string, Ledge[]>(); // from the letter's origin
  const topsOf = (char: string): Ledge[] => {
    const ink = page.measureText(char);
    const pad = Math.ceil(ink.actualBoundingBoxLeft) + 2;
    const width = pad + Math.ceil(ink.actualBoundingBoxRight) + 2;
    const high = Math.ceil(ink.actualBoundingBoxAscent) + 2;
    page.canvas.width = width;
    page.canvas.height = high;
    page.font = font;
    page.fillText(char, pad, high);
    const { data } = page.getImageData(0, 0, width, high);
    const inked = (x: number, y: number) => data[(y * width + x) * 4 + 3] > 128;
    /** Where the topmost ink of a column, under the line `from` above the baseline, is within reach of that line. */
    const level = (from: number): Ledge | null => {
      const firm: [number, number][] = [];
      let left = Infinity;
      let right = 0;
      const line = Math.max(0, Math.round(high - from));
      for (let x = 0; x < width; x++) {
        let y = line;
        while (y < high && !inked(x, y)) y++;
        if (y === high) continue;
        left = Math.min(left, x - pad);
        right = x - pad;
        // Within a letter's stem isn't on top of anything.
        if (y - line > slack || (line > 3 && inked(x, line - 3 - Math.round(slack)))) continue;
        const last = firm[firm.length - 1];
        if (last && last[1] === x - pad - 1) last[1] = x - pad;
        else firm.push([x - pad, x - pad]);
      }
      // His weight is over it, not over its edge.
      const inside = firm.map(([a, b]): [number, number] => {
        const by = Math.min(foot, (b - a) / 2);
        return [a + by - left, b - by - left];
      });
      return firm.length ? { left, right, top: -from, firm: inside } : null;
    };
    const tall = ink.actualBoundingBoxAscent;
    if (/[A-Z]/.test(char) || tall < low * 1.12) return [level(tall)].filter((l) => l !== null);
    const [stem, rest] = [level(tall), level(low)];
    // The stem is no wider than where it's that high.
    if (stem) {
      const [from, to] = stem.firm![0];
      Object.assign(stem, { left: stem.left + from - foot, right: stem.left + to + foot, firm: [[foot, foot + to - from]] });
    }
    return [stem, rest].filter((l) => l !== null);
  };
  const metrics = page.measureText("R");
  const baseline = (line - (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent)) / 2 + metrics.fontBoundingBoxAscent;
  return [...heading.children].flatMap((word) =>
    ([...word.children] as HTMLElement[]).flatMap((letter) => {
      const char = letter.textContent ?? "";
      if (!found.has(char)) found.set(char, topsOf(char));
      const at = pagePosition(letter);
      return found.get(char)!.map((l) => ({ ...l, x: at.x + l.left, y: at.y + baseline + l.top, width: l.right - l.left }));
    }),
  );
};

/** How a letter of the name gives underfoot: seconds since, and how hard. */
type Struck = { t: number; hard: number };

export const makeLevel = () => {
  let found: Found[] = [];
  let name: Top[] = [];
  let nameSize = "";
  let readAt = -Infinity;
  let readY = 0;
  const struck = new Map<number, Struck>();

  const read = () => {
    readAt = performance.now();
    readY = window.scrollY;
    found = [];
    // Its letters are where they were unless the window has changed.
    const size = `${innerWidth} ${innerHeight}`;
    if (footholds.on && stageState.chapter <= 0.05 && size !== nameSize) {
      const had = name;
      name = nameTops();
      nameSize = size;
      if (had.length === name.length) name = had.map((l, i) => Object.assign(l, name[i]));
    }
    for (const el of document.querySelectorAll(THINGS)) {
      const box = el.getBoundingClientRect();
      if (box.width < NARROW || box.height < 8 || box.bottom < -innerHeight || box.top > innerHeight * 2) continue;
      if (el.closest("[data-hero-name], footer, [inert], [aria-hidden='true'], .sr-only")) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const text = el.matches(TEXT);
      const inset = text ? capitals(el) : 0;
      for (const { left, right, top: edge } of text ? linesOf(el) : [box]) {
        const top = edge + inset;
        if (right - left < NARROW) continue;
        // Under something else (a project behind the one on top)?
        const x = Math.min(innerWidth - 1, Math.max(0, (left + right) / 2));
        if (top > 0 && top + 6 < innerHeight) {
          const over = document.elementFromPoint(x, top + 6);
          if (over && !over.contains(el) && !el.contains(over)) continue;
        }
        found.push({ el, dx: left - box.left, dy: top - box.top, width: right - left, left, right, top, hit: (hard) => dip(el, hard) });
      }
    }
  };

  /** Puts the letters where the stage has them now. */
  const placeName = () => {
    for (const l of name) {
      const middle = l.x + l.width / 2;
      let near = 0;
      let under = -1;
      footholds.spots.forEach((spot, i) => {
        if (Math.abs(spot.restX - middle) < Math.abs(footholds.spots[near].restX - middle)) near = i;
        if (spot.restX > l.x && spot.restX < l.x + l.width && Math.abs(spot.restY - l.y) < 4) under = i;
      });
      const { restX, restY, x, y, press } = footholds.spots[under < 0 ? near : under];
      l.left = l.x + x - restX;
      l.right = l.left + l.width;
      // One he can press down takes him with it.
      l.top = l.y + y - restY - (under < 0 ? press : 0);
      l.hit = under < 0 ? undefined : (hard) => void struck.set(under, { t: 0, hard });
    }
  };

  return {
    /** Everything there is to stand on now. Things found keep being the same
        objects until the page is read again. */
    ledges: (): Ledge[] => {
      if (performance.now() - readAt > 900 || Math.abs(window.scrollY - readY) > innerHeight * 0.4) {
        const had = found;
        read();
        // Whatever he may be standing on stays the same thing.
        found = found.map((f) => {
          const was = had.find((h) => h.el === f.el && Math.abs(h.dy - f.dy) < 4);
          return was ? Object.assign(was, f) : f;
        });
      } else
        for (const f of found) {
          const box = f.el.getBoundingClientRect();
          f.left = box.left + f.dx;
          f.right = f.left + f.width;
          f.top = box.top + f.dy;
        }
      // The name is only there while its letters are.
      if (!footholds.on || stageState.chapter > 0.05) return found;
      placeName();
      return [...name, ...found];
    },
    /** The end of each section, all the way across: what catches him when
        there's nothing else. */
    floors: (): Ledge[] => [...document.querySelectorAll("main > section")].map((s) => ({ left: -Infinity, right: Infinity, top: s.getBoundingClientRect().bottom - 8 })),
    /** Where there's something to read, or to type in, now. */
    words: (): Words[] =>
      [...document.querySelectorAll("main :is(h2, h3, h4, p, li, dt, dd, a, button, label, input, textarea, [data-hero-copy])")].flatMap((el) => {
        const box = el.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight || box.width < 8 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];
        if (el.matches("button, input, textarea") || !el.firstChild) return [box];
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].filter((r) => r.width > 8);
      }),
    /** Lets struck letters spring back; true while any still moves. */
    ring: (dt: number, height: number) => {
      for (const [i, s] of struck) {
        s.t += dt;
        const over = s.t > 0.9;
        const press = over ? 0 : Math.exp(-5 * s.t) * Math.sin(Math.min(1, s.t / 0.05) * (Math.PI / 2)) * Math.cos(Math.max(0, s.t - 0.05) * 14);
        pressFoothold(i, press * (0.35 + 0.65 * s.hard) * height * 0.16, over ? 0 : s.hard * Math.sin((s.t / 0.9) * Math.PI));
        if (over) struck.delete(i);
      }
      return struck.size > 0;
    },
    /** Puts the letters back and forgets the page. */
    clear: () => {
      for (const i of struck.keys()) pressFoothold(i, 0, 0);
      struck.clear();
      found = [];
      readAt = -Infinity;
    },
  };
};
