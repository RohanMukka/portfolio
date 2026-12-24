// A torch, its grip in the hand and its flame up along +y; t in seconds makes
// it lick. PyTorch.

import * as THREE from "three";
import { spun } from "../shapes";

const COLOURS = ["#ff7a3d", "#ffc24a", "#f26a16"];

// A drop, from its round foot to its tip.
const OUTLINE: [number, number][] = [[0, 0], [0.036, 0.012], [0.05, 0.045], [0.042, 0.085], [0.02, 0.135], [0, 0.19]];

export const make = () => {
  const object = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#c9cee6", roughness: 0.35 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.016, 0.24, 14).translate(0, 0.06, 0), metal);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.035, 0.06, 18).translate(0, 0.2, 0), metal);
  object.add(grip, bowl);
  const flames = COLOURS.map((color, i) => {
    const flame = new THREE.Mesh(spun(OUTLINE, 14), new THREE.MeshBasicMaterial({ color }));
    flame.position.set((i - 1) * 0.035, 0.22, i % 2 ? 0.035 : 0);
    object.add(flame);
    return flame;
  });
  const update = (t: number) =>
    flames.forEach((flame, i) => {
      flame.scale.set(1, 1 + 0.35 * Math.sin(t * 19 + i * 2.1), 1);
      flame.rotation.z = 0.16 * Math.sin(t * 13 + i);
    });
  update(0);
  return { object, update };
};
