// Works out how closed-in each point of Runner is (under the hood, behind
// the straps, between the pocket and the belly) and writes it into the spare
// fourth number of the point's normal in public/figures/runner.bin, where
// src/runner/model.ts reads it. Running it again gives the same file.
//
//   node scripts/runner/shade.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { gunzipSync, gzipSync } from "node:zlib";

const FILE = "public/figures/runner.bin";
const FAR = 0.26; // nothing further off than this shades a point
const RAYS = 72;
const file = gunzipSync(readFileSync(FILE));
const size = file.readUInt32LE(0);
const head = JSON.parse(file.subarray(4, 4 + size));
const names = head.bones.map(([name]) => name);
// Limbs move, so what they'd shade while standing isn't counted.
const limb = (name) => (/^(uarm|farm|hand)/.test(name) ? "arm" : /^(thigh|shin|foot)/.test(name) ? "leg" : "") + (/^(uarm|farm|hand|thigh|shin|foot)/.test(name) ? name.at(-1) : "");

const points = []; // [x, y, z, nx, ny, nz, limb, where its shade goes]
const triangles = [];
let at = 4 + size;
for (const [, count, corners] of head.parts) {
  const first = points.length;
  const normals = at + count * 8;
  const bones = normals + count * 4;
  const weights = bones + count * 4;
  const index = weights + count * 4;
  for (let i = 0; i < count; i++) {
    const p = [0, 1, 2].map((k) => file.readUInt16LE(at + i * 8 + k * 2) * head.s + head.lo[k]);
    const n = [0, 1, 2].map((k) => file.readInt8(normals + i * 4 + k) / 127);
    let most = 0;
    for (let k = 1; k < 4; k++) if (file[weights + i * 4 + k] > file[weights + i * 4 + most]) most = k;
    points.push([...p, ...n, limb(names[file[bones + i * 4 + most]]), normals + i * 4 + 3]);
  }
  for (let i = 0; i < corners; i += 3) triangles.push([0, 1, 2].map((k) => first + file.readUInt16LE(index + (i + k) * 2)));
  at = index + Math.ceil((corners * 2) / 4) * 4;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const faces = triangles.map(([a, b, c]) => {
  const [A, B, C] = [points[a], points[b], points[c]];
  return { A, e: sub(B, A), f: sub(C, A), mid: [0, 1, 2].map((k) => (A[k] + B[k] + C[k]) / 3), limb: A[6] };
});
// Even directions over a ball; each point uses the half its normal faces.
const ways = Array.from({ length: RAYS * 2 }, (_, i) => {
  const y = 1 - (2 * i + 1) / (RAYS * 2);
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
});
const hit = (from, way, { A, e, f }) => {
  const p = cross(way, f);
  const d = dot(e, p);
  if (Math.abs(d) < 1e-12) return Infinity;
  const s = sub(from, A);
  const u = dot(s, p) / d;
  if (u < 0 || u > 1) return Infinity;
  const q = cross(s, e);
  const v = dot(way, q) / d;
  if (v < 0 || u + v > 1) return Infinity;
  const t = dot(f, q) / d;
  return t > 0.004 ? t : Infinity;
};
const shadeOf = (p) => {
  const n = [p[3], p[4], p[5]];
  const from = [0, 1, 2].map((k) => p[k] + n[k] * 0.006);
  // Only what's close, in front of the point, and on a part that stays put beside it.
  const close = faces.filter((t) => {
    const d = sub(t.mid, from);
    return Math.hypot(...d) < FAR + 0.04 && dot(d, n) > -0.05 && (t.limb === p[6] || !t.limb || !p[6]) && t.limb.startsWith("arm") === p[6].startsWith("arm");
  });
  let open = 0;
  let all = 0;
  for (const way of ways) {
    const facing = dot(way, n);
    if (facing <= 0.02) continue;
    all += facing;
    let near = FAR;
    for (const t of close) near = Math.min(near, hit(from, way, t));
    open += facing * Math.sqrt(near / FAR);
  }
  return Math.round((open / all) * 127);
};

if (!isMainThread) {
  const [first, every] = workerData;
  parentPort.postMessage(points.filter((_, i) => i % every === first).map(shadeOf));
} else {
  const hands = Math.max(1, Math.min(6, availableParallelism() - 2));
  const done = await Promise.all(
    Array.from({ length: hands }, (_, i) => new Promise((good, bad) => new Worker(new URL(import.meta.url), { workerData: [i, hands] }).on("message", good).on("error", bad))),
  );
  let sum = 0;
  points.forEach((p, i) => {
    const shade = done[i % hands][Math.floor(i / hands)];
    sum += shade;
    file.writeInt8(shade, p[7]);
  });
  writeFileSync(FILE, gzipSync(file, { level: 9 }));
  console.log(`${points.length} points, ${((sum / points.length / 127) * 100).toFixed(0)}% open on average`);
}
