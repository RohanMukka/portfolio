import * as THREE from "three";

/** A doorman's bow tie, facing +z. */
export const make = () => {
  const object = new THREE.Group();
  const black = new THREE.MeshPhysicalMaterial({ color: "#0b0b14", roughness: 0.3, clearcoat: 1 });
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.1, 0.17, 4), black);
    wing.rotation.z = (side * Math.PI) / 2;
    wing.scale.z = 0.4;
    wing.position.x = side * 0.09;
    object.add(wing);
  }
  object.add(new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), black));
  return { object, update: () => {} };
};
