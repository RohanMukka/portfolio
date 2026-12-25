// The Skills stack as four floors: interfaces, services, infrastructure and
// models. Every tool the sentence names below the languages has its thing on
// one of them, built here from boxes, cylinders and balls and coloured by
// hand. Runner stands and runs on them (runner/rings.ts).

import * as THREE from "three";
import type { Theme } from "../../lib/theme";
import { breathe, makeBreaks } from "../../lib/slices";
import { FAR, heightOf, RADIUS, TILT, tower as state } from "./place";

const D = Math.PI / 180;
/** A floor's edge, tall enough for its name. */
export const EDGE = 0.27;

const C = {
  floor: "#e6dcf6", inlay: "#cdbfe9", edge: "#23265c", blue: "#4a74ee", sky: "#8fb6ff", ink: "#1f2250", white: "#f6f2ff", stone: "#c4b8e4", orange: "#f26a16", amber: "#f2b84b", brick: "#c4583a", green: "#3fae86", pink: "#ff7fa6", violet: "#8a6cff", screen: "#1c2056",
};
type Ink = keyof typeof C;

/** What stands for each tool, by its name in data/skills.ts. */
type Thing = { tool: string; object: THREE.Object3D; /** Its size when it stands. */ big: number };

export const makeTower = async (ratio: number, theme: Theme) => {
  const pause = makeBreaks();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  await breathe();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const sky = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.position.set(-3.2, 5, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.9, bottom: -3.9, near: 1, far: 18 });
  sun.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight();
  rim.position.set(5, 2, -3);
  scene.add(sky, sun, rim);

  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0, flatShading: true });
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  /** Night on the dark page, day on the light one, as in About's world. */
  const setTheme = (name: Theme) => {
    const dark = name === "dark";
    sky.color.set(dark ? "#b9c2ff" : "#ffffff");
    sky.groundColor.set(dark ? "#5a3a96" : "#c9b8e8");
    sky.intensity = 2;
    sun.color.set(dark ? "#ffd9b0" : "#fff3dd");
    sun.intensity = 2.5;
    rim.color.set(dark ? "#5c7bff" : "#9db4ff");
    rim.intensity = dark ? 2.4 : 1.1;
  };
  setTheme(theme);

  const m = new THREE.Matrix4();
  const n3 = new THREE.Matrix3();
  const p = new THREE.Vector3();
  const colour = new THREE.Color();
  const empty = (): number[][] => [[], [], []];
  let solid = empty();
  let light = empty();
  const put = (g: THREE.BufferGeometry, c: Ink | string, x = 0, y = 0, z = 0, turn = 0, tilt = 0, glows = false) => {
    m.makeRotationFromEuler(new THREE.Euler(tilt, turn, 0, "YXZ")).setPosition(x, y, z);
    n3.getNormalMatrix(m);
    const flat = g.index ? g.toNonIndexed() : g;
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
  const glow = (g: THREE.BufferGeometry, c: Ink | string, x = 0, y = 0, z = 0, turn = 0, tilt = 0) => put(g, c, x, y, z, turn, tilt, true);
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
  const tube = (r: number, R: number, h: number, n = 14) => new THREE.CylinderGeometry(r, R, h, n).translate(0, h / 2, 0);
  const ball = (r: number, n = 2) => new THREE.IcosahedronGeometry(r, n);
  const card = (w: number, h: number) => new THREE.BoxGeometry(w, h, 0.012);
  /** A disc facing us. */
  const disc = (r: number, d = 0.03, n = 24) => new THREE.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2);
  const bar = (a: number[], b: number[], r: number, c: Ink | string, glows = false) => {
    const from = new THREE.Vector3(...a);
    const way = new THREE.Vector3(...b).sub(from);
    const g = new THREE.CylinderGeometry(r, r, way.length(), 6).translate(0, way.length() / 2, 0);
    put(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())), c, a[0], a[1], a[2], 0, 0, glows);
  };
  const mesh = (lists: number[][], material: THREE.Material) => {
    const g = new THREE.BufferGeometry();
    ["position", "normal", "color"].forEach((name, i) => g.setAttribute(name, new THREE.Float32BufferAttribute(lists[i], 3)));
    return new THREE.Mesh(g, material);
  };
  /** What has been put since the last call, as one object. */
  const take = () => {
    const group = new THREE.Group();
    if (solid[0].length) {
      const body = mesh(solid, matte);
      body.castShadow = body.receiveShadow = true;
      group.add(body);
    }
    if (light[0].length) group.add(mesh(light, lit));
    solid = empty();
    light = empty();
    return group;
  };

  const whole = new THREE.Group();
  whole.rotation.x = TILT;
  scene.add(whole);
  const RIMS = ["#ff8a3d", "#6f8dff", "#49d3a4", "#c08bff"];
  const floors = RIMS.map((rimInk) => {
    put(new THREE.CylinderGeometry(RADIUS + 0.1, RADIUS + 0.1, 0.05, 72).translate(0, -0.025, 0), "floor");
    put(new THREE.CylinderGeometry(RADIUS - 0.3, RADIUS - 0.3, 0.012, 64), "inlay", 0, 0.004);
    put(new THREE.CylinderGeometry(RADIUS + 0.07, RADIUS - 0.02, EDGE - 0.05, 72).translate(0, -0.05 - (EDGE - 0.05) / 2, 0), "edge");
    glow(new THREE.CylinderGeometry(RADIUS + 0.004, RADIUS - 0.016, 0.03, 72, 1, true), rimInk, 0, -EDGE + 0.012);
    const floor = take();
    // On the floor below it would only look like a stain.
    floor.children[0].castShadow = false;
    whole.add(floor);
    return floor;
  });

  // ---- what stands on them ----

  const things: Thing[] = [];
  const thing = (tool: string, floor: number, x: number, z: number, turn: number, build: () => void, big = 1) => {
    build();
    const object = take();
    object.position.set(x, 0, z);
    object.rotation.y = turn;
    object.userData.tool = tool;
    floors[floor].add(object);
    things.push({ tool, object, big });
  };

  // Interfaces: a page on a screen, the same page on a phone, and typed
  // blocks, each fitting only its own hole.
  thing("React.js", 0, 0.05, -0.7, -0.06, () => {
    put(box(1.75, 1.02, 0.07), "white", 0, 0.09);
    put(box(0.5, 0.09, 0.3), "stone");
    const at = 0.045;
    glow(card(1.66, 0.82), "screen", 0, 0.55, at);
    put(card(1.66, 0.08), "stone", 0, 1.045, at);
    ["orange", "amber", "green"].forEach((c, i) => glow(disc(0.018, 0.02, 10), c, -0.77 + i * 0.06, 1.045, at + 0.01));
    glow(card(0.6, 0.075), "#fff3dd", -0.45, 0.84, at + 0.012);
    glow(card(0.44, 0.075), "#fff3dd", -0.53, 0.73, at + 0.012);
    glow(card(0.26, 0.075), "#ff8a3d", -0.62, 0.59, at + 0.014);
    glow(card(0.66, 0.36), "blue", 0.42, 0.74, at + 0.012);
    glow(disc(0.09, 0.012), "#ffd08a", 0.58, 0.8, at + 0.02);
    [["violet", -0.55], ["green", 0], ["pink", 0.55]].forEach(([c, x]) => {
      glow(card(0.49, 0.25), "#343a8c", x as number, 0.34, at + 0.012);
      glow(card(0.13, 0.13), c as string, (x as number) - 0.14, 0.35, at + 0.02);
      glow(card(0.19, 0.03), "#c9c3ec", (x as number) + 0.08, 0.39, at + 0.02);
      glow(card(0.13, 0.03), "#8f8ac8", (x as number) + 0.05, 0.32, at + 0.02);
    });
  });
  thing("Next.js", 0, 1.3, -0.05, -0.4, () => {
    put(box(0.36, 0.7, 0.05), "ink");
    glow(card(0.31, 0.62), "screen", 0, 0.35, 0.026);
    glow(card(0.2, 0.04), "#fff3dd", -0.03, 0.58, 0.038);
    glow(card(0.25, 0.15), "blue", 0, 0.45, 0.038);
    glow(card(0.25, 0.08), "violet", 0, 0.31, 0.038);
    glow(card(0.25, 0.08), "green", 0, 0.2, 0.038);
    glow(card(0.12, 0.04), "#ff8a3d", 0, 0.1, 0.038);
  });
  thing("TypeScript", 0, -1.35, -0.25, 0.45, () => {
    put(box(0.36, 0.34, 0.34), "orange");
    put(box(0.25, 0.24, 0.24), "white", 0.02, 0.34, 0, 0.5);
    put(tube(0.1, 0.1, 0.12), "blue", 0.02, 0.58);
  });

  await pause();
  // Services: racks, an engine with six sides, a belt of messages, a store.
  thing("FastAPI", 1, -0.5, -0.85, 0.06, () => {
    const lamps = ["#49d3a4", "#ffd08a", "#6f8dff"];
    [-0.52, 0, 0.52].forEach((x, r) => {
      const h = [0.68, 0.76, 0.68][r];
      put(box(0.48, h, 0.4), r === 1 ? "white" : "stone", x);
      put(box(0.41, h - 0.08, 0.02), "ink", x, 0.04, 0.2);
      for (let y = 0; y < 4; y++) {
        for (let k = 0; k < 3; k++) if ((y * 3 + k + r) % 4) glow(card(0.045, 0.035), lamps[(y + k + r) % 3], x - 0.13 + k * 0.065, 0.13 + y * 0.145, 0.214);
        glow(card(0.11, 0.016), "#8f8ac8", x + 0.12, 0.13 + y * 0.145, 0.214);
      }
    });
  });
  thing("Node.js", 1, 0.72, -0.75, 0.3, () => {
    const hex = (r: number, d: number) => new THREE.CylinderGeometry(r, r, d, 6).rotateX(Math.PI / 2);
    put(box(0.3, 0.06, 0.2), "ink");
    put(hex(0.33, 0.14), "green", 0, 0.38);
    put(hex(0.22, 0.16), "floor", 0, 0.38);
    glow(hex(0.12, 0.18), "#8ff0c8", 0, 0.38);
  });
  thing("SQL", 1, 1.35, -0.2, 0, () => {
    for (let i = 0; i < 3; i++) {
      put(tube(0.27, 0.27, 0.18, 28), i % 2 ? "sky" : "blue", 0, i * 0.22);
      put(tube(0.24, 0.24, 0.04, 24), "ink", 0, i * 0.22 + 0.18);
    }
  });
  thing("Kafka", 1, 0.15, 0.15, 0, () => {
    put(box(2.1, 0.07, 0.3), "ink", -0.1, 0.05);
    for (const x of [-1, 0.8]) put(box(0.08, 0.06, 0.26), "stone", x);
    ["orange", "amber", "pink", "sky", "orange"].forEach((c, i) => {
      put(box(0.19, 0.15, 0.19), c as Ink, -0.92 + i * 0.41, 0.12, 0, 0.15 * Math.sin(i * 5));
      put(box(0.2, 0.02, 0.05), "white", -0.92 + i * 0.41, 0.262, 0, 0.15 * Math.sin(i * 5));
    });
  });

  await pause();
  // Infrastructure: containers, a wheel to steer them, clouds, a fan for
  // Airflow and a branch that merges back.
  thing("Docker", 2, -0.85, -0.7, 0.08, () => {
    const crate = (x: number, y: number, c: Ink) => {
      put(box(0.66, 0.29, 0.32), c, x, y);
      for (let i = 0; i < 8; i++) put(box(0.024, 0.22, 0.34), c, x - 0.27 + i * 0.077, y + 0.035);
      put(box(0.67, 0.028, 0.335), "white", x, y);
      put(box(0.67, 0.028, 0.335), "white", x, y + 0.265);
    };
    crate(-0.34, 0, "orange");
    crate(0.36, 0, "blue");
    crate(0.02, 0.3, "green");
  });
  thing("Kubernetes", 2, 0.28, -0.7, 0.1, () => {
    put(box(0.26, 0.06, 0.2), "ink");
    put(box(0.05, 0.16, 0.06), "ink", 0, 0.05, -0.04);
    const ring = 16;
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2;
      put(new THREE.BoxGeometry(0.105, 0.06, 0.07).rotateZ(a + Math.PI / 2), "blue", Math.cos(a) * 0.235, 0.4 + Math.sin(a) * 0.235);
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.22;
      bar([0, 0.4, 0], [Math.cos(a) * 0.36, 0.4 + Math.sin(a) * 0.36, 0], 0.02, "white");
    }
    put(disc(0.07, 0.1), "orange", 0, 0.4);
  });
  const cloud = (c: Ink, stem: number) => {
    for (const [x, y, r] of [[-0.21, 0, 0.12], [-0.06, 0.07, 0.16], [0.12, 0.04, 0.14], [0.25, -0.01, 0.1]]) put(ball(r), c, x, stem + y);
    for (const x of [-0.13, 0.02, 0.17]) glow(box(0.014, stem - 0.16, 0.014), "sky", x, 0.02);
  };
  thing("AWS", 2, 0.98, -0.62, 0, () => cloud("white", 0.5));
  thing("Google Cloud", 2, 1.42, -0.05, 0, () => cloud("sky", 0.36), 0.85);
  thing("Airflow", 2, -1.42, 0.15, 0.35, () => {
    put(tube(0.02, 0.03, 0.42, 8), "white");
    ["orange", "blue", "green", "pink"].forEach((c, i) => {
      const blade = new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).translate(0.0, 0.1, 0);
      put(blade.rotateZ((i * Math.PI) / 2), c as Ink, 0, 0.44, 0.04);
    });
    put(ball(0.035, 1), "white", 0, 0.44, 0.07);
  });
  thing("GitHub", 2, 0.72, 0.35, -0.2, () => {
    put(box(0.9, 0.05, 0.16), "ink");
    const at = [[-0.35, 0.14], [-0.02, 0.14], [0.35, 0.14], [-0.12, 0.36], [0.14, 0.36]];
    bar([-0.35, 0.14, 0], [0.35, 0.14, 0], 0.018, "white");
    bar([-0.35, 0.14, 0], [-0.12, 0.36, 0], 0.018, "orange");
    bar([-0.12, 0.36, 0], [0.14, 0.36, 0], 0.018, "orange");
    bar([0.14, 0.36, 0], [0.35, 0.14, 0], 0.018, "orange");
    at.forEach(([x, y], i) => put(ball(0.06), i > 2 ? "orange" : "white", x, y));
  });

  await pause();
  // Models: a small network, a tensor, a fitted line, a sentence, a spark
  // and the cards it all runs on.
  thing("PyTorch", 3, -0.62, -0.7, 0.06, () => {
    put(box(1.25, 0.06, 0.34), "ink");
    const cols = [3, 4, 2];
    const at = (c: number, i: number) => [-0.46 + c * 0.46, 0.42 + (i - (cols[c] - 1) / 2) * 0.2, 0.03 * Math.sin(c * 3 + i * 2)];
    cols.forEach((n, c) => {
      for (let i = 0; i < n; i++) {
        const a = at(c, i);
        if (c < 2) for (let j = 0; j < cols[c + 1]; j++) bar(a, at(c + 1, j), (i * 7 + j * 5 + c) % 4 ? 0.007 : 0.013, (i * 7 + j * 5 + c) % 4 ? "#8f8ad8" : "#ffb27a", true);
        const on = (c * 5 + i * 3) % 4 === 0;
        put(ball(0.082, 3), on ? "orange" : c % 2 ? "violet" : "sky", a[0], a[1], a[2], 0, 0, on);
      }
    });
  }, 0.9);
  thing("TensorFlow", 3, 0.42, -0.72, 0.5, () => {
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) {
      const on = (x * 5 + y * 3 + z * 7) % 6 === 0;
      put(new THREE.BoxGeometry(0.15, 0.15, 0.15), on ? "orange" : (x + y + z) % 2 ? "amber" : "brick", -0.18 + x * 0.18, 0.1 + y * 0.18, -0.18 + z * 0.18, 0, 0, on);
    }
  });
  thing("Scikit-learn", 3, 1.15, -0.5, -0.3, () => {
    put(box(0.66, 0.56, 0.05), "white", 0, 0.08);
    put(box(0.4, 0.08, 0.2), "stone");
    for (let i = 0; i < 11; i++) {
      const x = -0.26 + i * 0.052;
      glow(disc(0.022, 0.012, 10), i % 3 ? "blue" : "orange", x, 0.36 + x * 0.6 + 0.07 * Math.sin(i * 4.3), 0.032);
    }
    bar([-0.27, 0.2, 0.036], [0.27, 0.52, 0.036], 0.01, "ink");
  });
  thing("NLP", 3, -1.45, 0.05, 0.45, () => {
    put(box(0.44, 0.28, 0.08), "green", 0, 0.16);
    put(new THREE.ConeGeometry(0.07, 0.14, 4).rotateX(Math.PI), "green", -0.1, 0.1);
    for (const [y, w] of [[0.37, 0.3], [0.3, 0.32], [0.23, 0.2]]) glow(card(w, 0.03), "white", (w - 0.32) / 2, y, 0.045);
  });
  thing("Gen AI", 3, 1.5, 0.3, -0.3, () => {
    put(tube(0.1, 0.13, 0.07), "ink");
    const spark = (r: number, x: number, y: number) => {
      for (const t of [0, Math.PI / 2]) glow(new THREE.OctahedronGeometry(r).scale(0.3, 1, 0.3).rotateZ(t), "#ffd08a", x, y);
    };
    spark(0.19, 0, 0.32);
    spark(0.08, 0.17, 0.47);
  });
  thing("AI Infra", 3, 0.6, 0.3, -0.12, () => {
    put(box(0.78, 0.28, 0.14), "ink");
    put(box(0.82, 0.04, 0.18), "stone", 0, 0.28);
    for (const x of [-0.19, 0.19]) {
      put(disc(0.11, 0.02), "blue", x, 0.15, 0.075);
      for (let k = 0; k < 6; k++) put(new THREE.BoxGeometry(0.03, 0.09, 0.012).translate(0, 0.05, 0).rotateZ((k / 6) * Math.PI * 2), "sky", x, 0.15, 0.09);
      glow(disc(0.025, 0.02, 10), "#ff8a3d", x, 0.15, 0.1);
    }
  });

  const camera = new THREE.PerspectiveCamera(20, 1, 20, 50);
  camera.position.z = FAR;
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  let seen = { width: 1, height: 1 };

  return {
    canvas: renderer.domElement,
    tools: things.map((t) => t.tool),
    /** `unit` pixels to one of the tower's, its middle at x, y. */
    size: (width: number, height: number, unit: number, x: number, y: number) => {
      seen = { width, height };
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = (2 * Math.atan(height / unit / 2 / FAR)) / D;
      camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
      camera.updateProjectionMatrix();
    },
    /** `built`: how far each floor has come in, 0 to 1. `out`: how far each
        thing has popped up, around 1; `hop`: how far it's off its floor. */
    draw: (built: number[], out: number[], hop: number[]) => {
      floors.forEach((floor, i) => {
        const { at, dip, lift } = state.floors[i];
        const u = built[i];
        floor.visible = u > 0.01;
        floor.scale.setScalar(Math.max(0.01, 1 + 1.7 * (u - 1) ** 3 + 0.7 * (u - 1) ** 2));
        floor.position.y = heightOf(i) - dip / 2 + lift - 0.5 * (1 - u);
        const slope = dip / (2 * RADIUS);
        floor.rotation.set(slope * Math.sin(at), -1.1 * (1 - u) ** 2, -slope * Math.cos(at));
      });
      things.forEach(({ object, big }, i) => {
        object.visible = out[i] > 0.01;
        // Squashed as it lands, stretched as it goes.
        const s = Math.max(0.01, out[i]) * big;
        object.scale.set(s, s * (1 + hop[i] * 0.35), s);
        object.position.y = Math.max(0, hop[i]);
      });
      renderer.render(scene, camera);
    },
    /** The tool whose thing is at a point of the canvas. */
    pick: (x: number, y: number): string | null => {
      point.set((x / seen.width) * 2 - 1, 1 - (y / seen.height) * 2);
      ray.setFromCamera(point, camera);
      const hit = ray.intersectObject(whole)[0]?.object.parent;
      return hit?.visible ? (hit.userData.tool ?? null) : null;
    },
    /** The top of a tool's thing, on the canvas. */
    over: (tool: string) => {
      const thing = things.find((t) => t.tool === tool)!;
      const box = new THREE.Box3().setFromObject(thing.object);
      p.set((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2).project(camera);
      return { x: ((p.x + 1) / 2) * seen.width, y: ((1 - p.y) / 2) * seen.height };
    },
    theme: setTheme,
    /** Compiles it all, then draws it once where nobody sees it. */
    ready: async () => {
      await renderer.compileAsync(scene, camera);
      for (const floor of floors) floor.visible = false;
      for (const floor of floors) {
        await breathe();
        floor.visible = true;
        renderer.render(scene, camera);
        floor.visible = false;
      }
      await breathe();
    },
    dispose: () => {
      scene.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      matte.dispose();
      lit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
export type Built = Awaited<ReturnType<typeof makeTower>>;
