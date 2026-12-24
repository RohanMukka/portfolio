import * as THREE from "three";

// An EEG cap: electrodes over the hood, joined by wires. Its lights take the
// colour of the emotion being read.
const COLOURS = ["#cfd8ff", "#ffd23f", "#5aa9ff", "#ff4d4d", "#c98bff"];

/** t: 0 for none, 1 happy, 2 sad, 3 angry, 4 shocked. Centred on the head. */
export const make = () => {
  const object = new THREE.Group();
  const R = 0.262;
  const at = (up: number, round: number) => new THREE.Vector3(Math.cos(up) * Math.sin(round) * R, Math.sin(up) * R * 1.04, Math.cos(up) * Math.cos(round) * R);
  const rows = [
    [0.62, 6],
    [1.12, 4],
  ] as const;
  const light = new THREE.MeshBasicMaterial({ color: COLOURS[0] });
  const wire = new THREE.MeshStandardMaterial({ color: "#1b1c33", roughness: 0.6 });
  const spots = rows.flatMap(([up, n]) => Array.from({ length: n }, (_, i) => at(up, ((i + 0.5) / n) * Math.PI * 2)));
  for (const p of spots) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), light);
    pad.position.copy(p);
    object.add(pad);
  }
  // Three straps over the top, through the electrodes.
  for (let i = 0; i < 3; i++) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(R * 1.02, 0.012, 5, 24, Math.PI), wire);
    strap.rotation.y = (i * Math.PI) / 3;
    object.add(strap);
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), light);
  knob.position.set(0, R * 1.14, -0.04);
  object.add(knob);
  return {
    object,
    update: (t: number) => {
      light.color.set(COLOURS[Math.min(4, Math.max(0, Math.round(t)))]);
    },
  };
};
