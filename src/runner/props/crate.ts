// A shipping container. Docker, and what GitHub pushes.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: "#4a7be0", roughness: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: "#a9ccff", roughness: 0.5 });
  const dent = new THREE.MeshStandardMaterial({ color: "#2f55b0", roughness: 0.6 });
  object.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.32), paint));
  for (let i = 0; i < 8; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.27, 0.35), dent);
    rib.position.x = -0.245 + i * 0.07;
    object.add(rib);
  }
  for (const y of [-0.155, 0.155])
    for (const z of [-0.16, 0.16]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.032, 0.032), edge);
      beam.position.set(0, y, z);
      object.add(beam);
    }
  for (const x of [-0.31, 0.31])
    for (const z of [-0.16, 0.16]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.32, 0.032), edge);
      post.position.set(x, 0, z);
      object.add(post);
    }
  return { object };
};
