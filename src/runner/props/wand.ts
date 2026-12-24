import * as THREE from "three";

/** A steward's light stick, along +y from the hand. */
export const make = () => {
  const object = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.16, 12), new THREE.MeshStandardMaterial({ color: "#1b1c33", roughness: 0.5 }));
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.46, 14), new THREE.MeshBasicMaterial({ color: "#ff8a2a" }));
  glow.position.y = 0.3;
  object.add(grip, glow);
  return { object, update: () => {} };
};
