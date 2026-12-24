// About's small world (sections/about/), as Runner meets it: where its top is
// in the window, and how it turns under his feet. The section turns it with
// the scroll; he runs to stay on top.

import type { Point } from "./director";

export const world = {
  /** How fast it turns (radians a second); above zero he runs ahead, to the right. */
  speed: 0,
  /** How far it has turned, in radians: 0 is the first step's place, on top. */
  at: 0,
  /** Whether what's under him is the sea. */
  wet: false,
  /** Where his feet go, and how tall he is on it, in pixels; null while there's no world. */
  top: null as (() => Point & { tall: number }) | null,
};
