import * as THREE from "three";

// Graduation caps, one per degree, stacked on the hood. Centred on the head.
const TOP = 0.255;
const EACH = 0.115;
const cloth = (colour: string) => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 });

const cap = (colour: string, thread: string) => {
  const g = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.11, 24, 1, true), cloth(colour));
  (skull.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.024, 0.5), cloth(colour));
  // A pale edge, or it's lost against the night behind it.
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.014, 0.53), cloth("#f4efe2"));
  edge.position.y = 0.05;
  edge.rotation.y = Math.PI / 4;
  board.position.y = 0.065;
  board.rotation.y = Math.PI / 4;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), cloth(thread));
  button.position.y = 0.082;
  // The tassel hangs from the button over the corner by his left cheek.
  const tassel = new THREE.Group();
  tassel.position.set(0.3, 0.08, 0.1);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.32, 6), cloth(thread));
  cord.rotation.z = Math.PI / 2;
  cord.position.set(0.15, 0.083, 0.05);
  cord.rotation.y = -0.32;
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), cloth(thread));
  string.position.y = -0.07;
  const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.1, 10), cloth(thread));
  brush.position.y = -0.18;
  tassel.add(string, brush);
  g.add(skull, edge, board, button, cord, tassel);
  return { g, tassel };
};

/** t: how many are on, up to 2. Between whole numbers the next one is still
    falling: 1.4 is one cap on and the second 40% of the way down. */
export const make = () => {
  const object = new THREE.Group();
  const caps = [cap("#3a44b8", "#ffc24a"), cap("#b5306a", "#ffc24a")];
  caps.forEach(({ g }) => object.add(g));
  return {
    object,
    update: (t: number) =>
      caps.forEach(({ g, tassel }, i) => {
        const s = Math.min(1, Math.max(0, t - i));
        g.visible = s > 0;
        const up = 1 - s * s;
        // Tipped back a little, the second one crooked.
        g.position.set(i * 0.035, TOP + i * EACH + up * 1.5, -0.03 - i * 0.02);
        g.rotation.set(-0.1 + up * 0.5, i * 0.5 + up * 4, i ? -0.16 : 0.07);
        tassel.rotation.z = up * 1.2;
      }),
  };
};
