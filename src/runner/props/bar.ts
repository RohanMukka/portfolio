import * as THREE from "three";

const WIDE = 1.1;
/** How high the bar is, in the props' units. */
export const HIGH = 0.7;

// MLFlowForge's quality gate as a high jump, seen nearly side on: he runs
// along x, the bar lies across his way. The origin is the ground under it.
/** t: 0 → 1 the stands pop up, 1 → 2 the bar is knocked off and put back. */
export const make = () => {
  const object = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#eceaf4", roughness: 0.4 });
  const stands = new THREE.Group();
  for (const z of [-WIDE / 2, WIDE / 2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, HIGH + 0.12, 10), white);
    post.position.set(0, (HIGH + 0.12) / 2, z);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.12), white);
    foot.position.set(0, 0.015, z);
    stands.add(post, foot);
  }
  const bar = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, WIDE / 7, 10), i % 2 ? white : new THREE.MeshBasicMaterial({ color: "#ff7417" }));
    part.rotation.x = Math.PI / 2;
    part.position.z = (i - 3) * (WIDE / 7);
    bar.add(part);
  }
  object.add(stands, bar);
  return {
    object,
    update: (t: number) => {
      const up = Math.min(1, Math.max(0, t));
      object.scale.set(1, Math.max(0.001, up), 1);
      const k = Math.min(1, Math.max(0, t - 1));
      // Off and spinning to the ground, then back up in the last third.
      const off = k === 0 || k === 1 ? 0 : k < 0.66 ? Math.min(1, k / 0.35) : 1 - (k - 0.66) / 0.34;
      bar.position.set(0.35 * off, HIGH - (HIGH - 0.03) * off * off, 0);
      bar.rotation.set(0, off * 0.5, k < 0.66 ? off * 5 : 0);
    },
  };
};
