import { clamp01, smooth } from "./try/dots";

// One frame of the change between two pinned projects (Leads.tsx), written
// straight to the page's transforms as it scrolls.

export type Place = {
  /** Which project is leaving, and how far the change to the next has gone
      (0 → 1). The first arrives from -1 and the last leaves to its own next. */
  from: number;
  t: number;
  /** The same as one number, eased: whole while a project is in place, and a
      touch past it just before it settles. */
  at: number;
};

const ramp = (a: number, b: number, x: number) => smooth(clamp01((x - a) / (b - a)));

const DEPTH = "perspective(1400px)";

// The boxes are a deck: the next comes up from below, tilted back, and lands
// on top, while the one before sinks away and darkens behind it.
const pose = (d: number, coming: boolean) => {
  const away = Math.abs(d);
  return coming
    ? { transform: `${DEPTH} translateY(${d * 105}vh) rotateX(${-d * 58}deg)`, opacity: 1, shade: 0 }
    : { transform: `${DEPTH} translateY(${d * 7}vh) translateZ(${d * 600}px) rotateX(${-d * 16}deg)`, opacity: 1 - ramp(0.7, 0.98, away), shade: 0.65 * Math.min(1, away) };
};

export type Parts = { scene: HTMLElement; card: HTMLElement; text: HTMLElement; rolls: { el: HTMLElement; order: number }[] };

/** Finds what moves in a project's scene. `data-roll` is a thing that rolls
    behind its mask, and when: 0 first, 1 last. */
export const partsOf = (scene: HTMLElement): Parts => ({
  scene,
  card: scene.querySelector<HTMLElement>("[data-card]")!,
  text: scene.querySelector<HTMLElement>("[data-text]")!,
  rolls: [...scene.querySelectorAll<HTMLElement>("[data-roll]")].map((el) => ({ el, order: Number(el.dataset.roll) })),
});

export const applyChange = (parts: Parts, index: number, place: Place, paused: boolean) => {
  const { scene, card, text, rolls } = parts;
  const { from, t } = place;
  const settled = t <= 0 || t >= 1;
  const here = settled ? (t >= 1 ? from + 1 : from) === index : index === from || index === from + 1;
  scene.style.visibility = here ? "visible" : "hidden";
  if (!here) return;
  const coming = !settled && index === from + 1;
  // Masks open once it's in place, so nothing clips a focus ring.
  text.toggleAttribute("data-settled", settled);

  if (paused) {
    const seen = settled ? 1 : coming ? ramp(0.5, 1, t) : 1 - ramp(0, 0.5, t);
    card.style.transform = "none";
    card.style.setProperty("--shade", "0");
    card.style.opacity = text.style.opacity = `${seen}`;
    rolls.forEach(({ el }) => (el.style.transform = "none"));
    return;
  }

  text.style.opacity = "1";
  const { transform, opacity, shade } = pose(settled ? 0 : index - place.at, coming);
  card.style.transform = settled ? "none" : transform;
  card.style.opacity = settled ? "1" : `${opacity}`;
  card.style.setProperty("--shade", settled ? "0" : `${shade}`);
  card.style.zIndex = `${index + 1}`;
  for (const { el, order } of rolls) {
    // The new words push the old ones out: both roll up behind the same
    // mask, the new just behind. Further down, where one project's lines don't
    // sit at the other's heights, the old ones are well ahead, so no line is
    // ever read through another.
    const begins = 0.12 + order * 0.36;
    const goes = 0.12 + order * 0.16;
    const y = settled ? 0 : coming ? 115 * (1 - ramp(begins + 0.05, begins + 0.43, t)) : -115 * ramp(goes, goes + 0.34, t);
    el.style.transform = y ? `translateY(${y}%)` : "none";
  }
};
