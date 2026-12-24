import * as THREE from "three";
import { MOST, SPILL_S } from "../moves/credentials";
import { roll } from "./diplomas";

// The pile when he loses it: up, apart and down, turning as they go.
const START = 0.118;
const throws = Array.from({ length: MOST }, (_, i) => {
  const a = i * 2.4;
  return { x: Math.cos(a) * (0.7 + 0.12 * i), y: 1.7 + 0.35 * ((i * 5) % 4), z: 0.25 * Math.sin(a), turn: 5 + 2 * ((i * 3) % 4) };
});

/** t: how many there were, plus the seconds since they went; they're gone
    after SPILL_S. */
export const make = () => {
  const object = new THREE.Group();
  const rolls = throws.map((_, i) => roll(i));
  rolls.forEach((r) => object.add(r));
  return {
    object,
    update: (all: number) => {
      const many = Math.floor(all);
      const t = all - many;
      rolls.forEach((r, i) => {
        r.visible = t > 0 && t < SPILL_S && i < many;
        const w = throws[i];
        r.position.set(w.x * t * 1.6, i * START + w.y * t - 3.4 * t * t, w.z * t);
        r.rotation.set(w.turn * t, w.turn * 0.4 * t, w.turn * 0.7 * t);
        r.scale.setScalar(Math.min(1, (SPILL_S - t) * 5));
      });
    },
  };
};
