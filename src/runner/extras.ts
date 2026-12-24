// What's drawn around Runner in plain elements: his lines, the sign over
// his head, and what hides him.

import { currentTheme } from "../lib/theme";
import type { Box, Point } from "./director";

/** Short signs only: they're drawn as text, or as a drop. */
export type Mark = "!" | "?" | "!?" | "…" | "z" | "zz" | "zzz" | "♪" | "♥" | "sweat";

const DROP = `<svg viewBox="0 0 10 14" width="0.55em" height="0.77em"><path d="M5 0C6.5 4 10 6 10 9.5a5 4.5 0 0 1-10 0C0 6 3.5 4 5 0Z" fill="currentColor"/></svg>`;

export const makeExtras = (layer: HTMLElement) => {
  const lines: HTMLElement[] = [];
  const sign = document.createElement("div");
  sign.style.cssText = "position:absolute;left:0;top:0;display:none;will-change:transform";
  const text = document.createElement("div");
  text.style.cssText = "font-weight:800;line-height:1;transform:translate(-50%,-100%);transform-origin:50% 100%;white-space:nowrap";
  sign.append(text);
  layer.append(sign);
  let shown: Mark | null = null;

  const mark = (next: Mark | null, x = 0, y = 0, height = 100, pops = true) => {
    if (!next) {
      if (shown) sign.style.display = "none";
      shown = null;
      return;
    }
    sign.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
    if (next === shown) return;
    shown = next;
    const dark = currentTheme() === "dark";
    sign.style.display = "";
    sign.style.fontSize = `${Math.round(height * 0.24)}px`;
    sign.style.color = next === "♥" ? "#e0457b" : next === "sweat" || next[0] === "z" ? (dark ? "#9cc2ff" : "#1d3fbf") : "#ff7a3d";
    if (next === "sweat") text.innerHTML = DROP;
    else text.textContent = next;
    if (pops)
      text.animate(
        [
          { transform: "translate(-50%,-60%) scale(0.3)", opacity: 0 },
          { transform: "translate(-50%,-112%) scale(1.25)", opacity: 1, offset: 0.55 },
          { transform: "translate(-50%,-100%) scale(1)", opacity: 1 },
        ],
        { duration: 240, easing: "ease-out" },
      );
  };

  return {
    lines: (all: [Point, Point][]) => {
      const colour = currentTheme() === "dark" ? "#9cc2ff" : "#1d3fbf";
      all.forEach(([a, b], i) => {
        let line = lines[i];
        if (!line) {
          line = lines[i] = document.createElement("div");
          line.style.cssText = "position:absolute;left:0;top:0;height:2px;width:100px;border-radius:2px;transform-origin:0 50%;will-change:transform";
          layer.append(line);
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        line.style.background = colour;
        line.style.transform = `translate3d(${a.x}px,${a.y - 1}px,0) rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy) / 100})`;
        line.style.display = "";
      });
      for (let i = all.length; i < lines.length; i++) lines[i].style.display = "none";
    },
    mark,
    /** Shows the canvas, which is at `at`, only within one box and not
        where the others are. */
    clip: (canvas: HTMLElement, at: Box, behind: Box[] = [], within: Box | null = null) => {
      if (!behind.length && !within) {
        if (canvas.style.clipPath) canvas.style.clipPath = "";
        return;
      }
      const box = (b: Box) => {
        // Kept to the canvas, so two that overlap outside it can't matter.
        const x0 = Math.min(at.width, Math.max(0, b.x - at.x));
        const y0 = Math.min(at.height, Math.max(0, b.y - at.y));
        const x1 = Math.min(at.width, Math.max(0, b.x + b.width - at.x));
        const y1 = Math.min(at.height, Math.max(0, b.y + b.height - at.y));
        return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
      };
      canvas.style.clipPath = `path(evenodd,"${box(within ?? at)}${behind.map(box).join("")}")`;
    },
    hide: () => {
      lines.forEach((l) => (l.style.display = "none"));
      mark(null);
    },
    dispose: () => {
      lines.forEach((l) => l.remove());
      sign.remove();
    },
  };
};
