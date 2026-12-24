// The keyboard, for steering Runner. The arrow keys also scroll the page, so
// they're his only once someone has started: with left or right while he's
// out of his scene after a throw, or with the button that says so. Never
// while typing, and Escape gives them back.

export type Keys = {
  /** -1 left, 1 right. */
  side: number;
  down: boolean;
  jump: boolean;
};

const TYPING = "input, textarea, select, [contenteditable='true'], [role='slider'], [role='tablist'], [role='listbox']";
const WHAT: Record<string, "left" | "right" | "down" | "jump"> = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowDown: "down", KeyS: "down", ArrowUp: "jump", KeyW: "jump", Space: "jump" };

export type Pilot = {
  /** Could left or right start it now? */
  ready: () => boolean;
  steering: () => boolean;
  start: () => void;
  press: (keys: Keys, jumped: boolean) => void;
  end: () => void;
};

export const keyboard = (pilot: Pilot) => {
  const down = new Set<string>();
  const tell = (jumped = false) => {
    const is = (what: string) => [...down].some((code) => WHAT[code] === what);
    pilot.press({ side: Number(is("right")) - Number(is("left")), down: is("down"), jump: is("jump") }, jumped);
  };
  const busy = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof Element && !!e.target.closest(TYPING));

  const onDown = (e: KeyboardEvent) => {
    if (e.code === "Escape" && pilot.steering()) return pilot.end();
    const what = WHAT[e.code];
    if (!what || busy(e)) return;
    if (!pilot.steering()) {
      if (!pilot.ready() || !e.code.startsWith("Arrow") || (what !== "left" && what !== "right")) return;
      pilot.start();
    }
    // Space still presses the button that has the focus, but not his own.
    if (e.code === "Space" && e.target instanceof Element && e.target.closest("a, button, summary") && !e.target.closest("[data-play]")) return;
    e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    tell(what === "jump");
  };
  const onUp = (e: KeyboardEvent) => {
    if (down.delete(e.code)) tell();
    if (e.code === "Space" && pilot.steering() && e.target instanceof Element && e.target.closest("[data-play]")) e.preventDefault();
  };
  const release = () => {
    down.clear();
    if (pilot.steering()) tell();
  };
  // Going to type something, or scrolling by hand, is the end of the game.
  const onFocus = (e: FocusEvent) => {
    if (pilot.steering() && e.target instanceof Element && e.target.closest(TYPING)) pilot.end();
  };
  const onWheel = () => {
    if (pilot.steering()) pilot.end();
  };

  addEventListener("keydown", onDown);
  addEventListener("keyup", onUp);
  addEventListener("blur", release);
  addEventListener("focusin", onFocus);
  addEventListener("wheel", onWheel, { passive: true });
  return () => {
    removeEventListener("keydown", onDown);
    removeEventListener("keyup", onUp);
    removeEventListener("blur", release);
    removeEventListener("focusin", onFocus);
    removeEventListener("wheel", onWheel);
  };
};
