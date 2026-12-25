// ReviewGuard's chart (sections/work/try/ReviewChart.tsx): the reviews in its
// copy of YelpCHI as dots.
//
//   step 0  by "date", which is only the review's ID counted in minutes, so
//           each column is 1,440 IDs, not a day anyone posted on: genuine
//           reviews stand up from a line, fakes hang below it
//   step 1  the date taken away: the order ReviewGuard puts them in, from the
//           reviews it finds most genuine to the ones it finds most fake
//   step 2  the same, by the behaviour model that knows each business's and
//           reviewer's history
//
// In steps 1 and 2 each column holds an equal share, fakes at the bottom.
import days from "../data/proof/reviewguard-days.json";
import ranks from "../data/proof/reviewguard-ranks.json";

export { days };
export const COLUMNS = days.genuine.length;
export const STEPS = 3;

if (ranks.columns !== COLUMNS) throw new Error("the chart's steps need the same number of columns");

/** Reviews to a dot, and on phones. */
export const REVIEWS_PER_DOT = 3;
export const PHONE_SHARE = 5;

// Shares each column out into dots, carrying what rounding leaves over to
// the next one, so the totals stay right.
const share = (list: number[], per: number) => {
  let sum = 0;
  return list.map((n) => {
    const before = Math.round(sum / per);
    sum += n;
    return Math.round(sum / per) - before;
  });
};

export type Dots = {
  count: number;
  /** Per dot and step: its column, and its place in the column's stack. */
  column: Float32Array[];
  place: Float32Array[];
  fake: Uint8Array;
};

/** Where each dot stands in each step. A dot is the same kind of review
    (genuine or fake) in every step; which one of its kind it stands for
    in the next step is arbitrary. */
export const makeDots = (per: number): Dots => {
  const up = share(days.genuine, per);
  const down = share(days.fake, per);
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const fakes = sum(down);
  const count = sum(up) + fakes;
  const column = Array.from({ length: STEPS }, () => new Float32Array(count));
  const place = Array.from({ length: STEPS }, () => new Float32Array(count));
  const fake = new Uint8Array(count).fill(1, 0, fakes);

  const fill = (step: number, from: number, to: number, sizes: number[], base: (c: number) => number) => {
    let i = from;
    for (let c = 0; c < COLUMNS; c++) {
      for (let k = 0; k < sizes[c] && i < to; k++, i++) {
        column[step][i] = c;
        place[step][i] = base(c) + k;
      }
    }
  };
  fill(0, 0, fakes, down, () => 0);
  fill(0, fakes, count, up, () => 0);
  [ranks.withoutDate, ranks.withProfiles].forEach((list, s) => {
    const fakesIn = share(list, per);
    const genuineIn = share(ranks.sizes.map((n, c) => n - list[c]), per);
    fill(s + 1, 0, fakes, fakesIn, () => 0);
    fill(s + 1, fakes, count, genuineIn, (c) => fakesIn[c]);
  });
  return { count, column, place, fake };
};

export type ChartLayout = {
  /** The chart's box (CSS pixels). */
  width: number;
  height: number;
  /** Dots side by side in a column, and the distance between dots. */
  across: number;
  pitch: number;
  /** Step 0's line, from the box's top, and the gap between it and the fakes. */
  line: number;
  gap: number;
  /** How far the tallest day stands above the line. */
  tall: number;
};

const TALLEST = Math.max(...days.genuine);
const DEEPEST = Math.max(...days.fake);

/** The chart's canvas pixels to a CSS pixel. */
export const chartRatio = () => (typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1));
/** How much of its place a dot fills. */
export const DOT = 0.8;
const EDGE = (1 - DOT) / 2;
/** To the nearest whole canvas pixel. */
const snap = (v: number) => Math.round(v * chartRatio()) / chartRatio();

/** Fits the tallest day above the line and the most fakes below it, with
    the dots as large as the box allows. */
export const layOut = (at: { width: number; height: number }, per: number): ChartLayout => {
  const box = { width: at.width, height: Math.round(at.height) };
  const columnWidth = box.width / COLUMNS;
  const gap = snap(Math.max(4, box.height * 0.014));
  let across = 1;
  let pitch = 0;
  for (let n = 1; n <= 8; n++) {
    const rows = Math.ceil(TALLEST / per / n) + Math.ceil(DEEPEST / per / n);
    const fits = Math.min((columnWidth * 0.86) / n, (box.height - gap) / rows);
    if (fits > pitch) {
      pitch = fits;
      across = n;
    }
  }
  // Whole screen pixels between dots, where that costs little size: anything
  // else shows as a ripple across the rows.
  const dpr = chartRatio();
  const whole = Math.floor(pitch * dpr) / dpr;
  if (whole > pitch * 0.9) pitch = whole;
  const deep = Math.ceil(DEEPEST / per / across) * pitch;
  return { ...box, across, pitch, gap, line: snap(box.height - gap - deep), tall: Math.ceil(TALLEST / per / across) * pitch };
};

/** A dot's middle, from the chart box's top left. */
export const dotAt = (l: ChartLayout, step: number, column: number, place: number, fake: boolean) => {
  const side = place % l.across;
  // A column's first dots start on whole screen pixels: between two they'd
  // blur, each column differently.
  const row = Math.floor(place / l.across) + 0.5 - EDGE;
  const x = snap(((column + 0.5) * l.width) / COLUMNS - (l.across / 2) * l.pitch) + (side + 0.5 - EDGE) * l.pitch;
  if (step === 0) return { x, y: fake ? l.line + l.gap + row * l.pitch : l.line - row * l.pitch };
  return { x, y: snap(l.height - 0.5) - row * l.pitch };
};
