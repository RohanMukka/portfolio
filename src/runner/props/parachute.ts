// A little parachute out of the backpack: striped in the hoodie's orange,
// with strings to the shoulders. Sizes are in Runner's heights.

import * as THREE from "three";
import { rod } from "../shapes";

const WIDE = 0.55; // half its width when open
const TALL = 0.42;
const UP = 1.02; // the rim above the shoulders
const PANELS = 10;

const canopy = () => {
  // One gore at a time, each bulging between its seams.
  const across = PANELS * 6;
  const down = 12;
  const at: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const orange = new THREE.Color("#ff7417");
  const cream = new THREE.Color("#fff1e2");
  for (let p = 0; p < PANELS; p++) {
    const first = at.length / 3;
    const steps = across / PANELS;
    for (let i = 0; i <= steps; i++) {
      const a = ((p + i / steps) / PANELS) * Math.PI * 2;
      const puff = Math.sin((i / steps) * Math.PI);
      for (let j = 0; j <= down; j++) {
        const b = (j / down) * Math.PI * 0.5;
        const r = Math.sin(b) * WIDE * (1 + 0.05 * puff * Math.sin(b));
        at.push(Math.cos(a) * r, UP + Math.cos(b) * TALL - 0.035 * (1 - puff) * Math.sin(b), Math.sin(a) * r);
        const c = p % 2 ? cream : orange;
        colour.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < down; j++) {
        const k = first + i * (down + 1) + j;
        index.push(k, k + 1, k + down + 1, k + 1, k + down + 2, k + down + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

export const make = () => {
  const object = new THREE.Group();
  object.add(new THREE.Mesh(canopy(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })));
  const string = new THREE.MeshBasicMaterial({ color: "#dfe4ff" });
  for (let p = 0; p < PANELS; p++) {
    const a = (p / PANELS) * Math.PI * 2;
    const rim = new THREE.Vector3(Math.cos(a) * WIDE, UP - 0.03, Math.sin(a) * WIDE);
    const shoulder = new THREE.Vector3(Math.cos(a) > 0 ? 0.09 : -0.09, 0, 0);
    object.add(new THREE.Mesh(rod(shoulder, rim, 0.004, 4), string));
  }
  return {
    object,
    /** 0 packed, 1 open. */
    update: (open: number) => {
      const wide = Math.max(0.02, open) * (1 + 0.18 * Math.sin(Math.min(1, open) * Math.PI));
      object.scale.set(wide, Math.max(0.05, 0.35 + 0.65 * open), wide);
    },
  };
};
