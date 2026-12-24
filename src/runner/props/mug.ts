// A mug of coffee, steaming. Java.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  const clay = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.4 });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.13, 20), clay);
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.012, 8, 16), clay);
  ear.position.x = 0.075;
  const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.004, 20), new THREE.MeshBasicMaterial({ color: "#4a2413" }));
  coffee.position.y = 0.067;
  const steam = [0, 1, 2].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshBasicMaterial({ color: "#eceaf4", transparent: true })));
  object.add(cup, ear, coffee, ...steam);
  const update = (t: number) =>
    steam.forEach((puff, i) => {
      const s = (t * 0.9 + i / 3) % 1;
      puff.position.set(0.025 * Math.sin(s * 6 + i), 0.09 + s * 0.16, 0);
      puff.material.opacity = 0.7 * (1 - s);
    });
  update(0);
  return { object, update };
};
