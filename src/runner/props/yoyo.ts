// A yo-yo; t is how much string is out, in heights.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 6), new THREE.MeshBasicMaterial({ color: "#a9ccff" }));
  string.geometry.translate(0, -0.5, 0);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 24), new THREE.MeshStandardMaterial({ color: "#e0457b", roughness: 0.35 }));
  wheel.rotation.x = Math.PI / 2;
  object.add(string, wheel);
  const update = (t: number) => {
    string.scale.y = Math.max(0.01, t);
    wheel.position.y = -t - 0.05;
  };
  update(0);
  return { object, update };
};
