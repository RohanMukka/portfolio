// A barbell that bends under its plates. AI infrastructure.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.25, metalness: 0.3 });
  const plate = new THREE.MeshStandardMaterial({ color: "#4a55c8", roughness: 0.5 });
  const small = new THREE.MeshStandardMaterial({ color: "#e0457b", roughness: 0.5 });
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.06, 10), steel);
  bar.rotation.z = Math.PI / 2;
  object.add(bar);
  [-1, 1].forEach((side) =>
    [
      [0.38, 0.17, plate],
      [0.44, 0.17, plate],
      [0.495, 0.11, small],
    ].forEach(([x, r, ink]) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r as number, r as number, 0.042, 28), ink as THREE.Material);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = side * (x as number);
      object.add(disc);
    }),
  );
  return { object };
};
