// About's small world: a planet with one place for each step of the story,
// for Runner to run round (runner/journey.ts). Turned by `turn` (radians),
// the place at that angle is on top. Everything on it is made here from
// boxes, cylinders and cones, coloured by hand, in two meshes: what takes the
// light, and what gives it.

import * as THREE from "three";
import type { Theme } from "../../lib/theme";

const D = Math.PI / 180;
/** Where along the way each step's place is. */
export const PLACES = [0, 62, 196, 258, 316].map((a) => a * D);
/** The sea between two of them, that he crosses. */
export const SEA = [92 * D, 166 * D];

const C = {
  deep: "#2c4cc9", sea: "#4a74ee", shore: "#f0c890", grass: "#3f9d7c", grass2: "#2f8573", red: "#c96a45", wheat: "#f2b84b", rock: "#8a84b8", snow: "#f4f1ff",
  stone: "#f6dfb8", stone2: "#e3b983", white: "#f6f2ff", brick: "#c4583a", brick2: "#8f3a2c", roof: "#3a4bc8", glass: "#89b4ff", dark: "#23264f", wood: "#8b5a3c", leaf: "#58c08d", leaf2: "#2c9a7a", pink: "#ff7fa6", orange: "#f26a16", blue: "#4a55c8",
};
type Ink = keyof typeof C;

const random = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Lets the page draw between two steps: it's a second's work all told. */
const makePauses = () => {
  let since = performance.now();
  return async (now = false) => {
    if (!now && performance.now() - since < 5) return;
    await new Promise((done) => setTimeout(done));
    since = performance.now();
  };
};

export const makeWorld = async (ratio: number, theme: Theme) => {
  const breathe = makePauses();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  await breathe(true);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const sky = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.position.set(2.6, 4.2, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 1, far: 11 });
  sun.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight();
  rim.position.set(-4, 1.5, -2.5);
  const under = new THREE.DirectionalLight("#8f7bff");
  under.position.set(3, -3.5, 0.5);
  scene.add(sky, sun, rim, under);
  /** Night on the dark page, day on the light one. */
  const setTheme = (name: Theme) => {
    const dark = name === "dark";
    sky.color.set(dark ? "#8fa4ff" : "#ffffff");
    sky.groundColor.set(dark ? "#3a1f6e" : "#c9b8e8");
    sky.intensity = dark ? 1.15 : 2.1;
    sun.color.set(dark ? "#ffd9b0" : "#fff3dd");
    sun.intensity = dark ? 3.1 : 2.9;
    rim.color.set(dark ? "#5c7bff" : "#9db4ff");
    rim.intensity = dark ? 3.4 : 1.2;
    under.intensity = dark ? 0.7 : 0.3;
  };
  setTheme(theme);

  // ---- the ground ----

  const next = random(41);
  const waves = Array.from({ length: 7 }, () => [next() * 6 - 3, next() * 6 - 3, next() * 6 - 3, next() * 6]);
  const noise = (p: THREE.Vector3, f = 1) => waves.reduce((s, [a, b, c, d]) => s + Math.sin((a * p.x + b * p.y + c * p.z) * f + d), 0) / 7;
  const angleOf = (p: THREE.Vector3) => (Math.atan2(p.x, p.y) + Math.PI * 2) % (Math.PI * 2);
  /** How far above the sea (below zero: under it). The way itself is land, but for the crossing. */
  const height = (p: THREE.Vector3) => {
    const a = angleOf(p);
    const off = Math.abs(p.z);
    const sea = THREE.MathUtils.smoothstep(a, SEA[0], SEA[0] + 0.16) * (1 - THREE.MathUtils.smoothstep(a, SEA[1] - 0.16, SEA[1]));
    const way = 1 - THREE.MathUtils.smoothstep(off, 0.26, 0.62);
    return noise(p, 1.25) * 1.3 + 0.08 + way * (0.5 - sea * 1.5);
  };
  // A ball of triangles all about one size: each face of an icosahedron cut up.
  const CUTS = 43;
  const at = new THREE.Float32BufferAttribute(20 * CUTS * CUTS * 9, 3);
  const corners = new THREE.IcosahedronGeometry(1, 0).getAttribute("position");
  for (let face = 0, n = 0; face < 20; face++) {
    await breathe();
    const [A, B, C] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(corners, face * 3 + k));
    const [ab, ac] = [B.sub(A).divideScalar(CUTS), C.sub(A).divideScalar(CUTS)];
    const add = (i: number, j: number) => at.setXYZ(n++, A.x + ab.x * i + ac.x * j, A.y + ab.y * i + ac.y * j, A.z + ab.z * i + ac.z * j);
    for (let j = 0; j < CUTS; j++)
      for (let i = 0; i < CUTS - j; i++) {
        add(i, j), add(i + 1, j), add(i, j + 1);
        if (i < CUTS - j - 1) add(i + 1, j), add(i + 1, j + 1), add(i, j + 1);
      }
  }
  const ground = new THREE.BufferGeometry().setAttribute("position", at);
  const ink = new Float32Array(at.count * 3);
  const p = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const colour = new THREE.Color();
  for (let i = 0; i < at.count; i += 3) {
    if (i % 600 === 0) await breathe();
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      p.fromBufferAttribute(at, i + k).normalize();
      mid.add(p);
      const h = height(p);
      const flat = 1 - THREE.MathUtils.smoothstep(Math.abs(p.z), 0.1, 0.42);
      const hills = Math.max(0, noise(p, 2.3) - 0.1) * 0.16 * (1 - flat);
      const r = h > 0 ? 0.985 + Math.min(0.017, h * 0.14) + hills * Math.min(1, h * 5) : 0.985;
      p.multiplyScalar(r);
      at.setXYZ(i + k, p.x, p.y, p.z);
    }
    mid.normalize();
    const h = height(mid);
    const a = angleOf(mid);
    const west = THREE.MathUtils.smoothstep(a, 2.9, 3.1) * (1 - THREE.MathUtils.smoothstep(a, 4.0, 4.3)) * (1 - THREE.MathUtils.smoothstep(Math.abs(mid.z), 0.4, 0.75));
    const speck = noise(mid, 5);
    if (h < 0) colour.set(C.sea).lerp(new THREE.Color(C.deep), Math.min(1, Math.round(-h * 9) / 4));
    else if (h < 0.05) colour.set(C.shore);
    else colour.set(speck > 0.12 ? C.grass2 : C.grass).lerp(new THREE.Color(speck > 0 ? C.red : "#d98a4e"), west);
    if (h > 0.1 && Math.max(0, noise(mid, 2.3) - 0.1) > 0.3) colour.set(C.rock);
    for (let k = 0; k < 3; k++) colour.toArray(ink, (i + k) * 3);
  }
  ground.setAttribute("color", new THREE.BufferAttribute(ink, 3));
  ground.computeVertexNormals();

  // ---- what stands on it ----

  const solid: number[][] = [[], [], []];
  const light: number[][] = [[], [], []];
  const m = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  const n3 = new THREE.Matrix3();
  /** Adds a shape at (x along the way, y up, z towards us) from a spot on the ground. */
  let base = new THREE.Matrix4();
  const put = (g: THREE.BufferGeometry, c: Ink | string, x = 0, y = 0, z = 0, turn = 0, tilt = 0, glows = false) => {
    m.copy(base).multiply(spin.makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, "YXZ")));
    n3.getNormalMatrix(m);
    const flat = g.index ? g.toNonIndexed() : g;
    flat.computeVertexNormals();
    const [P, N] = [flat.getAttribute("position"), flat.getAttribute("normal")];
    colour.set(C[c as Ink] ?? c);
    const to = glows ? light : solid;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(m);
      to[0].push(p.x, p.y, p.z);
      p.fromBufferAttribute(N, i).applyMatrix3(n3).normalize();
      to[1].push(p.x, p.y, p.z);
      to[2].push(colour.r, colour.g, colour.b);
    }
  };
  /** Everything after this stands here: `a` along the way, `side` towards us (radians), `big` times its size. */
  const stand = (a: number, side: number, turn = 0, big = 1) => {
    base = new THREE.Matrix4().makeRotationZ(-a).multiply(new THREE.Matrix4().makeRotationX(side)).multiply(new THREE.Matrix4().makeTranslation(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeScale(big, big, big));
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  const tube = (r: number, R: number, h: number, n = 10) => new THREE.CylinderGeometry(r, R, h, n).translate(0, h / 2, 0);
  const cone = (r: number, h: number, n = 8) => new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0);
  const ball = (r: number, n = 1) => new THREE.IcosahedronGeometry(r, n);
  const dome = (r: number) => new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const lamp = (w: number, h: number, x: number, y: number, z: number, c = "#ffd08a", turn = 0) => put(new THREE.BoxGeometry(w, h, 0.004), c, x, y, z, turn, 0, true);

  const tree = (a: number, side: number, k = 1) => {
    stand(a, side, next() * 6);
    put(tube(0.008 * k, 0.012 * k, 0.05 * k, 5), "wood");
    put(ball(0.042 * k), next() < 0.5 ? "leaf" : "leaf2", 0, 0.075 * k);
    put(ball(0.03 * k), "leaf", 0.022 * k, 0.1 * k, 0.012 * k);
  };
  const pine = (a: number, side: number, k = 1) => {
    stand(a, side, next() * 6);
    put(tube(0.007, 0.009, 0.03, 5), "wood");
    for (let i = 0; i < 3; i++) put(cone((0.045 - i * 0.011) * k, 0.055 * k, 7), "leaf2", 0, (0.022 + i * 0.03) * k);
  };
  const palm = (a: number, side: number, k = 1) => {
    stand(a, side, next() * 6);
    put(tube(0.007, 0.011, 0.13 * k, 6), "wood", 0, 0, 0, 0, 0.08);
    for (let i = 0; i < 7; i++) put(new THREE.ConeGeometry(0.014, 0.085 * k, 4).translate(0, 0.04 * k, 0), i % 2 ? "leaf" : "leaf2", 0, 0.128 * k, 0.01, (i / 7) * Math.PI * 2, 1.75);
  };

  // The path: flat stones over land, floats over the sea.
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2;
    const wet = a > SEA[0] + 0.06 && a < SEA[1] - 0.06;
    stand(a, 0.012 * Math.sin(i * 2.1), 0.2 * Math.sin(i * 1.7));
    if (wet) {
      if (i % 2) continue;
      put(tube(0.034, 0.04, 0.018, 10), i % 4 ? "white" : "orange", 0, -0.026);
    } else put(box(0.04, 0.007, 0.062 + 0.012 * Math.sin(i * 3)), i % 3 ? "stone" : "stone2", 0, 0.002);
  }

  // Hyderabad: the four towers, palms, small white houses.
  {
    const a = PLACES[0];
    stand(a - 0.36, -0.2, 0.3, 1.45);
    put(box(0.2, 0.02, 0.2), "stone2");
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      put(tube(0.017, 0.021, 0.27, 8), "stone", x * 0.08, 0.02, z * 0.08);
      for (const y of [0.11, 0.19, 0.27]) put(tube(0.026, 0.026, 0.01, 8), "stone2", x * 0.08, y, z * 0.08);
      put(dome(0.021), "stone", x * 0.08, 0.29, z * 0.08);
      put(cone(0.005, 0.03, 5), "orange", x * 0.08, 0.31, z * 0.08);
    }
    // Four walls with an arch in each.
    for (const [x, z, t] of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1]]) {
      for (const s of [-1, 1]) put(box(t ? 0.02 : 0.035, 0.16, t ? 0.035 : 0.02), "stone", x * 0.08 + (t ? 0 : s * 0.05), 0.02, z * 0.08 + (t ? s * 0.05 : 0));
      put(box(t ? 0.022 : 0.14, 0.05, t ? 0.14 : 0.022), "stone2", x * 0.08, 0.14, z * 0.08);
      for (let i = -2; i <= 2; i++) if (!t && z > 0) lamp(0.012, 0.022, i * 0.024, 0.165, z * 0.0925);
    }
    lamp(0.05, 0.1, 0, 0.075, 0.0, "#ff9a4a");
    for (const [da, side, k] of [[-0.62, -0.2, 1.4], [0.16, -0.36, 1.6], [-0.34, 0.24, 1.1], [0.2, 0.33, 0.95], [0.02, 0.42, 0.8]]) palm(a + da, side, k);
    for (const [da, side, h] of [[0.3, -0.2, 0.1], [0.44, -0.24, 0.14], [0.38, -0.42, 0.19], [-0.1, -0.5, 0.12]]) {
      stand(a + da, side, 0.3 * da);
      put(box(0.09, h, 0.08), "white");
      put(box(0.1, 0.012, 0.09), "stone2", 0, h);
      for (const x of [-0.02, 0.02]) lamp(0.016, 0.022, x, h * 0.6, 0.041);
    }
  }
  await breathe();
  // The internship, from home: a house with a light on and a dish on its roof.
  {
    const a = PLACES[1];
    stand(a + 0.34, -0.2, -0.3, 1.7);
    put(box(0.19, 0.11, 0.14), "white");
    const roof = new THREE.CylinderGeometry(0.001, 0.125, 0.09, 4, 1).rotateY(Math.PI / 4).scale(1.12, 1, 0.86).translate(0, 0.045, 0);
    put(roof, "blue", 0, 0.11);
    put(box(0.034, 0.06, 0.008), "orange", -0.055, 0, 0.071);
    lamp(0.07, 0.045, 0.03, 0.062, 0.072, "#9fd0ff");
    put(tube(0.004, 0.004, 0.07, 5), "dark", 0.045, 0.16, 0);
    put(new THREE.SphereGeometry(0.035, 10, 4, 0, Math.PI * 2, 0, 1.1).rotateX(1.1), "white", 0.045, 0.23, -0.012);
    for (const [da, side, k] of [[-0.26, -0.24, 2], [-0.4, -0.3, 1.6], [0.58, -0.16, 1.4], [-0.2, 0.3, 1], [0.06, 0.36, 1.1], [0.2, 0.28, 0.8]]) tree(a + da, side, k);
  }
  await breathe();
  // The crossing: a sail, a whale's tail and gulls.
  {
    stand(118 * D, -0.2, 0.4, 1.6);
    put(new THREE.CylinderGeometry(0.07, 0.035, 0.035, 5).scale(1.4, 1, 0.6), "white", 0, 0.0);
    put(tube(0.004, 0.004, 0.17, 5), "wood", 0, 0.015);
    put(new THREE.ConeGeometry(0.06, 0.14, 3).scale(1, 1, 0.15).translate(0.03, 0.1, 0), "orange");
    stand(140 * D, 0.3, -0.3, 1.5);
    for (const s of [-1, 1]) put(new THREE.ConeGeometry(0.022, 0.08, 5).scale(1, 1, 0.4).rotateZ(-s * 1.05).translate(s * 0.036, 0.055, 0), "blue");
    put(cone(0.024, 0.08, 6), "blue", 0, -0.02);
  }
  await breathe();
  // Oklahoma: wheat, a windmill, a red brick campus.
  {
    const a = PLACES[2];
    for (let i = 0; i < 70; i++) {
      stand(a - 0.38 + next() * 0.32, 0.2 + next() * 0.28, next() * 3);
      put(cone(0.007, 0.05 + next() * 0.03, 4), "wheat");
    }
    stand(a - 0.34, -0.22, 0.5, 1.5);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(tube(0.003, 0.004, 0.2, 4), "white", x * 0.022, 0, z * 0.022);
    for (let i = 0; i < 10; i++) put(new THREE.BoxGeometry(0.016, 0.06, 0.003).translate(0, 0.036, 0).rotateZ((i / 10) * Math.PI * 2), i % 2 ? "white" : "orange", 0, 0.2, 0.03);
    stand(a + 0.36, -0.2, -0.25, 1.35);
    put(box(0.26, 0.11, 0.1), "brick");
    put(box(0.275, 0.012, 0.115), "stone", 0, 0.11);
    put(box(0.07, 0.19, 0.11), "brick2");
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(cone(0.01, 0.05, 4), "stone", x * 0.03, 0.19, z * 0.048);
    lamp(0.022, 0.05, 0, 0.13, 0.057);
    for (const x of [-0.1, -0.065, 0.065, 0.1]) for (const y of [0.035, 0.08]) lamp(0.017, 0.024, x, y, 0.052);
    for (const [da, side, k] of [[0.24, 0.3, 1], [0.1, 0.34, 0.8], [0.26, -0.24, 0.9]]) tree(a + da, side, k);
  }
  await breathe();
  // The job: the university's glass building, a flag, a clock.
  {
    const a = PLACES[3];
    stand(a - 0.36, -0.2, 0.25, 1.25);
    put(box(0.12, 0.3, 0.11), "blue");
    put(box(0.13, 0.014, 0.12), "white", 0, 0.3);
    put(box(0.13, 0.17, 0.1), "roof", 0.115, 0, 0.012);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) if (next() < 0.72) lamp(0.018, 0.02, -0.042 + x * 0.028, 0.035 + y * 0.034, 0.0565, next() < 0.7 ? "#ffd08a" : "#a9ccff");
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (next() < 0.7) lamp(0.017, 0.019, 0.075 + x * 0.027, 0.03 + y * 0.034, 0.064, "#ffd08a");
    put(tube(0.003, 0.004, 0.13, 5), "white", 0, 0.3);
    put(new THREE.BoxGeometry(0.06, 0.036, 0.003), "orange", 0.032, 0.41, 0);
    for (const [da, side, k] of [[0.24, -0.26, 1.8], [0.38, -0.2, 1.4], [-0.16, 0.32, 0.9], [0.1, 0.36, 1.1]]) tree(a + da, side, k);
  }
  await breathe();
  // Research: an observatory with a dish that listens, among pines.
  {
    const a = PLACES[4];
    stand(a - 0.34, -0.2, 0.3, 1.5);
    put(tube(0.09, 0.095, 0.09, 14), "white");
    put(dome(0.092), "blue", 0, 0.09);
    put(box(0.03, 0.09, 0.075), "dark", 0.012, 0.09, 0.03, 0, -0.35);
    put(tube(0.015, 0.018, 0.1, 8), "white", 0.012, 0.13, 0.05, 0, 0.8);
    for (const x of [-0.045, 0, 0.045]) lamp(0.016, 0.026, x, 0.05, 0.093, "#ff9ec0");
    for (const [da, side, k] of [[0.2, -0.24, 1.8], [-0.6, -0.3, 1.9], [-0.14, -0.42, 1.8], [-0.12, 0.32, 1], [0.1, 0.38, 1.2], [0.24, 0.3, 0.9]]) pine(a + da, side, k);
  }
  // Round the back and the front, so no side is bare.
  for (let i = 0; i < 260; i++) {
    const a = next() * Math.PI * 2;
    const side = Math.asin(0.36 + next() * 0.62) * (next() < 0.12 ? -1 : 1);
    p.set(Math.sin(a) * Math.cos(side), Math.cos(a) * Math.cos(side), Math.sin(side));
    if (i % 10 === 0) await breathe();
    if (height(p) < 0.12 || noise(p, 3) < -0.05) continue;
    (noise(p, 1.7) > 0 ? tree : pine)(a, side, 0.7 + next() * 0.7);
  }

  const mesh = (lists: number[][], material: THREE.Material) => {
    const g = new THREE.BufferGeometry();
    ["position", "normal", "color"].forEach((name, i) => g.setAttribute(name, new THREE.Float32BufferAttribute(lists[i], 3)));
    return new THREE.Mesh(g, material);
  };
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, flatShading: true });
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  const planet = new THREE.Group();
  const land = new THREE.Mesh(ground, matte);
  const stuff = mesh(solid, matte);
  land.castShadow = land.receiveShadow = stuff.castShadow = stuff.receiveShadow = true;
  planet.add(land, stuff, mesh(light, lit));

  // Clouds, on their own round.
  solid.forEach((l) => (l.length = 0));
  for (let i = 0; i < 8; i++) {
    base = new THREE.Matrix4().makeRotationZ(-(i / 8) * Math.PI * 2 - next()).multiply(new THREE.Matrix4().makeRotationX(next() < 0.6 ? -0.3 - next() * 0.4 : 0.75 + next() * 0.4)).multiply(new THREE.Matrix4().makeTranslation(0, 1.34 + next() * 0.1, 0));
    for (let k = 0; k < 4; k++) put(ball(0.04 + next() * 0.035), "white", (k - 1.5) * 0.052, next() * 0.02, next() * 0.03);
  }
  const clouds = mesh(solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  clouds.castShadow = true;

  // Leaning towards us, so there's ground to see in front of his feet.
  const TILT = 0.3;
  const leaning = new THREE.Group();
  leaning.rotation.x = TILT;
  leaning.add(planet, clouds);
  scene.add(leaning);

  const camera = new THREE.PerspectiveCamera(22, 1, 1, 30);
  const FAR = 9;
  camera.position.set(0, 0, FAR);

  return {
    canvas: renderer.domElement,
    /** The planet's radius in pixels sets everything else. */
    size: (width: number, height: number, radius: number, x: number, y: number) => {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const perPixel = 1 / radius;
      camera.fov = (2 * Math.atan((height * perPixel) / 2 / FAR)) / D;
      camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
      camera.updateProjectionMatrix();
    },
    /** From the middle of the planet, in its radius: where his feet go. */
    foot: { x: 0, y: -1.02 * Math.cos(TILT) },
    draw: (turn: number, drift = 0) => {
      planet.rotation.z = turn;
      clouds.rotation.z = turn * 0.72 + drift;
      renderer.render(scene, camera);
    },
    theme: setTheme,
    /** Compiles it all, then draws each thing once where nobody sees it. */
    ready: async () => {
      await renderer.compileAsync(scene, camera);
      const all = [...planet.children, clouds];
      all.forEach((o) => (o.visible = false));
      for (const o of all) {
        await breathe(true);
        o.visible = true;
        renderer.render(scene, camera);
        o.visible = false;
      }
      all.forEach((o) => (o.visible = true));
      await breathe(true);
    },
    dispose: () => {
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
export type World = Awaited<ReturnType<typeof makeWorld>>;
