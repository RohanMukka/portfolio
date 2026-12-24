// Small flames under his feet; t in seconds makes them lick. Firebase.

import * as THREE from "three";
import { spun } from "../shapes";

const COLOURS = ["#ff7a3d", "#ffc24a", "#f26a16", "#ffc24a", "#ff7a3d"];

// A drop, from its round foot to its tip.
const OUTLINE: [number, number][] = [[0, 0], [0.036, 0.012], [0.05, 0.045], [0.042, 0.085], [0.02, 0.135], [0, 0.19]];

export const make = () => {
  const object = new THREE.Group();
  const flames = COLOURS.map((color, i) => {
    const flame = new THREE.Mesh(spun(OUTLINE, 14), new THREE.MeshBasicMaterial({ color }));
    flame.position.set((i - 2) * 0.095, 0, i % 2 ? 0.1 : -0.02);
    object.add(flame);
    return flame;
  });
  const update = (t: number) =>
    flames.forEach((flame, i) => {
      flame.scale.y = 0.85 + 0.45 * Math.sin(t * 19 + i * 2.1);
      flame.rotation.z = 0.2 * Math.sin(t * 13 + i);
    });
  update(0);
  return { object, update };
};
