import * as THREE from "three";

/** A magnifying glass, held by its handle, the lens up along +y and facing +z. */
export const make = () => {
  const object = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.3, 12), new THREE.MeshStandardMaterial({ color: "#ff7417", roughness: 0.45 }));
  handle.position.y = 0.06;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 10, 32), new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.3 }));
  rim.position.y = 0.38;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.165, 32), new THREE.MeshBasicMaterial({ color: "#9cc2ff", transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  glass.position.y = 0.38;
  object.add(handle, rim, glass);
  return { object, update: () => {} };
};
