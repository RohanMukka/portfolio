// One posable Runner on a small transparent canvas of his own: say how he
// holds himself, which way he's turned and how tall he is, and draw. It
// knows nothing of the page (director.ts) or of the footer's city.

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Theme } from "../lib/theme";
import { makeCloth } from "./cloth";
import { makeVisor, type Face } from "./faces";
import { loadModel } from "./model";
import type { Bone, Pose, Vec3 } from "./poses";
import { makeWeight, type Weighing } from "./weight";

export { mix, POSES, swingAt, type Bone, type Pose, type Vec3 } from "./poses";
export type { Face } from "./faces";

/** His height standing, and how far his hips are above his soles, in the model's units. */
export const TALL = 1.95;
/** The line he swings on. */
export const LINE: Record<Theme, string> = { dark: "#9cc2ff", light: "#1d3fbf" };

const TROUSERS = "#4a55c8";
const LAMPS: Record<Theme, { room: number; key: number; cool: number; warm: number }> = {
  dark: { room: 0.23, key: 4.1, cool: 6.5, warm: 3.2 },
  light: { room: 0.27, key: 3.6, cool: 3, warm: 1.6 },
};
/** What the points under him glow with, from the left of the page to its
    right (stage/particles.ts), and how strongly. On paper they only tint him. */
const GLOWS = ["#3b6cff", "#e0457b", "#ff7a3d"].map((c) => new THREE.Color(c));
const GLOW: Record<Theme, number> = { dark: 3.6, light: 0.8 };
const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);
/** The AI's in the footer's race: the same figure, all in blue light. */
const BLUES: Record<string, string> = { cloth: "#3f78ff", clothD: "#2450d6", pants: "#1c3bb0", white: "#cfe0ff", accent: "#7ff0ff", dark: "#0f1c55" };
const inks = (): Record<string, THREE.MeshPhysicalMaterial> => ({
  cloth: phys({ color: "#f26a16", roughness: 0.82, sheen: 1, sheenColor: new THREE.Color("#ffb070") }),
  clothD: phys({ color: "#cf4d0a", roughness: 0.85 }),
  pants: phys({ color: TROUSERS, roughness: 0.78, sheen: 0.8, sheenColor: new THREE.Color("#9aa6ff") }),
  white: phys({ color: "#eceaf4", roughness: 0.36, clearcoat: 0.55 }),
  accent: phys({ color: "#ff7417", roughness: 0.38, clearcoat: 0.6 }),
  dark: phys({ color: "#1b1c33", roughness: 0.55 }),
  gloss: phys({ color: "#07070f", roughness: 0.22, clearcoat: 1 }),
  glow: phys({ color: "#000000", emissive: "#7fb2ff", emissiveIntensity: 3.2 }),
});

const STRAIGHT = new THREE.Quaternion();
/** How deep the creases are in what's cloth. */
const CREASED: Record<string, number> = { cloth: 1, clothD: 0.5, pants: 0.8 };

// Things he can wear, hold or stand on: one file each in props/, found by
// name. They load with the figure, so none of them pops in late.
export type Prop = {
  object: THREE.Object3D;
  /** Called whenever his `t` is new, for anything in it that moves. */
  update?: (t: number) => void;
};
const PROPS = import.meta.glob<{ make: () => Prop }>("./props/*.ts", { eager: true });

/** Where a prop is held. A bone, from its start; a palm; the top of his
    backpack; "world", from his hips, not turning with him. */
export type Mount = Bone | "pack" | "palmL" | "palmR" | "world";
export type PropUse = {
  /** The file's name in props/. */
  id: string;
  /** For two of the same. */
  key?: string;
  at: Mount;
  /** All in his heights (1 is as tall as he stands), y up. */
  offset?: Vec3;
  /** Radians about x, y and z. */
  turn?: Vec3;
  scale?: number;
  /** What the prop moves by; its file says what it means. */
  t?: number;
};

type Point = { x: number; y: number };
export type RunnerFigure = {
  canvas: HTMLCanvasElement;
  /** The canvas's side and his height, in CSS pixels. */
  readonly side: number;
  size: (side: number, height: number) => void;
  /** Moves him to a pose, or a part of the way there (k below 1, once a
      frame); returns how far the furthest bone turned (radians). */
  set: (pose: Pose, k?: number) => number;
  /** Turns all of him about his hips (radians): yaw towards +x, pitch the
      way of a forward flip, roll clockwise in the plane of the screen. */
  turn: (yaw: number, pitch?: number, roll?: number) => void;
  /** How tall he is for a moment: 1 as he is, less squashed, more stretched.
      He stays as much of him. */
  squash: (tall: number) => void;
  /** Lets his weight show, after everything above and once a frame: the
      loose parts of him lag, swing past and settle as he moves. `x` and `y`
      are where his hips are, in his heights, y down. What he holds or stands
      on may have moved a little, so place him again after it. True while
      anything still swings or his face still changes; dt 0 ends it at once. */
  weigh: (dt: number, x: number, y: number, how?: Weighing) => boolean;
  /** Light from what he's standing on: where across the page it is (0 to 1),
      and how much of it reaches him (0 to 1). */
  glow: (across: number, by: number) => void;
  /** What his visor shows. */
  face: (face: Face) => void;
  /** Everything he has with him; what isn't in the list is put away. */
  props: (all: PropUse[]) => void;
  /** Turns his head on his neck (radians): up, and towards his left. The
      light on his visor looks that way too, and ahead of it to where his head
      is going, if that's given. */
  nod: (up: number, side: number, toUp?: number, toSide?: number) => void;
  /** The nod that looks at a point, given from the middle of the canvas. */
  towards: (at: Point) => { up: number; side: number };
  /** From the middle of the canvas (his hips), in CSS pixels, y down: his
      right hand's grip, his lowest sole, and what he sits on. */
  grip: () => Point;
  sole: () => number;
  seat: () => number;
  /** Where a point on him is, from the middle of the canvas. */
  spot: (at: Mount, offset?: Vec3) => Point;
  theme: (theme: Theme) => void;
  draw: () => void;
  dispose: () => void;
};

/** Lets the page draw a frame between two heavy steps. */
const breathe = () => new Promise((done) => setTimeout(done));

/** `kit`: the props he'll need, or all of them. They're made ready with him,
    since the first look at a new material can hold the page up for a moment. */
export const makeRunner = async (ratio: number, theme: Theme, blue = false, kit: string[] | "all" = "all"): Promise<RunnerFigure> => {
  const model = await loadModel();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  // Asking the graphics card about each program holds the page up.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;

  const scene = new THREE.Scene();
  await breathe();
  const make = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  // The room's own programs, in parallel, for the kind of picture it's drawn
  // into below; linked as it's drawn, they stop the page.
  const spare = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(spare);
  const compiled = renderer.compileAsync(room, new THREE.PerspectiveCamera(90, 1, 0.1, 100));
  renderer.setRenderTarget(null);
  await compiled;
  spare.dispose();
  const light = make.fromScene(room, 0.04);
  scene.environment = light.texture;
  await breathe();
  const lamp = (colour: string, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(colour);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  const key = lamp("#fff5ea", 5, 4.6, 2.6);
  const cool = lamp("#7f98ff", -3.5, 2.5, -3);
  const warm = lamp("#ff8a3c", 3.5, 1.5, -3);
  const under = lamp("#ffffff", 0.5, -5, 0.4);
  const cloth = makeCloth();
  // His own shadow falls on him: the head's on his chest, an arm's on his side.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 1, far: 12 });
  key.shadow.radius = 3;
  key.shadow.normalBias = 0.02;
  key.shadow.bias = -0.0012;
  let glows = 0;
  const setTheme = (name: Theme) => {
    cloth.theme(name);
    const power = LAMPS[name];
    scene.environmentIntensity = power.room;
    key.intensity = power.key;
    cool.intensity = power.cool;
    warm.intensity = power.warm;
    glows = GLOW[name];
  };
  setTheme(theme);

  const FAR = 14;
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 40);
  camera.position.set(0, 0.5, FAR);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const rolling = new THREE.Group();
  const facing = new THREE.Group();
  facing.rotation.order = "YXZ";
  rolling.add(facing);
  scene.add(rolling);

  // The skeleton is his own; the shapes are shared (model.ts).
  const body = new THREE.Group();
  facing.add(body);
  const names = model.bones.map(([name]) => name);
  const parents = model.bones.map(([, parent]) => (parent ? names.indexOf(parent) : -1));
  const spans = model.bones.map(([, , a, b]) => new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  const rest = spans.map((s) => s.clone().normalize());
  const bones = model.bones.map(([name, , from], i) => {
    const bone = new THREE.Bone();
    bone.name = name;
    const p = parents[i] >= 0 ? model.bones[parents[i]][2] : [0, 0, 0];
    bone.position.set(from[0] - p[0], from[1] - p[1], from[2] - p[2]);
    return bone;
  });
  bones.forEach((bone, i) => (parents[i] >= 0 ? bones[parents[i]] : body).add(bone));
  body.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const materials = inks();
  if (blue)
    for (const [ink, colour] of Object.entries(BLUES)) {
      materials[ink].color.set(colour);
      materials[ink].sheen = 0;
      materials[ink].emissive.set(colour).multiplyScalar(0.25);
    }
  for (const [ink, material] of Object.entries(materials)) if (ink !== "glow") cloth.dress(material, CREASED[ink] ?? 0);
  const visor = makeVisor(model.parts.find((p) => p.ink === "gloss")!.shape, names.indexOf("head"), materials.gloss);
  for (const { ink, shape } of [...model.parts, { ink: "visor", shape: visor.shape }]) {
    const mesh = new THREE.SkinnedMesh(shape, materials[ink] ?? visor.material);
    mesh.frustumCulled = false;
    mesh.castShadow = ink !== "visor" && ink !== "glow";
    mesh.receiveShadow = mesh.castShadow;
    body.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
  }
  body.position.set(0, -model.bones[0][2][1], 0); // hips at the origin

  const at = (name: string) => names.indexOf(name as (typeof names)[number]);
  const HEAD = at("head");
  const HAND = at("handR");
  const HIPS = at("hips");
  const FEET = [at("footL"), at("footR")];
  // Where things are held.
  const loose = new THREE.Group();
  scene.add(loose);
  const palm = (bone: number) => {
    const at = new THREE.Group();
    at.position.copy(spans[bone]).multiplyScalar(0.8);
    bones[bone].add(at);
    return at;
  };
  const palms = { palmL: palm(at("handL")), palmR: palm(HAND) };
  const mount = (where: Mount): THREE.Object3D => (where === "world" ? loose : where === "palmL" || where === "palmR" ? palms[where] : bones[at(where)]);
  type Held = { prop: Prop; holder: THREE.Group; at?: Mount; t?: number };
  const held = new Map<string, Held>();
  const take = (key: string, id: string): Held | null => {
    const file = PROPS[`./props/${id}.ts`];
    if (!file) {
      if (import.meta.env.DEV) console.warn(`No prop called ${id}`);
      return null;
    }
    const mine: Held = { prop: file.make(), holder: new THREE.Group() };
    mine.holder.add(mine.prop.object);
    mine.prop.object.traverse((o) => {
      if (o instanceof THREE.Mesh && ![o.material].flat().some((m) => m.transparent)) o.castShadow = o.receiveShadow = true;
    });
    held.set(key, mine);
    return mine;
  };

  const world = bones.map(() => new THREE.Quaternion());
  const wanted = bones.map(() => new THREE.Quaternion());
  const now = bones.map(() => new THREE.Quaternion()); // without the nod and his weight
  const weight = makeWeight(names, parents, rest, spans.map((s) => s.length()));
  const hung = bones.map(() => new THREE.Quaternion());
  let weighed = false;
  const joints = cloth.joints.map(at);
  /** How far up from his hips' twist to his shoulders' each of these is. */
  const TWISTS: Record<number, number> = { [at("hips")]: 0, [at("spine")]: 0.5, [at("chest")]: 1 };
  let tall = 1;
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const nodded = new THREE.Quaternion();
  const euler = new THREE.Euler();
  let side = 0;
  let stale = true;

  const settled = () => {
    if (!stale) return;
    stale = false;
    bones.forEach((bone, i) => bone.quaternion.copy((weighed ? hung : now)[i]));
    if (!weighed) bones[HEAD].quaternion.multiply(nodded);
    // A scene's own squash comes first.
    joints.forEach((b, i) => cloth.bend(i, Math.min(1, bones[b].quaternion.angleTo(STRAIGHT) / 1.6)));
    const height = tall + (weighed ? weight.bob * Math.max(0, 1 - Math.abs(tall - 1) * 8) : 0);
    const wide = 1 / Math.sqrt(height);
    rolling.scale.set(wide, height, wide);
    rolling.updateMatrixWorld(true);
    loose.updateMatrixWorld(true);
  };
  /** Where a point in the scene is drawn, from the canvas's middle. */
  const flat = (p: THREE.Vector3): Point => {
    p.project(camera);
    return { x: (p.x * side) / 2, y: (-p.y * side) / 2 };
  };
  const on = (bone: number, x: number, y: number, z: number) => flat(bones[bone].localToWorld(v.set(x, y, z)));

  const figure: RunnerFigure = {
    canvas: renderer.domElement,
    get side() {
      return side;
    },
    size: (next, height) => {
      if (next !== side) renderer.setSize(next, next, false);
      side = next;
      camera.fov = (2 * Math.atan(((side / height) * TALL) / 2 / FAR) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    set: (pose, k = 1) => {
      let moved = 0;
      bones.forEach((_, i) => {
        const d = pose[names[i] as Bone]; // the loose ones follow his chest
        const parent = parents[i] >= 0 ? world[parents[i]] : null;
        if (d) world[i].setFromUnitVectors(rest[i], v.set(...d).normalize());
        else if (parent) world[i].copy(parent);
        else world[i].identity();
        if (d && pose.twist && i in TWISTS) world[i].multiply(q.setFromAxisAngle(rest[i], pose.twist[0] + (pose.twist[1] - pose.twist[0]) * TWISTS[i]));
        wanted[i].copy(world[i]);
        if (parent) wanted[i].premultiply(q.copy(parent).invert());
        moved = Math.max(moved, now[i].angleTo(wanted[i]) * k);
        now[i].slerp(wanted[i], k);
      });
      weighed = false;
      stale = true;
      return moved;
    },
    turn: (yaw, pitch = 0, roll = 0) => {
      facing.rotation.set(pitch, yaw, 0);
      rolling.rotation.z = -roll;
      stale = true;
    },
    squash: (to) => {
      tall = to;
      stale = true;
    },
    weigh: (dt, x, y, how = {}) => {
      bones.forEach((_, i) => {
        world[i].copy(now[i]);
        if (i === HEAD) world[i].multiply(nodded);
        if (parents[i] >= 0) world[i].premultiply(world[parents[i]]);
      });
      q.copy(rolling.quaternion).multiply(facing.quaternion);
      const changing = visor.step(dt);
      const moving = weight.step(dt, x * TALL, -y * TALL, q, world, how) || changing;
      weighed = dt > 0;
      stale = true;
      if (!weighed) return false;
      bones.forEach((_, i) => {
        hung[i].copy(world[i]);
        if (parents[i] >= 0) hung[i].premultiply(q.copy(world[parents[i]]).invert());
      });
      return moving;
    },
    glow: (across, by) => {
      const at = Math.min(1.999, Math.max(0, across * 2));
      under.color.lerpColors(GLOWS[Math.floor(at)], GLOWS[Math.floor(at) + 1], at % 1);
      under.intensity = glows * by;
    },
    face: visor.face,
    props: (all) => {
      for (const { holder } of held.values()) holder.visible = false;
      for (const use of all) {
        const key = use.key ?? use.id;
        const mine = held.get(key) ?? take(key, use.id);
        if (!mine) continue;
        const { prop, holder } = mine;
        if (mine.at !== use.at) mount((mine.at = use.at)).add(holder);
        const [x, y, z] = use.offset ?? [0, 0, 0];
        holder.position.set(x * TALL, y * TALL, z * TALL);
        holder.rotation.set(...(use.turn ?? [0, 0, 0]));
        holder.scale.setScalar(Math.max(1e-4, (use.scale ?? 1) * TALL));
        holder.visible = true;
        if (use.t !== mine.t || !("t" in mine)) prop.update?.((mine.t = use.t) ?? 0);
      }
      stale = true;
    },
    nod: (up, sideways, toUp = up, toSide = sideways) => {
      visor.look(sideways * 0.35 + (toSide - sideways) * 2.2, up * 0.5 + (toUp - up) * 2.2);
      nodded.setFromEuler(euler.set(-up, sideways, 0));
      stale = true;
    },
    towards: (point) => {
      settled();
      const head = on(HEAD, 0, 0.2, 0);
      // As if the point were a little in front of the page.
      const far = side * 0.55;
      v.set(point.x - head.x, head.y - point.y, far).normalize();
      bones[HEAD].getWorldQuaternion(q);
      q.multiply(nodded.clone().invert()).invert();
      v.applyQuaternion(q);
      const clamp = (a: number, most: number) => Math.min(most, Math.max(-most, a));
      return { up: clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), 0.65), side: clamp(Math.atan2(v.x, v.z), 1.1) };
    },
    grip: () => {
      settled();
      const s = spans[HAND];
      return on(HAND, s.x * 0.8, s.y * 0.8, s.z * 0.8);
    },
    sole: () => {
      settled();
      // Heel and toe, down from each ankle.
      return Math.max(...FEET.flatMap((f) => [on(f, 0, -0.12, -0.06).y, on(f, 0.01, -0.12, 0.2).y]));
    },
    seat: () => {
      settled();
      return on(HIPS, 0, -0.13, -0.05).y;
    },
    spot: (where, [x, y, z] = [0, 0, 0]) => {
      settled();
      return flat(mount(where).localToWorld(v.set(x * TALL, y * TALL, z * TALL)));
    },
    theme: setTheme,
    draw: () => {
      if (!weighed) visor.step(0); // nobody's counting time for him: the face as it's asked for
      settled();
      renderer.render(scene, camera);
    },
    dispose: () => {
      skeleton.dispose();
      Object.values(materials).forEach((m) => m.dispose());
      visor.dispose();
      for (const { holder } of held.values())
        holder.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.geometry.dispose();
          for (const m of [o.material].flat()) m.dispose();
        });
      model.parts.forEach(({ shape }) => shape.dispose()); // frees this canvas's copies only; others redo theirs
      light.dispose();
      make.dispose();
      room.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };

  await breathe();
  const ids = kit === "all" ? Object.keys(PROPS).map((path) => path.slice(8, -3)) : kit;
  for (const id of ids) {
    const mine = take(id, id);
    if (!mine) continue;
    mine.holder.visible = false;
    loose.add(mine.holder);
  }
  // Without holding the page up, where the browser can.
  await renderer.compileAsync(scene, camera);
  await breathe();
  // The light on his visor by itself: with his first draw it holds the page up.
  renderer.initTexture(visor.material.emissiveMap!);
  await breathe();
  // Once unseen, so what's left to make ready doesn't hold up his entrance;
  // a piece at a time, since all of him at once stops the page for a moment.
  const pieces = body.children.filter((o) => o instanceof THREE.SkinnedMesh);
  for (const piece of pieces) {
    for (const o of pieces) o.visible = o === piece;
    renderer.render(scene, camera);
    await breathe();
  }
  for (const o of pieces) o.visible = true;
  return figure;
};
