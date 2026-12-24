import * as THREE from "three";

// The one thing that tells the AI's Runner from the visitor's in the
// footer's race. Put it on "head", about 0.23 up.
/** t: how far it's bent back (radians). */
export const make = () => {
  const object = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.13, 8).translate(0, 0.065, 0), new THREE.MeshStandardMaterial({ color: "#dfe8ff", roughness: 0.4 }));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12).translate(0, 0.145, 0), new THREE.MeshBasicMaterial({ color: "#7ff0ff" }));
  object.add(stem, tip);
  return { object, update: (t: number) => void object.rotation.set(-t, 0, 0) };
};
