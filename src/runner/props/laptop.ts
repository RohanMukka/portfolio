import * as THREE from "three";

const W = 0.42;
const D = 0.29;
const board = (colour: string, glow = "#000000") => new THREE.MeshStandardMaterial({ color: colour, emissive: glow, roughness: 0.5 });

/** t: how far it's open, 0 shut to 1. The keys face up, the hinge is on +z and
    the screen looks back at -z, where he sits. */
export const make = () => {
  const object = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, 0.03, D), board("#d9dcec"));
  const keys = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.006, D * 0.5), board("#2a2e52"));
  keys.position.set(0, 0.017, 0.03);
  const lid = new THREE.Group();
  lid.position.set(0, 0.018, D / 2);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, D, 0.02), board("#d9dcec"));
  back.position.y = D / 2;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, D * 0.84, 0.006), new THREE.MeshBasicMaterial({ color: "#9cc2ff" }));
  screen.position.set(0, D / 2, -0.012);
  const mark = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20), new THREE.MeshBasicMaterial({ color: "#ff7417" }));
  mark.position.set(0, D / 2, 0.012);
  lid.add(back, screen, mark);
  object.add(base, keys, lid);
  return {
    object,
    update: (t: number) => {
      // Shut, the screen lies on the keys; open, it leans back a little.
      lid.rotation.x = -Math.PI / 2 + t * (Math.PI / 2 + 0.32);
    },
  };
};
