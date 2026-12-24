import * as THREE from "three";

/** A builder's hat for over the hood. Its middle is the middle of the head. */
export const make = () => {
  const object = new THREE.Group();
  const yellow = new THREE.MeshPhysicalMaterial({ color: "#ffc21a", roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), yellow);
  dome.scale.y = 0.85;
  dome.position.y = 0.1;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.37, 0.025, 32), yellow);
  brim.position.set(0, 0.1, 0.04);
  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 24, Math.PI), yellow);
  ridge.rotation.y = Math.PI / 2;
  ridge.position.y = 0.1;
  object.add(dome, brim, ridge);
  return { object, update: () => {} };
};
