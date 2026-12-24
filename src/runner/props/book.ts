// An open book. scikit-learn.

import * as THREE from "three";

export const make = () => {
  const object = new THREE.Group();
  const cover = new THREE.MeshStandardMaterial({ color: "#e0457b", roughness: 0.6 });
  const paper = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.9 });
  [-1, 1].forEach((side) => {
    const half = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.23, 0.014), cover);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.21, 0.024), paper);
    board.position.x = pages.position.x = side * 0.085;
    pages.position.z = -0.016;
    half.add(board, pages);
    half.rotation.y = side * 0.4;
    object.add(half);
  });
  return { object };
};
