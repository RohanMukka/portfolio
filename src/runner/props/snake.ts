// A small snake going by on the ring; t in seconds winds it along. Python.

import * as THREE from "three";

const skin = new THREE.MeshStandardMaterial({ color: "#8fd46a", roughness: 0.5 });
const eye = new THREE.MeshBasicMaterial({ color: "#1b1c33" });

export const make = () => {
  const object = new THREE.Group();
  const beads = Array.from({ length: 13 }, (_, i) => {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(i ? 0.045 * (1 - i / 17) : 0.065, 12, 10), skin);
    object.add(bead);
    return bead;
  });
  [-1, 1].forEach((side) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eye);
    e.position.set(-0.03, 0.03, 0.045 * side + 0.02);
    beads[0].add(e);
  });
  const update = (t: number) => beads.forEach((bead, i) => bead.position.set(i * 0.05, 0.035 + (i < 3 ? 0.1 - i * 0.04 : 0) + 0.03 * Math.sin(t * 13 - i * 0.9), 0.05 * Math.sin(t * 13 - i * 0.7)));
  update(0);
  return { object, update };
};
