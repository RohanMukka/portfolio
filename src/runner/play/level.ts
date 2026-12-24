// The page as something to stand on: the tops of its headings, lines of
// text, boxes, buttons and pictures, and in the hero the letters of the name.
// Read from the page as it is, never changed, apart from the little dip a
// thing makes when he lands on it.

import { footholds, pressFoothold, stageState } from "../../stage/store";

export type Ledge = {
  /** In CSS pixels of the window, read again every frame. */
  left: number;
  right: number;
  top: number;
  /** He lands on it, this hard (0 to 1). */
  hit?: (hard: number) => void;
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

/** The tops of the name's letters: capitals and the round ones all the way
    across, the tall ones' stems apart (footholds has those, and moves them). */
const nameTops = (): Ledge[] => {
  const heading = document.querySelector<HTMLElement>("[data-hero-name]");
  if (!heading || !pen) return [];
  const style = getComputedStyle(heading);
  const size = parseFloat(style.fontSize);
  const line = parseFloat(style.lineHeight) || size * 0.8;
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const low = pen.measureText("x").actualBoundingBoxAscent;
  return [...heading.children].flatMap((word) =>
    [...word.children].map((letter) => {
      const char = letter.textContent ?? "";
      const ink = pen!.measureText(char);
      const box = letter.getBoundingClientRect();
      const baseline = box.top + (line - (ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent)) / 2 + ink.fontBoundingBoxAscent;
      const up = /[A-Z]/.test(char) ? ink.actualBoundingBoxAscent : low;
      return { left: box.left - ink.actualBoundingBoxLeft, right: box.left + ink.actualBoundingBoxRight, top: baseline - up };
    }),
  );
};

/** How a letter of the name gives underfoot: seconds since, and how hard. */
type Struck = { t: number; hard: number };

export const makeLevel = () => {
  let found: Found[] = [];
  let name: Ledge[] = [];
  let nameY = 0;
  let readAt = -Infinity;
  let readY = 0;
  const struck = new Map<number, Struck>();

  const read = () => {
    readAt = performance.now();
    readY = nameY = window.scrollY;
    found = [];
    name = stageState.chapter > 0.05 ? [] : nameTops();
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

  const letters: Ledge[] = footholds.spots.map((_, i) => ({ left: 0, right: 0, top: 0, hit: (hard) => void struck.set(i, { t: 0, hard }) }));

  return {
    /** Everything there is to stand on now. Things found keep being the same
        objects until the page is read again. */
    ledges: (height: number): Ledge[] => {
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
      footholds.spots.forEach(({ x, y }, i) => Object.assign(letters[i], { left: x - height * 0.24, right: x + height * 0.24, top: y }));
      if (nameY !== window.scrollY) {
        name = nameTops();
        nameY = window.scrollY;
      }
      return [...letters, ...name, ...found];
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
