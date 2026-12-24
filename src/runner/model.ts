// Runner's model (public/figures/runner.bin), fetched and unpacked once, the
// first time anyone asks, and shared by every Runner on the page. The file is
// gzipped as it stands, since the host sends .bin files as they are; to
// change it, unzip it, edit and zip it again (Node: gzipSync(file, { level: 9 })).

import * as THREE from "three";
import type { Bone, Vec3 } from "./poses";
import type { Loose } from "./weight";

/** Beside the bones his poses name, three that only swing (weight.ts): the
    backpack, and the hood's two strings. Each hangs from his chest. */
const LOOSE: [Loose, Bone, Vec3, Vec3][] = [
  ["pack", "chest", [0, 1.36, -0.15], [0, 1.03, -0.24]],
  ["stringL", "chest", [0.055, 1.37, 0.14], [0.055, 1.19, 0.17]],
  ["stringR", "chest", [-0.055, 1.37, 0.14], [-0.055, 1.19, 0.17]],
];
/** Which of them a point belongs to, and how much; 0 is his chest's own. */
const looseAt = (ink: string, x: number, y: number, z: number): [number, number] => {
  if (ink === "white" && Math.abs(x) < 0.08 && y > 1.15 && y < 1.42 && z > 0.1) return [x > 0 ? 1 : 2, Math.min(1, Math.max(0, (1.385 - y) / 0.07))];
  if ((ink === "pants" && y > 1.0 && z < -0.13) || (ink === "dark" && y > 1.05 && y < 1.2 && z < -0.3) || (ink === "glow" && y < 1.3 && z < -0.28)) return [0, 1];
  return [0, 0];
};

type Head = { bones: [Bone, Bone | null, Vec3, Vec3][]; lo: Vec3; s: number; parts: [string, number, number][] };
export type Model = { bones: [Bone | Loose, Bone | null, Vec3, Vec3][]; parts: { ink: string; shape: THREE.BufferGeometry }[] };

const unpack = (file: ArrayBuffer): Model => {
  const size = new DataView(file).getUint32(0, true);
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)));
  let at = 4 + size;
  const parts = head.parts.map(([ink, points, count]) => {
    const raw = new Uint16Array(file, at, points * 4);
    const place = new Float32Array(points * 3);
    for (let i = 0; i < points; i++) for (let k = 0; k < 3; k++) place[i * 3 + k] = raw[i * 4 + k] * head.s + head.lo[k];
    at += points * 8;
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.BufferAttribute(place, 3));
    shape.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(file, at, points * 4), 4, true));
    // The fourth number of each is how open to the light that point is.
    const normals = new Int8Array(file, at, points * 4);
    shape.setAttribute("shade", new THREE.BufferAttribute(new Uint8Array(points).map((_, i) => normals[i * 4 + 3] * 2), 1, true));
    at += points * 4;
    shape.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(file, at, points * 4), 4));
    at += points * 4;
    shape.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(file, at, points * 4), 4, true));
    at += points * 4;
    const [bones, weights] = [shape.getAttribute("skinIndex"), shape.getAttribute("skinWeight")];
    for (let i = 0; i < points; i++) {
      const [which, much] = looseAt(ink, place[i * 3], place[i * 3 + 1], place[i * 3 + 2]);
      if (!much) continue;
      const chest = head.bones.findIndex(([name]) => name === "chest");
      bones.setXYZW(i, head.bones.length + which, chest, 0, 0);
      weights.setXYZW(i, much, 1 - much, 0, 0);
    }
    shape.setIndex(new THREE.BufferAttribute(new Uint16Array(file, at, count), 1));
    at += Math.ceil((count * 2) / 4) * 4;
    return { ink, shape };
  });
  return { bones: [...head.bones, ...LOOSE], parts };
};

let model: Promise<Model> | null = null;
export const loadModel = () =>
  (model ??= fetch(`${import.meta.env.BASE_URL}figures/runner.bin`)
    .then((answer) => {
      if (!answer.ok) throw new Error(`runner.bin: ${answer.status}`);
      return new Response(answer.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    })
    .then(unpack)
    .catch((e) => {
      model = null; // the next one to ask tries again
      throw e;
    }));
