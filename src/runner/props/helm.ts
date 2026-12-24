// A ship's wheel. Kubernetes is Greek for helmsman.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#c98a4b", roughness: 0.6 });
  object.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 10, 36), wood));
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 12), new THREE.MeshStandardMaterial({ color: "#ffc24a", roughness: 0.3 }));
  object.add(hub);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.58, 8), wood);
    spoke.rotation.z = (i * Math.PI) / 4;
    object.add(spoke);
  }
  return { object };
};
