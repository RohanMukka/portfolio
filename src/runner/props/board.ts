// The skateboard Runner rides along a hairline: deck, two axles, four
// wheels. Sizes are in his heights; the wheels stand on the origin.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  // Flat, with both ends turned up.
  const pink = new THREE.MeshStandardMaterial({ color: "#e0457b", roughness: 0.5 });
  const plank = (long: number, x: number, y: number, tilt: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(long, 0.018, 0.14), pink);
    m.position.set(x, y, 0);
    m.rotation.z = tilt;
    object.add(m);
  };
  plank(0.41, 0, 0.059, 0);
  plank(0.1, 0.243, 0.075, 0.37);
  plank(0.1, -0.243, 0.075, -0.37);
  const pale = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.4 });
  const wheel = new THREE.CylinderGeometry(0.026, 0.026, 0.03, 16).rotateX(Math.PI / 2);
  const wheels = [-1, 1].flatMap((x) => [-1, 1].map((z) => {
    const w = new THREE.Mesh(wheel, pale);
    w.position.set(x * 0.16, 0.026, z * 0.055);
    return w;
  }));
  object.add(...wheels);
  return { object };
};
