// The footer's city as real buildings: the letters stand on a wet street with
// blocks and avenues behind them, drawn by the graphics card on a canvas of
// their own under Runner's.
//
// The picture is taken through a window: the letters' fronts are the glass,
// so they are exactly where city.ts puts them, pixel for pixel, wherever the
// eye goes. Moving the eye only moves what's behind and in front of them, and
// a closer look (`view`) is the same crop for this canvas and for Runner's.

import * as THREE from "three";
import { breathe, makeBreaks } from "../../lib/slices";
import type { Theme } from "../../lib/theme";
import { cut, type City } from "./city";

const INK: Record<Theme, Record<string, string>> = {
  dark: { wall: "#0c1440", top: "#2b4fc4", edge: "#7ea2ff", glass: "#3459cf", warm: "#ffae5c", cool: "#a9c8ff", pink: "#ff6f9f", haze: "#251c5e", glow: "#ff7a3d", street: "#070a1f" },
  light: { wall: "#dfe5f6", top: "#ffffff", edge: "#1d3fbf", glass: "#9db2ea", warm: "#e8803a", cool: "#3d63dd", pink: "#d85a86", haze: "#ece6de", glow: "#e39a6a", street: "#dcd9d6" },
};
/** The letters' depth, and how far the eye stands from them, in widths of the city. */
const DEEP = 0.105;
const EYE = 0.72;

const shared = /* glsl */ `
  uniform vec3 uWall, uTop, uEdge, uGlass, uWarm, uCool, uPink, uHaze, uGlow, uStreet;
  uniform float uDay, uTime, uUnit, uFar, uMirror;
  float hash(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
`;

// Everything that stands: `aLetter` is the letter it belongs to, or -1.
const wallVertex = /* glsl */ `
  attribute vec3 aOut;
  attribute vec3 aKind; // letter or -1, its own number, 1 for a letter's front
  uniform float uLift[10];
  uniform float uGlowing[10];
  uniform float uMirror, uTall, uRise;
  uniform vec3 uWave; // where, how long ago, how strong
  varying vec3 vAt;
  varying vec3 vOut;
  varying vec3 vKind;
  varying float vOn;
  varying vec2 vUv;
  void main() {
    vec3 p = position;
    vAt = p;
    vOut = aOut;
    vKind = aKind;
    vUv = uv;
    vOn = 0.0;
    if (aKind.x > -0.5) {
      int i = int(aKind.x + 0.5);
      p.y -= uLift[i];
      vOn = uGlowing[i];
      float far = abs(p.x - uWave.x);
      float t = uWave.y - far / (uTall * 9.0);
      if (t > 0.0) p.y += uTall * 0.17 * uWave.z * exp(-t * 7.0 - far / (uTall * 2.4)) * sin(t * 26.0);
    } else p.y -= (1.0 - uRise) * uTall * 5.0;
    vAt.y = p.y;
    if (uMirror > 0.5) p.y = -p.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const wallFragment = /* glsl */ `
  ${shared}
  uniform sampler2D uShape;
  uniform vec3 uMan; // where Runner is, and how much light he gives
  varying vec3 vAt;
  varying vec3 vOut;
  varying vec3 vKind;
  varying float vOn;
  varying vec2 vUv;
  void main() {
    if (vAt.y < 0.0) discard;
    bool letter = vKind.x > -0.5;
    float alpha = 1.0;
    float rim = 0.0;
    if (vKind.z > 0.5) {
      // How far inside the letter's outline, in pixels.
      float inside = (texture2D(uShape, vUv).r - 0.5) * 48.0;
      float soft = clamp(fwidth(inside), 0.35, 1.5);
      alpha = smoothstep(-soft, soft, inside);
      if (alpha < 0.02) discard;
      rim = 1.0 - smoothstep(uUnit * 0.34, uUnit * 0.34 + soft * 1.6, inside);
    }
    bool side = abs(vOut.x) > abs(vOut.z);
    bool roof = abs(vOut.y) > 0.72;
    vec2 wall = vec2(side ? vAt.z : vAt.x, vAt.y);
    float high = clamp(vAt.y / (uUnit * 62.0), 0.0, 1.0);
    vec3 colour = mix(uWall, uTop, high * high * (letter ? 0.62 : 0.4));
    if (letter && vOut.z > 0.5) colour = mix(colour, uTop, 0.16);
    if (side) colour *= mix(vOut.x > 0.0 ? 0.5 : 0.62, 0.93, uDay);
    if (roof) colour = vOut.y > 0.0 ? mix(uTop, uEdge, 0.35) : uWall * mix(0.5, 0.86, uDay);

    // Windows. Too small to tell apart, they become their average.
    vec2 cell = vec2(1.9, 2.5) * uUnit;
    vec2 at = wall / cell + vec2(vKind.y * 0.37, 0.0);
    vec2 id = floor(at);
    vec2 in01 = fract(at);
    vec2 blur = fwidth(at) + 1e-4;
    vec2 open = smoothstep(vec2(0.21) - blur, vec2(0.21) + blur, in01) * (1.0 - smoothstep(vec2(0.79, 0.72) - blur, vec2(0.79, 0.72) + blur, in01));
    float pane = mix(open.x * open.y, 0.3, smoothstep(0.3, 0.75, max(blur.x, blur.y)));
    if (roof) pane = 0.0;
    float h = hash(id + vKind.y * 17.0 + (side ? 91.0 : 0.0));
    float share = letter ? mix(0.2, side ? 0.42 : 0.86, vOn) : 0.2;
    float blend = smoothstep(0.3, 0.75, max(blur.x, blur.y));
    // A few go on and off.
    float flick = step(0.93, hash(id * 1.7 + 3.0)) * step(0.5, fract(uTime * 0.11 + h * 9.0));
    float on = mix(step(h, share) * (1.0 - flick), share, blend);
    float which = hash(id + 7.7);
    vec3 lamp = which < 0.68 ? uWarm : which < 0.9 ? uCool : uPink;
    lamp = mix(lamp, uWarm, max(vOn * 0.8, blend));
    float bright = (0.6 + 0.4 * hash(id + 1.3)) * (letter ? (side ? 0.62 : 1.0) : 0.7);
    vec3 glass = mix(uGlass * (0.32 + 0.45 * high), uGlass, uDay);
    colour = mix(colour, mix(glass, lamp * mix(1.05, 1.0, uDay), on * bright), pane * mix(0.95, 0.6 + 0.4 * on, uDay));

    // Up from the street, and off Runner's own lamp.
    colour += uGlow * exp(-vAt.y / (uUnit * 7.0)) * mix(0.34, 0.1, uDay);
    float near = length(vec2(vAt.x - uMan.x, vAt.y - uMan.y)) / (uUnit * 30.0) - vAt.z * 0.002;
    if (letter) colour += uWarm * uMan.z * 0.5 * exp(-near * near * 3.0) * mix(1.0, 0.35, uDay);
    colour = mix(colour, uEdge, rim * mix(0.92, 0.85, uDay));

    // The air between.
    float far = clamp(-vAt.z / uFar, 0.0, 1.0);
    float air = 1.0 - exp(-far * (letter ? 1.6 : 2.7));
    colour = mix(colour, mix(uHaze, uGlow, 0.24 * exp(-vAt.y / (uUnit * 26.0))), air);
    if (uMirror > 0.5) {
      float broken = 0.72 + 0.28 * sin(vAt.y * 0.55 / uUnit * 3.0 + sin(vAt.x * 0.06) * 2.0 + uTime * 1.3);
      alpha *= 0.42 * exp(-vAt.y / (uUnit * 17.0)) * broken;
    }
    gl_FragColor = vec4(colour, alpha);
  }
`;

// The street, and the glow behind the city.
const flatVertex = /* glsl */ `
  varying vec3 vAt;
  void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`;
const streetFragment = /* glsl */ `
  ${shared}
  uniform vec2 uSpan;
  varying vec3 vAt;
  void main() {
    float far = clamp(-vAt.z / uFar, 0.0, 1.0);
    vec3 colour = mix(uStreet, mix(uHaze, uGlow, 0.3), 1.0 - exp(-far * 3.0));
    // Zebra stripes along the kerb, in front of the letters.
    float front = smoothstep(0.0, 6.0, vAt.z) * smoothstep(uSpan.y, uSpan.y * 0.2, vAt.z);
    float sides = smoothstep(0.0, uSpan.x * 0.05, vAt.x) * smoothstep(uSpan.x, uSpan.x * 0.95, vAt.x);
    float alpha = vAt.z > 0.0 ? mix(0.78, 0.0, smoothstep(0.0, uSpan.y, vAt.z)) : 0.9;
    float lane = smoothstep(0.8, 0.0, abs(vAt.z - uUnit * 13.0) / uUnit) * step(0.5, fract(vAt.x / (uUnit * 9.0)));
    colour += mix(uCool, uEdge, uDay) * lane * 0.3 * front;
    gl_FragColor = vec4(colour, alpha * mix(sides, 1.0, step(vAt.z, 0.0) * 0.0));
  }
`;
const skyFragment = /* glsl */ `
  ${shared}
  uniform vec4 uSky; // left, right, horizon, how high
  varying vec3 vAt;
  void main() {
    float x = (vAt.x - uSky.x) / (uSky.y - uSky.x);
    float y = max(0.0, (vAt.y - uSky.z) / uSky.w);
    vec3 band = mix(uCool, mix(uPink, uGlow, smoothstep(0.45, 0.8, x)), smoothstep(0.1, 0.55, x));
    float a = exp(-y * 3.4) * mix(0.5, 0.42, uDay) * smoothstep(0.0, 0.16, x) * smoothstep(1.0, 0.84, x);
    gl_FragColor = vec4(mix(uHaze, band, 0.62 * exp(-y * 2.2)), a);
  }
`;

// Traffic: each car a few dots of light in a row.
const carVertex = /* glsl */ `
  attribute vec4 aCar; // lane's x or z, its number, which dot, 0 across or 1 down an avenue
  uniform float uTime, uUnit, uFar, uMirror, uScale;
  uniform vec2 uSpan;
  varying float vLight;
  varying float vWay;
  float hash(float n) { return fract(sin(n * 91.17) * 4375.5); }
  void main() {
    float h = hash(aCar.y);
    float way = h < 0.5 ? -1.0 : 1.0;
    float t = uTime * (0.6 + 0.7 * hash(aCar.y + 3.0));
    vec3 p;
    if (aCar.w < 0.5) {
      float x = fract(h * 7.0 + way * t * 0.055 - way * aCar.z * 0.0019);
      p = vec3(x * uSpan.x, uUnit * 0.8, aCar.x + way * uUnit * 2.6);
      vLight = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.92, x);
    } else {
      float z = fract(h * 7.0 + way * t * 0.05 - way * aCar.z * 0.0022);
      p = vec3(aCar.x + way * uUnit * 1.9, uUnit * 0.8, -z * uFar * 0.75 - uUnit * 4.0);
      vLight = smoothstep(0.0, 0.05, z) * (1.0 - z);
    }
    vWay = way;
    vLight *= 1.0 - aCar.z / 9.0;
    if (uMirror > 0.5) { p.y = -p.y; vLight *= 0.45; }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_PointSize = uScale * uUnit * (aCar.z < 0.5 ? 1.5 : 1.1) / gl_Position.w;
  }
`;
const carFragment = /* glsl */ `
  ${shared}
  varying float vLight;
  varying float vWay;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.08, d) * vLight;
    gl_FragColor = vec4(mix(mix(uCool, vec3(1.0), 0.5 * (1.0 - uDay)), uGlow, step(vWay, 0.0)), a);
  }
`;

/** A letter's outline: how far inside it each point is, on a grid `fine`
    points to the pixel, and a wall round it as short straight pieces. */
const outline = async (letter: string, w: number, h: number, font: string, pause: () => Promise<void>) => {
  const FINE = 1.5;
  const PAD = 6;
  const cols = Math.ceil((w + PAD * 2) * FINE);
  const rows = Math.ceil((h + PAD * 2) * FINE);
  const el = document.createElement("canvas");
  el.width = cols;
  el.height = rows;
  const ctx = el.getContext("2d", { willReadFrequently: true })!;
  ctx.font = font;
  const m = ctx.measureText(letter);
  const mw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const mh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  ctx.setTransform((w * FINE) / mw, 0, 0, (h * FINE) / mh, PAD * FINE, PAD * FINE);
  ctx.fillText(letter, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
  const ink = ctx.getImageData(0, 0, cols, rows).data;
  // Distances to the outline, outside and in (two sweeps each).
  const sweep = (inside: boolean) => {
    const d = new Float32Array(cols * rows);
    for (let i = 0; i < d.length; i++) {
      const a = ink[i * 4 + 3] / 255;
      const mine = inside ? a : 1 - a;
      d[i] = mine >= 1 ? 1e4 : mine <= 0 ? 0 : mine;
    }
    const S = Math.SQRT2;
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1; x++) {
        const i = y * cols + x;
        d[i] = Math.min(d[i], d[i - 1] + 1, d[i - cols] + 1, d[i - cols - 1] + S, d[i - cols + 1] + S);
      }
    for (let y = rows - 2; y > 0; y--)
      for (let x = cols - 2; x > 0; x--) {
        const i = y * cols + x;
        d[i] = Math.min(d[i], d[i + 1] + 1, d[i + cols] + 1, d[i + cols + 1] + S, d[i + cols - 1] + S);
      }
    return d;
  };
  await pause();
  const inner = sweep(true);
  await pause();
  const outer = sweep(false);
  await pause();
  const field = new Uint8Array(cols * rows);
  const deep = (i: number) => (inner[i] > 0 ? Math.min(inner[i], 1e3) - 0.5 : 0.5 - Math.min(outer[i], 1e3)) / FINE;
  for (let i = 0; i < field.length; i++) field[i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + deep(i) / 48)));
  await pause();
  // Marching squares, every few points.
  const STEP = 4;
  const walls: number[][] = [];
  const f = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? -9 : deep(y * cols + x));
  for (let y = 0; y < rows; y += STEP) {
    await pause();
    for (let x = 0; x < cols; x += STEP) {
      const c = [f(x, y), f(x + STEP, y), f(x + STEP, y + STEP), f(x, y + STEP)];
      const corner = [[x, y], [x + STEP, y], [x + STEP, y + STEP], [x, y + STEP]];
      const cuts: { p: number[]; into: boolean }[] = [];
      for (let k = 0; k < 4; k++) {
        const a = c[k];
        const b = c[(k + 1) % 4];
        if (a > 0 === b > 0) continue;
        const t = a / (a - b);
        const [p, q] = [corner[k], corner[(k + 1) % 4]];
        cuts.push({ p: [(p[0] + (q[0] - p[0]) * t) / FINE - PAD, (p[1] + (q[1] - p[1]) * t) / FINE - PAD], into: b > 0 });
      }
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const [a, b] = cuts[k].into ? [cuts[k], cuts[k + 1]] : [cuts[k + 1], cuts[k]];
        walls.push([...a.p, ...b.p]);
      }
    }
  }
  return { field, cols, rows, pad: PAD, walls };
};

const random = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export type View = { x: number; y: number; zoom: number };

/** Built a few milliseconds at a time, while the visitor is still further up:
    the page never stands still for it. `pace`: how many
    milliseconds. `gone`: nobody wants it any more. */
export const makeBuildings = async (city: City, sky: number, under: number, ratio: number, theme: Theme, pace: number, gone: () => boolean) => {
  const pause = makeBreaks(pace);
  const { width, base, towers } = city;
  const small = width < 700;
  const unit = city.height / 125;
  const deep = width * DEEP * (small ? 1.5 : 1);
  const far = width * 1.7;
  const full = sky + city.height + under;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, full, false);
  renderer.autoClear = false;
  // Asking after each program holds the page up.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  await breathe();
  const camera = new THREE.Camera();
  const trash: { dispose: () => void }[] = [renderer];
  const keep = <T extends { dispose: () => void }>(thing: T) => (trash.push(thing), thing);

  const ink = Object.fromEntries(Object.entries(INK[theme]).map(([name, c]) => [`u${name[0].toUpperCase()}${name.slice(1)}`, { value: new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace) }]));
  const uniforms = {
    ...ink,
    uDay: { value: theme === "light" ? 1 : 0 },
    uTime: { value: 0 },
    uUnit: { value: unit },
    uFar: { value: far },
    uMirror: { value: 0 },
    uSpan: { value: new THREE.Vector2(width, under * 2.6) },
    uLift: { value: new Array<number>(10).fill(1e4) },
    uGlowing: { value: new Array<number>(10).fill(0) },
    uTall: { value: unit * 24 },
    uRise: { value: 0 },
    uWave: { value: new THREE.Vector3(0, 9, 1) },
    uMan: { value: new THREE.Vector3() },
    uScale: { value: 1 },
    uSky: { value: new THREE.Vector4() },
  };
  const material = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => keep(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, side: THREE.DoubleSide, ...more }));
  const wallMaterial = material(wallVertex, wallFragment);

  // Corners, gathered and handed over at once.
  const soup = () => ({ at: [] as number[], out: [] as number[], kind: [] as number[], uv: [] as number[] });
  type Soup = ReturnType<typeof soup>;
  const quad = (s: Soup, corners: number[][], out: number[], kind: number[], uvs?: number[][]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      s.at.push(...corners[i]);
      s.out.push(...out);
      s.kind.push(...kind);
      s.uv.push(...(uvs?.[i] ?? [0, 0]));
    }
  };
  const mesh = async (s: Soup, m: THREE.Material) => {
    const g = keep(new THREE.BufferGeometry());
    for (const [name, list, n] of [["position", s.at, 3], ["aOut", s.out, 3], ["aKind", s.kind, 3], ["uv", s.uv, 2]] as const) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      await pause();
    }
    const made = new THREE.Mesh(g, m);
    made.frustumCulled = false;
    return made;
  };

  const standing = new THREE.Scene();
  const next = random(77);

  // The blocks behind, in rows, with avenues where the letters have gaps.
  const blocks = soup();
  const box = (x: number, w: number, h: number, z: number, d: number, n: number) => {
    const [l, r, f, b] = [x, x + w, z, z - d];
    const kind = [-1, n, 0];
    quad(blocks, [[l, 0, f], [r, 0, f], [r, h, f], [l, h, f]], [0, 0, 1], kind);
    if (r < width * 0.55) quad(blocks, [[r, 0, f], [r, 0, b], [r, h, b], [r, h, f]], [1, 0, 0], kind);
    if (l > width * 0.45) quad(blocks, [[l, 0, b], [l, 0, f], [l, h, f], [l, h, b]], [-1, 0, 0], kind);
  };
  const tallest = Math.max(...towers.map((t) => base - t.top));
  const gaps = towers.slice(1).map((t, i) => (t.left + towers[i].right) / 2);
  const avenues = gaps.filter((_, i) => i % 2 === 0 || i === 4);
  const ROWS = small ? 4 : 6;
  for (let row = ROWS - 1; row >= 0; row--) {
    await pause();
    const z = -deep - width * (0.1 + 0.2 * row);
    const spread = 1 - z / (width * EYE);
    for (let x = width * (0.5 - 0.9 * spread); x < width * (0.5 + 0.9 * spread); ) {
      const w = unit * (9 + next() * 15);
      const blocked = avenues.some((a) => x < a + unit * 4.5 && x + w > a - unit * 4.5);
      const h = tallest * (0.3 + next() * 0.62) * (next() < 0.09 ? 1.55 : 1) * (0.92 + row * 0.13);
      if (!blocked) box(x, w, h, z - next() * unit * 9, unit * (10 + next() * 12), Math.floor(next() * 900));
      x += w + unit * (0.8 + next() * 3);
    }
  }
  const back = await mesh(blocks, wallMaterial);
  back.renderOrder = 0;
  standing.add(back);

  // The letters: a front cut by its outline, and the walls round it.
  const sides = soup();
  const kinds = [...city.name].filter((c) => c !== " ");
  for (const [i, t] of towers.entries()) {
    if (gone()) break;
    const w = t.right - t.left;
    const h = base - t.top;
    const { field, cols, rows, pad, walls } = await outline(kinds[i], w, h, cut(kinds[i], small), pause);
    const shape = keep(new THREE.DataTexture(field, cols, rows, THREE.RedFormat));
    shape.minFilter = shape.magFilter = THREE.LinearFilter;
    shape.unpackAlignment = 1;
    shape.needsUpdate = true;
    renderer.initTexture(shape);
    await pause();
    const X = (x: number) => t.left + x;
    const Y = (y: number) => h - y;
    for (const [ax, ay, bx, by] of walls) {
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const out = [-(by - ay) / l, -(bx - ax) / l, 0];
      quad(sides, [[X(ax), Y(ay), 0], [X(bx), Y(by), 0], [X(bx), Y(by), -deep], [X(ax), Y(ay), -deep]], out, [i, i + 1, 0]);
    }
    const front = soup();
    const COLS = 24;
    for (let c = 0; c < COLS; c++) {
      const [a, b] = [c / COLS, (c + 1) / COLS];
      const x = (k: number) => X(-pad + k * (w + pad * 2));
      quad(front, [[x(a), Y(h + pad), 0], [x(b), Y(h + pad), 0], [x(b), Y(-pad), 0], [x(a), Y(-pad), 0]], [0, 0, 1], [i, i + 1, 1], [[a, 1], [b, 1], [b, 0], [a, 0]]);
    }
    const own = keep(wallMaterial.clone());
    own.uniforms = { ...uniforms, uShape: { value: shape } };
    const face = await mesh(front, own);
    face.renderOrder = 2;
    standing.add(face);
  }
  const walls = await mesh(sides, wallMaterial);
  walls.renderOrder = 1;
  standing.add(walls);

  // What lies flat, and what's behind it all.
  const flat = new THREE.Scene();
  const spread = width * 3;
  const horizon = soup();
  const HIGH = tallest * 9;
  quad(horizon, [[-spread, 0, -far * 1.2], [width + spread, 0, -far * 1.2], [width + spread, HIGH, -far * 1.2], [-spread, HIGH, -far * 1.2]], [0, 0, 1], [0, 0, 0]);
  uniforms.uSky.value.set(-width * 0.85, width * 1.85, 0, tallest * 4.6);
  const glow = await mesh(horizon, material(flatVertex, skyFragment, { depthTest: false, depthWrite: false }));
  const ground = soup();
  quad(ground, [[0, 0, under * 2.6], [width, 0, under * 2.6], [width, 0, 0], [0, 0, 0]], [0, 1, 0], [0, 0, 0]);
  quad(ground, [[-spread, 0, 0], [width + spread, 0, 0], [width + spread, 0, -far * 1.2], [-spread, 0, -far * 1.2]], [0, 1, 0], [0, 0, 0]);
  const street = await mesh(ground, material(flatVertex, streetFragment, { depthTest: false, depthWrite: false }));
  street.renderOrder = 1;
  flat.add(glow, street);

  const DOTS = 9;
  const cars: number[] = [];
  const count = small ? 10 : 22;
  for (let n = 0; n < count; n++) for (let k = 0; k < DOTS; k++) cars.push(unit * 13, n + 1, k, 0);
  avenues.forEach((x, a) => {
    for (let n = 0; n < 9; n++) for (let k = 0; k < DOTS; k++) cars.push(x, 100 + a * 20 + n, k, 1);
  });
  const lights = keep(new THREE.BufferGeometry());
  lights.setAttribute("aCar", new THREE.Float32BufferAttribute(cars, 4));
  lights.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((cars.length / 4) * 3), 3));
  const traffic = new THREE.Points(lights, material(carVertex, carFragment, { depthWrite: false, blending: theme === "dark" ? THREE.AdditiveBlending : THREE.NormalBlending }));
  traffic.frustumCulled = false;
  traffic.renderOrder = 3;
  standing.add(traffic);

  const eye = { x: width / 2, y: tallest * 0.34, z: width * EYE };
  const project = (view: View) => {
    // The glass is z = 0; this much of it fills the canvas.
    const left = view.x;
    const top = base - view.y;
    const right = left + width / view.zoom;
    const bottom = top - full / view.zoom;
    const near = 10;
    const k = near / eye.z;
    camera.position.set(eye.x, eye.y, eye.z);
    camera.updateMatrixWorld();
    camera.projectionMatrix.makePerspective((left - eye.x) * k, (right - eye.x) * k, (top - eye.y) * k, (bottom - eye.y) * k, near, far * 3);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    uniforms.uScale.value = ((full * ratio) / 2) * camera.projectionMatrix.elements[5];
  };
  const REST: View = { x: 0, y: -sky, zoom: 1 };

  return {
    canvas: renderer.domElement,
    /** Where the eye is: x from the left, y above the street, z in front. */
    eye,
    rest: { ...eye },
    REST,
    uniforms,
    /** Compiles it all, then draws each thing once where nobody sees it, which
        hands the graphics card its shapes. */
    ready: async () => {
      project(REST);
      await Promise.all([renderer.compileAsync(standing, camera), renderer.compileAsync(flat, camera)]);
      for (const scene of [flat, standing]) {
        const all = [...scene.children];
        all.forEach((o) => (o.visible = false));
        for (const o of all) {
          await breathe();
          if (gone()) return;
          o.visible = true;
          renderer.render(scene, camera);
          o.visible = false;
        }
        all.forEach((o) => (o.visible = true));
      }
      await breathe();
    },
    draw: (view: View = REST) => {
      project(view);
      renderer.clear();
      renderer.render(flat, camera);
      uniforms.uMirror.value = 1;
      renderer.render(standing, camera);
      uniforms.uMirror.value = 0;
      renderer.clearDepth();
      renderer.render(standing, camera);
    },
    dispose: () => {
      trash.forEach((t) => t.dispose());
      renderer.forceContextLoss();
    },
  };
};
export type Buildings = Awaited<ReturnType<typeof makeBuildings>>;
