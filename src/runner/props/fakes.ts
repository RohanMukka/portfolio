import * as THREE from "three";

// Fake reviews batted away one at a time: each floats in from the box at his
// right, then leaves off the end of the umbrella.
const HITS = [0.62, 1.42, 2.22];
/** t: seconds. The origin is the ground at his feet. */
export const make = () => {
  const object = new THREE.Group();
  const orange = new THREE.MeshBasicMaterial({ color: "#ff8a3c" });
  const cubes = HITS.map(() => {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), orange);
    object.add(cube);
    return cube;
  });
  return {
    object,
    update: (t: number) => {
      cubes.forEach((cube, i) => {
        const s = t - HITS[i];
        cube.visible = s > -0.55 && s < 0.7;
        if (s < 0) cube.position.set(0.62, 1.05 + 0.75 * -s, 0.2);
        else cube.position.set(0.62 - (i - 1) * 0.5 * s, 1.05 + 3.4 * s + (i === 1 ? 0.6 * s : 0), 0.2 + 2 * s);
        cube.rotation.set(t * (s < 0 ? 2 : 14), t * (s < 0 ? 3 : 11), 0);
      });
    },
  };
};
