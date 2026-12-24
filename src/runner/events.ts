// How the page and Runner hear of each other, without either loading the
// other: this file has nothing in it, so any part of the page may import it.

const listeners = new Set<(event: string) => void>();
/** Tells him something happened ("contact:sent"); the scene he's in may
    react (Scene.hear). Nothing happens if he isn't about. */
export const tellRunner = (event: string) => listeners.forEach((fn) => fn(event));
export const onTold = (fn: (event: string) => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

let under: ((x: number, y: number) => boolean) | null = null;
/** Is Runner at this point of the window, and will he react to a click? */
export const runnerAt = (x: number, y: number) => under?.(x, y) ?? false;
export const onRunner = (fn: (x: number, y: number) => boolean) => {
  under = fn;
  return () => {
    if (under === fn) under = null;
  };
};

/** Pushes something on the page as if he had touched it: pixels, degrees
    and a factor, on top of whatever else moves it; null puts it back. Not
    for elements with Tailwind's translate, rotate or scale classes, which
    use the same properties: push their parent. */
export const nudge = (el: HTMLElement | SVGElement | null, by: { x?: number; y?: number; turn?: number; size?: number } | null) => {
  if (!el) return;
  el.style.translate = by ? `${by.x ?? 0}px ${by.y ?? 0}px` : "";
  el.style.rotate = by?.turn ? `${by.turn}deg` : "";
  el.style.scale = by?.size !== undefined ? `${by.size}` : "";
};
