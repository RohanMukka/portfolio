import * as THREE from "three";

const RIBS = 8;
const R = 0.62;
const HIGH = 0.95;

// An umbrella, its handle in the hand and its canopy up along +y.
/** t: 0 shut, 1 open, 2 blown inside out. */
export const make = () => {
  const object = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: "#c9cee6", roughness: 0.4 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, HIGH, 8), dark);
  stick.position.y = HIGH / 2;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.02, 8, 14, Math.PI), dark);
  hook.rotation.z = Math.PI;
  hook.position.set(0.055, 0, 0);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.025, 0.1, 8), dark);
  tip.position.y = HIGH + 0.05;

  // Panels in two blues, flat-shaded so each one reads.
  const ROWS = 4;
  const at: number[] = [];
  const colour: number[] = [];
  const two = [new THREE.Color("#4a7dff"), new THREE.Color("#dfe6ff")];
  for (let i = 0; i < RIBS; i++) for (let r = 0; r < ROWS; r++) for (let k = 0; k < 6; k++) colour.push(...two[i % 2].toArray());
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(RIBS * ROWS * 18), 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  const cloth = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7, flatShading: true }));
  cloth.frustumCulled = false;
  object.add(stick, hook, tip, cloth);

  let last = -1;
  return {
    object,
    update: (t: number) => {
      if (t === last) return;
      last = t;
      const open = Math.min(1, Math.max(0, t));
      const out = Math.min(1, Math.max(0, t - 1));
      const wide = 0.07 + (R - 0.07) * open;
      const fall = 0.62 * (1 - open) + 0.3 * open * (1 - 2 * out);
      const point = (row: number, i: number) => {
        const s = row / ROWS;
        const a = (i / RIBS) * Math.PI * 2;
        return [Math.cos(a) * wide * Math.sin((s * Math.PI) / 2), HIGH - fall * s * s, Math.sin(a) * wide * Math.sin((s * Math.PI) / 2)];
      };
      at.length = 0;
      for (let i = 0; i < RIBS; i++)
        for (let r = 0; r < ROWS; r++) {
          const [a, b, c, d] = [point(r, i), point(r, i + 1), point(r + 1, i), point(r + 1, i + 1)];
          at.push(...a, ...b, ...c, ...b, ...d, ...c);
        }
      (shape.attributes.position.array as Float32Array).set(at);
      shape.attributes.position.needsUpdate = true;
      shape.computeVertexNormals();
    },
  };
};
