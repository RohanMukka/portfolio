import type { Object3D, Vector3 } from "three";
import type { Theme } from "../lib/theme";
import type { NamePoints } from "./name";
import type { LabelSet } from "./store";

// One featured Work project per node in the scene.
export const NODE_COUNT = 7;
// The Credentials crystal's corners.
export const CORNER_COUNT = 12;

// Everything a centrepiece needs to draw a frame; scene.ts eases it all.
export type Frame = {
  /** Seconds since the stage started. */
  time: number;
  /** 0 → 5 through the chapters (see timeline.ts). */
  chapter: number;
  /** Per chapter, 0 → 1 through it. */
  progress: number[];
  /** Pointer in normalised device coordinates; `on` fades out when it
      leaves, `press` rises while the button is held. */
  pointer: { x: number; y: number; on: number; press: number };
  /** How far the visitor has spun the Work network by dragging it (radians). */
  spin: number;
  /** 0 while the intro holds everything folded into its loading line, 1 once open. */
  intro: number;
  /** Hover weight (0 → 1) of each Work node. */
  focus: number[];
  /** Half the visible width and height at z = 0, in world units. */
  halfW: number;
  halfH: number;
  aspect: number;
  /** Narrow layout (below lg, where the page stacks its text full width):
      the shapes centre themselves above the text. */
  mobile: boolean;
  /** Drawing-buffer height in device pixels, and tan(fov / 2): for sizing points. */
  viewH: number;
  tanHalf: number;
  /** Centre and radius (world units, z = 0) of the ring framing Contact's
      heading, and how far it has been turned (radians, clockwise). */
  ring: { x: number; y: number; r: number; turn: number };
  /** How far the camera has dived into a node as its case study opens (0 → 1). */
  dive: number;
  /** Distance from the camera to what it's looking at: the depth-of-field focus. */
  focusDist: number;
  /** How built each layer of the Skills stack is (0 → 1), top to bottom. */
  layers: number[];
  /** Blocks of the page's text on screen (data-stage-safe), in normalised
      device coordinates; the first `safeCount` are live. Points behind them fade. */
  safe: { x0: number; y0: number; x1: number; y1: number }[];
  safeCount: number;
  /** Where the name is pressed down (world units, the hero's own frame): each spot, by how much, and how far points knocked loose have flown (0 → 1). */
  press: { x: number; y: number; by: number; scatter: number }[];
  /** How firmly the last of those spots is held against the pointer's pull (0 → 1). */
  held: number;
  /** The Credentials crystal, rolled (radians, clockwise), pushed down (world units) and flattened (0 → 1). */
  ball: { roll: number; dip: number; squash: number };
  /** 0 at a place, rising to 1 halfway between two: how much the camera is travelling. */
  travel: number;
};

/** How many blocks of text at once the swarm keeps clear of (see Frame.safe). */
export const SAFE_ZONES = 8;

export type Labels = { set: LabelSet; points: Vector3[]; visible: number };

export interface Piece {
  readonly object: Object3D;
  update(frame: Frame): void;
  setTheme(theme: Theme): void;
  /** World positions the page labels (Work's nodes, the crystal's corners) and how visible each set is. */
  labels?(frame: Frame): Labels[];
  /** Work's nodes in the world this frame, for the camera to dive into. */
  nodes?(): Vector3[];
  /** The hero name's points (name.ts), or null to let the stream have them all. */
  setName?(name: NamePoints | null): void;
  /** Compiles what the hero's opening could do without, and brings it in once
      nothing moves: Direct3D holds everything up for half a second the first
      time it draws with a program this size, however little it draws. */
  finish?(compile: (object: Object3D) => Promise<unknown>, still: Promise<void>, draw: (object: Object3D) => void): Promise<void>;
  dispose(): void;
}

// A chapter's value for some per-chapter setting, blended between chapters.
export const perChapter = (values: readonly number[], chapter: number) => {
  const i = Math.min(values.length - 1, Math.floor(chapter));
  const j = Math.min(values.length - 1, i + 1);
  const t = chapter - i;
  return values[i] + (values[j] - values[i]) * t;
};
