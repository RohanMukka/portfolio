// One round party balloon on a string: how Runner gets back up the page.
// Sizes are in Runner's heights; the string's end is at the origin, the hand.

import * as THREE from "three";
import { rod, spun } from "../shapes";

const STRING = 0.3;
const R = 0.23;

export const make = () => {
  const object = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: "#e0457b", roughness: 0.16 });
  const whole = new THREE.Group();
  const outline = Array.from({ length: 25 }, (_, i): [number, number] => {
    const a = (i / 24) * Math.PI;
    // Round at the top, drawn in toward the knot.
    return [Math.sin(a) * R * (1 - 0.16 * (1 - Math.cos(a)) * 0.5), Math.cos(a) * R * (a > Math.PI / 2 ? 1.22 : 1)];
  });
  const ball = new THREE.Mesh(spun(outline, 36), skin);
  ball.position.y = STRING + R * 1.22;
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.05, 12), skin);
  knot.position.y = STRING - 0.01;
  whole.add(ball, knot);
  const string = new THREE.Mesh(rod(new THREE.Vector3(), new THREE.Vector3(0, STRING, 0), 0.005), new THREE.MeshBasicMaterial({ color: "#dfe4ff" }));
  // What's left of it, flying off.
  const bits = Array.from({ length: 9 }, (_, i) => {
    const bit = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 5, 0, 2.4, 0, 1.3), skin);
    bit.userData.way = new THREE.Vector3(Math.cos(i * 2.4), Math.sin(i * 1.7) + 0.2, Math.sin(i * 2.4)).normalize();
    return bit;
  });
  object.add(whole, string, ...bits);
  return {
    object,
    /** 0 whole; above that, burst, to 1 with the bits gone. */
    update: (burst: number) => {
      whole.visible = burst <= 0;
      string.visible = burst < 0.5;
      string.scale.y = 1 - burst;
      bits.forEach((bit, i) => {
        bit.visible = burst > 0 && burst < 1;
        bit.position.copy(bit.userData.way).multiplyScalar(0.16 + burst * 0.75);
        bit.position.y += STRING + R - burst * burst * 0.7;
        bit.rotation.set(i + burst * 8, i * 2 + burst * 6, 0);
        bit.scale.setScalar(1 - burst * 0.7);
      });
    },
  };
};
