import React, { useCallback, useRef } from "react";
import { beat, clamp01, smooth, useArrival, useDots, type DotScene } from "./dots";

const PAGES = 3;
const LINES = 9;
const GAP = 14;
const TOP = 6;
// Room under the pages for the passages pulled out of them.
const STRIP = 34;
const PITCH = 3.4;
// The passage that matches on each page: its first line. Each is two lines.
const PASSAGES = [5, 2, 6];

const tilt = (page: number) => (beat(page, 5) - 0.5) * 0.07;

type PagesScene = DotScene & { home: Float32Array; pulled: Float32Array; passage: Uint8Array };

// Retrieval as a picture: loose pages of text, a passage on each that lights
// up, and those passages pulled out to the source below while the rest dims.
const build = (width: number, height: number): PagesScene => {
  const page = (width - GAP * (PAGES - 1)) / PAGES;
  const inset = page * 0.1;
  const across = Math.floor((page - inset * 2) / PITCH);
  const tall = height - TOP - STRIP;
  const step = (tall - 24) / LINES;
  const home: number[] = [];
  const pulled: number[] = [];
  const passages: number[] = [];
  for (let p = 0; p < PAGES; p++) {
    const turn = tilt(p);
    const cx = p * (page + GAP) + page / 2;
    const cy = TOP + tall / 2;
    for (let l = 0; l < LINES; l++) {
      const line = l - PASSAGES[p];
      const matches = line === 0 || line === 1;
      // A short heading, then lines that run ragged, with gaps for words.
      const end = across * (l === 0 ? 0.55 : l === LINES - 1 ? 0.45 : 0.84 + beat(p * 9 + l, 1) * 0.16);
      const rows = l === 0 ? 3 : 2;
      let word = 0;
      for (let c = 0; c < end; c++) {
        if (word-- === 0) {
          word = 3 + Math.floor(beat(p * 97 + l * 13 + c, 2) * 5);
          if (c > 0) continue;
        }
        for (let r = 0; r < rows; r++) {
          const x = inset + (c + 0.5) * PITCH - page / 2;
          const y = 14 + l * step + r * PITCH - tall / 2;
          home.push(cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn));
          pulled.push(p * (page + GAP) + inset + (c + 0.5) * PITCH, height - 19 + line * 10 + r * PITCH);
          passages.push(matches ? 1 : 0);
        }
      }
    }
  }
  return {
    count: passages.length,
    size: PITCH * 0.8,
    at: new Float32Array(home),
    home: new Float32Array(home),
    pulled: new Float32Array(pulled),
    hue: new Uint8Array(passages.length),
    strength: 0.85,
    passage: new Uint8Array(passages),
  };
};

// The pages on their own first, then the passages light up, then they move.
const retrieve = (scene: PagesScene, t: number) => {
  scene.strength = 0.85 - 0.45 * smooth(clamp01((t - 0.25) / 0.25));
  for (let i = 0; i < scene.count; i++) {
    if (!scene.passage[i]) continue;
    scene.hue[i] = t > 0.2 + beat(i, 1) * 0.15 ? 1 : 0;
    const k = smooth(clamp01((t - 0.55 - beat(i, 2) * 0.15) / 0.3));
    scene.at[i * 2] = scene.home[i * 2] + (scene.pulled[i * 2] - scene.home[i * 2]) * k;
    scene.at[i * 2 + 1] = scene.home[i * 2 + 1] + (scene.pulled[i * 2 + 1] - scene.home[i * 2 + 1]) * k;
  }
};

const Pages = ({ onFound }: { onFound: () => void }) => {
  const played = useRef(false);
  const make = useCallback((el: HTMLElement) => {
    const scene = build(el.clientWidth, el.clientHeight);
    if (played.current) retrieve(scene, 1);
    return scene;
  }, []);
  const { box, canvas, ready, play } = useDots(make);
  const arrive = useCallback(() => {
    played.current = true;
    play((scene, t) => {
      retrieve(scene, t);
      if (t >= 0.9) onFound();
    }, 3600);
  }, [play, onFound]);
  useArrival(box, ready, arrive);
  return (
    <div ref={box} role="img" aria-label="An illustration: three pages of text, with the passage that matches on each pulled out as the source." className="relative mt-5 h-[230px] md:h-[270px]">
      {Array.from({ length: PAGES }, (_, p) => (
        <span
          key={p}
          className="absolute rounded-md border border-primary-text/15 bg-primary-text/[0.05]"
          style={{ top: TOP, bottom: STRIP, width: `calc((100% - ${GAP * (PAGES - 1)}px) / ${PAGES})`, left: `calc((100% + ${GAP}px) / ${PAGES} * ${p})`, transform: `rotate(${tilt(p)}rad)` }}
        />
      ))}
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" />
    </div>
  );
};

export default Pages;
