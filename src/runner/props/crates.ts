import * as THREE from "three";

const SIDE = 0.34;
const COUNT = 3;
const FLIGHT = 0.8;

// JobForge's jobs: crates that fly in from the right and stack up. The
// origin is where the lowest one lands.
/** t: crate n (from 0) is in the air from n to n + 0.8, then stacked. Past
    COUNT it's the stack's wobble only. */
export const make = () => {
  const object = new THREE.Group();
  const wood = ["#ff8a3c", "#5b7bff", "#ff8a3c"].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
  const band = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.6 });
  const crates = wood.map((material) => {
    const crate = new THREE.Group();
    crate.add(new THREE.Mesh(new THREE.BoxGeometry(SIDE, SIDE, SIDE), material));
    crate.add(new THREE.Mesh(new THREE.BoxGeometry(SIDE * 1.02, SIDE * 0.16, SIDE * 1.02), band));
    object.add(crate);
    return crate;
  });
  return {
    object,
    update: (t: number) => {
      const wobble = Math.sin(t * 14) * Math.max(0, 1 - Math.abs((t % 1) - 0.9) * 3) * (t < COUNT ? 1 : 0);
      crates.forEach((crate, i) => {
        const s = Math.min(1, Math.max(0, (t - i) / FLIGHT));
        crate.visible = t > i;
        const home = SIDE * (i + 0.5);
        crate.position.set((1 - s) * 2.4 + wobble * 0.05 * i, home + 1.1 * Math.sin(Math.PI * s) * (1 - s * 0.4) + (1 - s) * 0.1, 0);
        crate.rotation.set(0, (1 - s) * 4 + i * 0.25, (1 - s) * 5 + wobble * 0.06 * i);
      });
    },
  };
};
export const LAND = FLIGHT;
