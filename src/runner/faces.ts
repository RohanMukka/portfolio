// What Runner's visor shows: one band of light across it ("calm"), or a face
// drawn in light, on a copy of the visor's front that lies just over it. He's
// about 25 px across the visor on the page, so every face is two or three
// thick strokes. The light squeezes to a line and opens as the next face,
// blinks while he's busy, and slides to where he looks before his head turns.

import * as THREE from "three";

export type Face = "calm" | "happy" | "sad" | "angry" | "shocked" | "asleep" | "dizzy" | "love" | "wink" | "effort" | "blink" | "cool" | "money";

const BLUE = "#a9ccff";
type Pen = CanvasRenderingContext2D;
const SIDE = 128;
const EYES = [38, 90]; // his right one first, as we see it
const EYE_Y = 52;
const CALM_Y = 60;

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

const FACES: Record<Face, (c: Pen) => void> = {
  calm: (c) => stroke(c, [31, CALM_Y], [97, CALM_Y]),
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

const picture = (face: Face) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#000";
  c.fillRect(0, 0, SIDE, SIDE);
  c.lineWidth = 10;
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = c.fillStyle = BLUE;
  // First a haze round the strokes, as a screen in the dark has.
  c.filter = "blur(7px)";
  c.globalAlpha = 0.55;
  FACES[face](c);
  c.filter = "none";
  c.globalAlpha = 1;
  if (face === "calm") c.lineWidth = 15;
  FACES[face](c);
  return canvas;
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

/** To a line, and open again, in seconds. */
const SHUT_S = 0.07;
const OPEN_S = 0.17;
/** How far the light can slide, as a part of the visor. */
const SLIDE = 0.1;
/** With these he blinks. */
const AWAKE: Face[] = ["calm", "happy", "sad", "shocked", "love"];
const smooth = (t: number) => t * t * (3 - 2 * t);

export const makeVisor = (gloss: THREE.BufferGeometry, head: number, like: THREE.MeshPhysicalMaterial) => {
  const shape = front(gloss, head);
  const material = like.clone();
  const pictures = new Map(Object.keys(FACES).map((face) => [face as Face, picture(face as Face)]));
  material.emissive.set("#ffffff");
  const map = new THREE.CanvasTexture(pictures.get("calm")!);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  material.emissiveMap = map;
  let shown: Face = "calm";
  let wanted: Face = "calm";
  let time = 9; // since it began to shut
  let blinkIn = 1.4;
  let blinks = 0;
  const at = { x: 0, y: 0 };
  const to = { x: 0, y: 0 };
  const show = (face: Face) => {
    if (shown === face) return;
    shown = face;
    map.image = pictures.get(face)!;
    map.needsUpdate = true;
  };
  const place = () => {
    const open = time < SHUT_S ? 1 - smooth(time / SHUT_S) : time < SHUT_S + OPEN_S ? Math.sin(((time - SHUT_S) / OPEN_S) * 1.9) / Math.sin(1.9) : 1;
    const tall = 1 / Math.max(0.09, open);
    // Squeezed towards the height of his eyes.
    const middle = 1 - (shown === "calm" ? CALM_Y : EYE_Y + 6) / SIDE;
    map.repeat.set(1 - 0.12 * (1 - Math.min(1, open)), tall);
    map.offset.set(0.5 - map.repeat.x / 2 - at.x, middle - middle * tall - at.y * tall);
    material.emissiveIntensity = 1.9 + 1.2 * (1 - Math.min(1, open));
  };
  place();
  return {
    shape,
    material,
    face: (face: Face) => {
      if (face === wanted) return;
      wanted = face;
      if (time > SHUT_S) time = 0;
    },
    /** Where the light looks: -1 to 1, to his left and up. */
    look: (x: number, y: number) => {
      to.x = Math.max(-1, Math.min(1, x)) * SLIDE;
      to.y = Math.max(-1, Math.min(1, y)) * SLIDE * 0.7;
    },
    /** True while it still changes; dt 0 goes straight to the end. */
    step: (dt: number): boolean => {
      if (dt <= 0) time = 9;
      time += dt;
      blinkIn -= dt;
      if (blinkIn < 0) {
        // Unevenly, and now and then twice.
        blinks += 1;
        blinkIn = blinks % 4 === 1 ? 0.32 : 1.7 + ((blinks * 0.618) % 1) * 2;
        if (time > SHUT_S + OPEN_S && AWAKE.includes(wanted)) time = 0;
      }
      if (time >= SHUT_S) show(wanted);
      const k = dt > 0 ? 1 - Math.exp(-26 * dt) : 1;
      at.x += (to.x - at.x) * k;
      at.y += (to.y - at.y) * k;
      place();
      return time < SHUT_S + OPEN_S || Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.002;
    },
    dispose: () => {
      shape.dispose();
      material.dispose();
      map.dispose();
    },
  };
};
