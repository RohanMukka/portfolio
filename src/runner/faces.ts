// What Runner's visor shows. As he was made it has one band of light across
// it ("calm"). For any other face a copy of the visor's front lies just over
// it, with the face drawn on it in light. He's about 25 px across the visor
// on the page, so every face is two or three thick strokes.

import * as THREE from "three";

export type Face = "calm" | "happy" | "sad" | "angry" | "shocked" | "asleep" | "dizzy" | "love" | "wink" | "effort" | "blink" | "cool" | "money";

const BLUE = "#a9ccff";
type Pen = CanvasRenderingContext2D;
const SIDE = 128;
const EYES = [38, 90]; // his right one first, as we see it
const EYE_Y = 52;

const stroke = (c: Pen, ...points: [number, number][]) => {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
};
const arc = (c: Pen, x: number, y: number, r: number, from: number, to: number) => {
  c.beginPath();
  c.arc(x, y, r, from * Math.PI, to * Math.PI);
  c.stroke();
};
const dot = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
};
const heart = (c: Pen, x: number, y: number, r: number) => {
  c.beginPath();
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 2.1, y - r * 0.3, x - r * 0.9, y - r * 1.6, x, y - r * 0.5);
  c.bezierCurveTo(x + r * 0.9, y - r * 1.6, x + r * 2.1, y - r * 0.3, x, y + r);
  c.fill();
};
const both = (draw: (x: number, side: number) => void) => EYES.forEach((x, i) => draw(x, i ? 1 : -1));

const FACES: Record<Exclude<Face, "calm">, (c: Pen) => void> = {
  happy: (c) => {
    both((x) => arc(c, x, EYE_Y + 10, 15, 1.08, 1.92));
    arc(c, 64, 74, 17, 0.12, 0.88);
  },
  sad: (c) => {
    both((x, s) => stroke(c, [x - 13, EYE_Y - 8 - 7 * s], [x + 13, EYE_Y - 8 + 7 * s]));
    both((x) => dot(c, x, EYE_Y + 18, 7));
    arc(c, 64, 106, 15, 1.15, 1.85);
  },
  angry: (c) => {
    c.strokeStyle = c.fillStyle = "#ff8a4a";
    both((x, s) => stroke(c, [x - 15, EYE_Y - 8 + 9 * s], [x + 15, EYE_Y - 8 - 9 * s]));
    both((x) => dot(c, x, EYE_Y + 17, 8));
    stroke(c, [48, 97], [80, 97]);
  },
  shocked: (c) => {
    both((x) => dot(c, x, EYE_Y, 17));
    arc(c, 64, 96, 9, 0, 2);
  },
  asleep: (c) => {
    both((x) => arc(c, x, EYE_Y - 2, 14, 0.1, 0.9));
    dot(c, 64, 92, 7);
  },
  dizzy: (c) => {
    both((x) => (stroke(c, [x - 12, EYE_Y - 12], [x + 12, EYE_Y + 12]), stroke(c, [x + 12, EYE_Y - 12], [x - 12, EYE_Y + 12])));
    stroke(c, [42, 95], [53, 88], [64, 96], [75, 88], [86, 95]);
  },
  love: (c) => {
    c.strokeStyle = c.fillStyle = "#ff6f9c";
    both((x) => heart(c, x, EYE_Y, 16));
    arc(c, 64, 78, 14, 0.12, 0.88);
  },
  wink: (c) => {
    dot(c, EYES[0], EYE_Y, 13);
    arc(c, EYES[1], EYE_Y + 8, 14, 1.08, 1.92);
    arc(c, 66, 76, 16, 0.08, 0.75);
  },
  effort: (c) => {
    both((x, s) => stroke(c, [x + 11 * s, EYE_Y - 12], [x - 11 * s, EYE_Y], [x + 11 * s, EYE_Y + 12]));
    stroke(c, [44, 92], [84, 92]);
  },
  blink: (c) => {
    both((x) => stroke(c, [x - 14, EYE_Y + 4], [x + 14, EYE_Y + 4]));
  },
  cool: (c) => {
    c.fillRect(18, 40, 92, 9);
    both((x) => c.fillRect(x - 18, 40, 36, 24));
    arc(c, 70, 78, 16, 0.1, 0.65);
  },
  money: (c) => {
    c.strokeStyle = c.fillStyle = "#ffd257";
    both((x) => (arc(c, x, EYE_Y - 7, 8, 0.4, 1.9), arc(c, x, EYE_Y + 8, 8, 1.4, 2.9), stroke(c, [x, EYE_Y - 21], [x, EYE_Y + 22])));
    arc(c, 64, 78, 14, 0.12, 0.88);
  },
};

const picture = (face: Exclude<Face, "calm">) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, SIDE, SIDE);
  c.lineWidth = 10;
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = c.fillStyle = BLUE;
  FACES[face](c);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
};

/** The visor's front, lifted a little off it, as wide and high as the picture. */
const front = (from: THREE.BufferGeometry, head: number) => {
  const place = from.getAttribute("position");
  const normal = from.getAttribute("normal");
  const index = from.getIndex()!;
  const bone = from.getAttribute("skinIndex");
  const keep = (i: number) => bone.getX(i) === head && place.getZ(i) > 0 && normal.getZ(i) > 0.12;
  const points: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  const now = new Map<number, number>();
  const LIFT = 0.012;
  let [lowX, highX, lowY, highY] = [9, -9, 9, -9];
  for (let i = 0; i < index.count; i += 3) {
    const three = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!three.every(keep)) continue;
    for (const p of three) {
      if (!now.has(p)) {
        now.set(p, points.length / 3);
        const [x, y, z] = [place.getX(p), place.getY(p), place.getZ(p)];
        const n = [normal.getX(p), normal.getY(p), normal.getZ(p)];
        points.push(x + n[0] * LIFT, y + n[1] * LIFT, z + n[2] * LIFT);
        normals.push(...n);
        [lowX, highX, lowY, highY] = [Math.min(lowX, x), Math.max(highX, x), Math.min(lowY, y), Math.max(highY, y)];
      }
      triangles.push(now.get(p)!);
    }
  }
  const count = points.length / 3;
  for (let i = 0; i < count; i++) uvs.push((points[i * 3] - lowX) / (highX - lowX), (points[i * 3 + 1] - lowY) / (highY - lowY));
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  shape.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(new Uint8Array(count * 4).map((_, i) => (i % 4 ? 0 : head)), 4));
  shape.setAttribute("skinWeight", new THREE.Float32BufferAttribute(new Float32Array(count * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  shape.setIndex(triangles);
  return shape;
};

export const makeVisor = (gloss: THREE.BufferGeometry, head: number, like: THREE.MeshPhysicalMaterial) => {
  const shape = front(gloss, head);
  const material = like.clone();
  const pictures = new Map<Face, THREE.CanvasTexture>();
  const get = (face: Exclude<Face, "calm">) => {
    if (!pictures.has(face)) pictures.set(face, picture(face));
    return pictures.get(face)!;
  };
  material.emissive.set("#ffffff");
  material.emissiveIntensity = 1.6;
  material.emissiveMap = get("happy");
  let mesh: THREE.Mesh | null = null;
  return {
    shape,
    material,
    shows: (it: THREE.Mesh) => {
      mesh = it;
      it.visible = false;
    },
    face: (face: Face) => {
      if (!mesh) return;
      mesh.visible = face !== "calm";
      if (face !== "calm") material.emissiveMap = get(face);
    },
    dispose: () => {
      shape.dispose();
      material.dispose();
      pictures.forEach((map) => map.dispose());
    },
  };
};
