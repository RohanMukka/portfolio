// A second pair of arms, in his own sleeves, with the usual number of
// fingers for a picture nobody checked. Gen AI.

import * as THREE from "three";
import { sausage } from "../shapes";

export const make = () => {
  const object = new THREE.Group();
  const sleeve = new THREE.MeshStandardMaterial({ color: "#f26a16", roughness: 0.82 });
  const glove = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.4 });
  [-1, 1].forEach((side) => {
    const arm = new THREE.Group();
    const upper = new THREE.Mesh(sausage(0.04, 0.2, 14), sleeve);
    upper.position.set(side * 0.13, 0, 0);
    upper.rotation.z = Math.PI / 2;
    const lower = new THREE.Mesh(sausage(0.037, 0.16, 14), sleeve);
    lower.position.set(side * 0.27, 0.09, 0);
    lower.rotation.z = -side * 0.35;
    arm.add(upper, lower);
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 1.25;
      const finger = new THREE.Mesh(sausage(0.011, 0.055, 8), glove);
      finger.position.set(side * 0.31 + Math.sin(a) * 0.065, 0.235 + Math.cos(a) * 0.065, 0);
      finger.rotation.z = -a;
      arm.add(finger);
    }
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), glove);
    palm.position.set(side * 0.31, 0.225, 0);
    arm.add(palm);
    arm.position.set(side * 0.05, 0.03, 0);
    object.add(arm);
  });
  return { object };
};
