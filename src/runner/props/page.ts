import * as THREE from "three";

/** A sheet of paper, one passage on it lit, facing +z. Its lower edge is in the hand. */
export const make = () => {
  const object = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.012), new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.8 }));
  sheet.position.y = 0.27;
  object.add(sheet);
  const blue = new THREE.MeshBasicMaterial({ color: "#3f63d8" });
  const orange = new THREE.MeshBasicMaterial({ color: "#ff7417" });
  [0.3, 0.34, 0.31, 0.33, 0.3, 0.2].forEach((wide, i) => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.03, 0.006), i === 2 || i === 3 ? orange : blue);
    // Both faces, so it reads from either side.
    line.position.set((wide - 0.34) / 2, 0.46 - i * 0.075, 0.008);
    const back = line.clone();
    back.position.z = -0.008;
    object.add(line, back);
  });
  return { object, update: () => {} };
};
