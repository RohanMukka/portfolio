import { useSyncExternalStore } from "react";
import { motionPaused } from "./motion";
import { isSoftwareRendering } from "./rendering";

export type Theme = "light" | "dark";

// The site opens dark. The key is new with the dark-first design, so a choice
// saved on the old light-first site doesn't carry over. index.html applies the
// saved theme before the first paint, so the page never flashes the other one.
const KEY = "color-theme";

export const currentTheme = (): Theme =>
  document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";

export const setTheme = (theme: Theme) => {
  document.documentElement.setAttribute("data-theme", theme);
  // Phones tint their browser bar to match the page.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0a0a0d" : "#f4f1ea");
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
};

/** Switches the theme from a point of the window: it spreads from there as a
    wave of dots (index.css, "wave"). Browsers without view transitions,
    paused motion and machines without a graphics card just switch. */
export const spreadTheme = (theme: Theme, x: number, y: number) => {
  if (!document.startViewTransition || motionPaused() || isSoftwareRendering()) return setTheme(theme);
  const root = document.documentElement;
  root.style.setProperty("--wave-x", `${x}px`);
  root.style.setProperty("--wave-y", `${y}px`);
  // As far as the furthest corner, and the band of dots behind it.
  root.style.setProperty("--wave-far", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 330}px`);
  root.dataset.wave = "";
  document.startViewTransition(() => setTheme(theme)).finished.finally(() => delete root.dataset.wave);
};

// The theme as React state, read from the page itself, so every theme
// button (the navbar's, a case study's) and anything themed stays in step
// whichever one was pressed.
const watchTheme = (fn: () => void) => {
  const seen = new MutationObserver(fn);
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => seen.disconnect();
};
export const useTheme = () => useSyncExternalStore(watchTheme, currentTheme);
