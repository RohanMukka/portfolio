// The mouse, a pen or a finger on Runner. A press that moves picks him up;
// a short one that doesn't is still a click, for whatever he does with it.
// Buttons, links and fields under him always come first.

import type { Point } from "../director";

const CONTROLS = "a, button, input, textarea, select, label, summary, [role='button'], [contenteditable='true']";
/** Moved this far, in CSS pixels, a press is a drag. */
const DRAG = 5;

export type Hands = {
  /** Is he here, and free to be picked up? */
  at: (x: number, y: number) => boolean;
  grab: (p: Point) => boolean;
  move: (p: Point) => void;
  drop: () => void;
};

export const hands = ({ at, grab, move, drop }: Hands) => {
  let pressed: { id: number; from: Point } | null = null;
  let holding = false;
  const hold = (on: boolean) => {
    holding = on;
    document.documentElement.toggleAttribute("data-holding", on);
  };

  const free = (e: Event, x: number, y: number) => at(x, y) && !(e.target instanceof Element && e.target.closest(CONTROLS));

  const onDown = (e: PointerEvent) => {
    if (pressed || e.button !== 0 || !free(e, e.clientX, e.clientY)) return;
    pressed = { id: e.pointerId, from: { x: e.clientX, y: e.clientY } };
  };
  // Pressing on him mustn't start selecting the text behind him.
  const onMouseDown = (e: MouseEvent) => {
    if (pressed && e.button === 0) e.preventDefault();
  };
  // Nor a finger on him scroll the page.
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0];
    if (e.cancelable && e.touches.length === 1 && t && free(e, t.clientX, t.clientY)) e.preventDefault();
  };
  const onMove = (e: PointerEvent) => {
    if (!pressed || e.pointerId !== pressed.id) return;
    const p = { x: e.clientX, y: e.clientY };
    if (!holding) {
      if (Math.hypot(p.x - pressed.from.x, p.y - pressed.from.y) < DRAG) return;
      if (!grab(pressed.from)) return void (pressed = null);
      hold(true);
      // Still his when the pointer leaves the window.
      document.documentElement.setPointerCapture(e.pointerId);
    }
    move(p);
  };
  // The click that ends a drag isn't a click on anything.
  const swallow = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };
  const onUp = (e: PointerEvent) => {
    if (!pressed || e.pointerId !== pressed.id) return;
    pressed = null;
    if (!holding) return;
    hold(false);
    drop();
    addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", swallow, true), 50);
  };
  const onBlur = () => {
    pressed = null;
    if (!holding) return;
    hold(false);
    drop();
  };

  const touch = matchMedia("(any-pointer: coarse)").matches;
  addEventListener("pointerdown", onDown, { passive: true });
  addEventListener("mousedown", onMouseDown);
  if (touch) addEventListener("touchstart", onTouch, { passive: false });
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerup", onUp, { passive: true });
  addEventListener("pointercancel", onUp, { passive: true });
  addEventListener("blur", onBlur);
  return () => {
    hold(false);
    removeEventListener("pointerdown", onDown);
    removeEventListener("mousedown", onMouseDown);
    removeEventListener("touchstart", onTouch);
    removeEventListener("pointermove", onMove);
    removeEventListener("pointerup", onUp);
    removeEventListener("pointercancel", onUp);
    removeEventListener("blur", onBlur);
    removeEventListener("click", swallow, true);
  };
};
