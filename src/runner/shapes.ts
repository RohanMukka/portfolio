// Shapes for the props that three.js has classes for too. Those (Lathe,
// Tube, Shape, Extrude) bring its whole curve code along, 8 KB that every
// visitor would load; these bend a cylinder instead.

import * as THREE from "three";

/** An outline of [distance from the middle, height], spun round the y axis. */
export const spun = (outline: [number, number][], around = 24) => {
  const g = new THREE.CylinderGeometry(1, 1, 1, around, outline.length - 1, true);
  const at = g.getAttribute("position");
  const top = outline[0][1] > outline[outline.length - 1][1] ? outline : [...outline].reverse();
  for (let i = 0; i < at.count; i++) {
    const [r, y] = top[Math.floor(i / (around + 1))];
    at.setXYZ(i, at.getX(i) * r, y, at.getZ(i) * r);
  }
  g.computeVertexNormals();
  return g;
};

/** A thin straight rod from one point to another. */
export const rod = (from: THREE.Vector3, to: THREE.Vector3, r: number, around = 5) => {
  const along = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, along.length(), around, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return g.translate(middle.x, middle.y, middle.z);
};

/** A sausage standing on y: its round, and how long it is between the ends. */
export const sausage = (r: number, long: number, around = 14) =>
  spun(
    Array.from({ length: 12 }, (_, i): [number, number] => {
      const a = ((i < 6 ? i : i - 1) / 10) * Math.PI;
      return [Math.sin(a) * r, Math.cos(a) * r + (i < 6 ? long : -long) / 2];
    }),
    around,
  );
