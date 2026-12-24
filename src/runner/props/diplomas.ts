import * as THREE from "three";
import { MOST } from "../moves/credentials";

// The certificates as rolled papers with a ribbon: a pile on his forearms,
// and the same pile in the air.

const THICK = 0.062;
const LONG = 0.62;
const RIBBONS = ["#ff7417", "#e0457b", "#3b6cff", "#8b5cf6", "#ffc24a", "#e0457b"];

const paper = new THREE.MeshStandardMaterial({ color: "#f3ead6", roughness: 0.75 });
const inside = new THREE.MeshStandardMaterial({ color: "#c9b98f", roughness: 0.9 });
export const roll = (i: number) => {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(THICK, THICK, LONG, 18), [paper, inside, inside]);
  tube.rotation.z = Math.PI / 2;
  const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(THICK * 1.07, THICK * 1.07, 0.07, 18), new THREE.MeshStandardMaterial({ color: RIBBONS[i % RIBBONS.length], roughness: 0.5 }));
  ribbon.rotation.z = Math.PI / 2;
  g.add(tube, ribbon);
  return g;
};

/** t: how many are in the pile, up to 6; between whole numbers the next one
    is falling onto it. */
export const make = () => {
  const object = new THREE.Group();
  const rolls = Array.from({ length: MOST }, (_, i) => roll(i));
  rolls.forEach((r) => object.add(r));
  return {
    object,
    update: (t: number) =>
      rolls.forEach((r, i) => {
        const s = Math.min(1, Math.max(0, t - i));
        r.visible = s > 0;
        const up = (1 - s * s) * 1.6;
        const y = i * THICK * 1.9;
        r.position.set(i % 2 ? 0.03 : -0.02, y + up, 0);
        r.rotation.set(up * 2, (i % 3) * 0.12 - 0.12 + up * 1.5, up);
      }),
  };
};
