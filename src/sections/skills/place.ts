// Skills' tower as the rest of the page meets it: where a point of it is in
// the window, and how its floors give. The tower is drawn that way
// (floors.ts) and Runner stands on it that way (runner/rings.ts). No three.js
// here, so the first bundle stays small.

export const FLOORS = 4;
export const RADIUS = 1.9;
export const SPACING = 1.45;
/** How far it leans towards us, so there's floor to see. */
export const TILT = 0.17;
/** From the eye to its middle. All in the tower's own units. */
export const FAR = 34;

export const heightOf = (floor: number) => ((FLOORS - 1) / 2 - floor) * SPACING;

/** `x`, `y`: its middle in the window; `unit`: pixels to one of its units there. */
export type View = { x: number; y: number; unit: number };

export const tower = {
  /** Null while it isn't there. */
  view: null as (() => View) | null,
  /** Draws it again: after its floors were moved, or something on them. */
  wake: () => {},
  /** Each floor, top to bottom: pressed down by `dip` at its rim at the angle
      `at` (radians, 90° at the front), and `lift` off its place. */
  floors: Array.from({ length: FLOORS }, () => ({ at: Math.PI / 2, dip: 0, lift: 0 })),
};

/** Where it will stand, before it's there. */
const expected = (): View => ({ x: innerWidth * 0.79, y: innerHeight * 0.56, unit: innerHeight * 0.138 });

/** A point of the tower in the window, and the pixels to a unit there. */
export const towerPoint = (x: number, y: number, z: number) => {
  const view = tower.view?.() ?? expected();
  const px = (view.unit * FAR) / (FAR - (y * Math.sin(TILT) + z * Math.cos(TILT)));
  return { x: view.x + x * px, y: view.y - (y * Math.cos(TILT) - z * Math.sin(TILT)) * px, px };
};

/** How much lower a floor is at an angle and a distance from its middle. */
export const dipAt = (floor: number, angle: number, radius: number) => {
  const { at, dip, lift } = tower.floors[floor];
  return (dip / 2) * (1 + (Math.cos(angle - at) * radius) / RADIUS) - lift;
};
