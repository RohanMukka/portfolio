// Runner's model (public/figures/runner.bin), fetched and unpacked once, the
// first time anyone asks, and shared by every Runner on the page. The file is
// gzipped as it stands, since the host sends .bin files as they are; to
// change it, unzip it, edit and zip it again (Node: gzipSync(file, { level: 9 })).

import * as THREE from "three";
import type { Bone, Vec3 } from "./poses";

type Head = { bones: [Bone, Bone | null, Vec3, Vec3][]; lo: Vec3; s: number; parts: [string, number, number][] };
export type Model = { bones: Head["bones"]; parts: { ink: string; shape: THREE.BufferGeometry }[] };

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
    at += points * 4;
    shape.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(file, at, points * 4), 4));
    at += points * 4;
    shape.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(file, at, points * 4), 4, true));
    at += points * 4;
    shape.setIndex(new THREE.BufferAttribute(new Uint16Array(file, at, count), 1));
    at += Math.ceil((count * 2) / 4) * 4;
    return { ink, shape };
  });
  return { bones: head.bones, parts };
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
