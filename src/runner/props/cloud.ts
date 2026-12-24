// A cloud he can ride. AWS and Google Cloud.

import * as THREE from "three";

const PUFFS = [
  [0, 0, 0, 0.17],
  [-0.2, -0.02, 0.02, 0.13],
  [0.2, -0.02, 0.02, 0.14],
  [-0.35, -0.05, 0, 0.09],
  [0.36, -0.05, 0, 0.09],
  [0.08, -0.03, 0.14, 0.12],
  [-0.1, -0.04, 0.14, 0.11],
];

export const make = () => {
  const object = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 1, emissive: "#a9ccff", emissiveIntensity: 0.18 });
  PUFFS.forEach(([x, y, z, r]) => {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), white);
    puff.position.set(x, y - 0.06, z);
    puff.scale.y = 0.72;
    object.add(puff);
  });
  return { object };
};
