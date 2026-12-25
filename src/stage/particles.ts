import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Euler,
  FloatType,
  Matrix3,
  Matrix4,
  NormalBlending,
  Points,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import type { Theme } from "../lib/theme";
import { NOISE, PALETTE } from "./glsl";
import { FOOTHOLDS, stageState } from "./store";
import { PLACE_COUNT, placePositions, placeRotations, toWorld } from "./world";
import { FAR, RADIUS, SPACING, TILT } from "../sections/skills/place";
import { CORNER_COUNT, NODE_COUNT, SAFE_ZONES, perChapter, type Frame, type Piece } from "./piece";

// "Data becomes a system": tens of thousands of points that tell the page's
// story one shape per chapter.
//   0 hero      the name drawn in points, a stream of raw data behind it
//   1 work      a network: one node per featured project, data flowing down
//               the edges; the node of the project being read flares
//   2 about     a faint haze far behind the words, drifting
//   3 skills    a stack of layers (the rings) wired together by data buses
//   4 creds     a crystal: an icosahedron of light around a warm core
//   5 contact   a ring framing the closing line, with data spiralling in
// Every shape is computed on the GPU from per-point random seeds, so moving
// between chapters is a blend of two functions, each point leaving on its
// own beat and swirling through noise on the way.

const NODES = [
  [-1.7, 1.15, 0.3],
  [0.15, 1.75, -0.6],
  [1.75, 0.95, 0.35],
  [-0.55, 0.15, 1.0],
  [1.05, -0.25, -0.95],
  [-1.85, -0.85, -0.45],
  [0.25, -1.6, 0.55],
].map(([x, y, z]) => new Vector3(x, y, z));

const EDGES = [
  [0, 1], [1, 2], [0, 3], [3, 4], [1, 4], [2, 4], [3, 5],
  [5, 6], [3, 6], [4, 6], [0, 5],
].map(([a, b]) => new Vector2(a, b));

// The Credentials crystal's corners: an icosahedron.
const PHI = 1.618034;
const CORNERS = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
].map(([x, y, z]) => new Vector3(x, y, z));

// How far the Skills stack tips toward the viewer.
const STACK_TILT = 0.42;

// The crystal's edges: pairs of its corners.
const CORNER_EDGES = [
  [0, 11], [11, 5], [5, 0], [5, 1], [1, 0], [1, 7], [7, 0], [7, 10], [10, 0], [10, 11],
  [5, 9], [9, 1], [11, 4], [4, 5], [10, 2], [2, 11], [7, 6], [6, 10], [1, 8], [8, 7],
  [3, 9], [9, 4], [4, 3], [4, 2], [2, 3], [2, 6], [6, 3], [6, 8], [8, 3], [8, 9],
].map(([a, b]) => new Vector2(a, b));

const PALETTES = {
  dark: { a: "#3b6cff", b: "#e0457b", c: "#ff7a3d", light: 0 },
  light: { a: "#1d3fbf", b: "#b83266", c: "#c45c26", light: 1 },
};

// How bright the points run in each chapter: down where big text sits on top.
const DIM = { dark: [1, 0.9, 0.85, 0.7, 0.75, 1], light: [1.15, 1.5, 1, 0.8, 0.9, 1.15] };
// Phones put the shapes behind the text itself, so they sit further back there.
const PHONE_DIM = [1, 0.5, 0.6, 0.4, 0.45, 1];

const vertexShader = /* glsl */ `
  #define SAFE_ZONES ${SAFE_ZONES}
  #define TAU 6.28318530718
  #define PI 3.14159265359

  uniform float uTime;
  uniform float uFrom;
  uniform float uTo;
  uniform float uMix;
  uniform float uIntro;
  uniform float uHalfW;
  uniform float uHalfH;
  uniform float uMobile;
  uniform float uViewH;
  uniform float uTanHalf;
  uniform float uSize;
  uniform float uAspect;
  uniform float uDim;
  uniform vec2 uPointer;
  uniform float uPointerOn;
  uniform vec3 uNodes[${NODE_COUNT}];
  uniform vec2 uEdges[${EDGES.length}];
  uniform float uNodeFocus[${NODE_COUNT}];
  uniform float uFocusAmt;
  uniform mat3 uNetRot;
  uniform vec3 uNetCenter;
  uniform vec3 uRing;
  uniform float uWheel;
  uniform vec3 uPlaces[${PLACE_COUNT}];
  uniform mat3 uPlaceRots[${PLACE_COUNT}];
  uniform float uChapter;
  uniform float uFocus;
  uniform float uLayers[4];
  uniform float uTower;
  uniform vec3 uTowerAt;
  uniform float uPress;
  uniform float uLight;
  uniform vec4 uSafe[SAFE_ZONES];
  uniform float uSafeCount;
  uniform float uSafeOn;
  uniform float uTravel;
  uniform sampler2D uName;
  uniform float uNameCount;
  uniform vec2 uNameSize;
  uniform vec4 uNamePress[${FOOTHOLDS}];
  uniform float uNameHeld;
  uniform vec3 uBall;

  attribute vec4 aSeed;
  attribute vec4 aSeed2;
  attribute float aGhost;

  // Ghosts are drawn away from the place you're at, so they can't follow
  // the page's anchors (Contact's heading); they stand in a resting layout
  // instead.
  bool gGhost = false;
  vec3 ringAt() {
    return gGhost ? vec3(0.0, 0.0, 3.2) : uRing;
  }

  uniform float uSeam;
  uniform float uAhead;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vBlur;

  ${NOISE}
  ${PALETTE}

  struct Shape { vec3 pos; float glow; float hue; float size; };

  vec3 sphereDir(vec2 r) {
    float z = r.x * 2.0 - 1.0;
    float a = r.y * TAU;
    return vec3(sqrt(1.0 - z * z) * vec2(cos(a), sin(a)), z);
  }

  vec3 rotY(vec3 p, float a) {
    float c = cos(a), s = sin(a);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  }

  vec3 rotX(vec3 p, float a) {
    float c = cos(a), s = sin(a);
    return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  }

  // 0 · hero, most of the points: the name, drawn in points where the page's
  // heading sits (name.ts), a slow shimmer running through the letters.
  Shape nameShape(vec4 s, vec4 t) {
    float i = floor(s.y * uNameCount);
    vec2 cell = vec2(mod(i, uNameSize.x), floor(i / uNameSize.x));
    vec2 at = texture2D(uName, (cell + 0.5) / uNameSize).xy;
    // Pressed from above (a landing), the letter there squashes: its top
    // sinks and its foot stays put. Some of the points along the top are
    // knocked loose and drop back in.
    vec2 moved = vec2(0.0);
    for (int k = 0; k < ${FOOTHOLDS}; k++) {
      vec4 press = uNamePress[k];
      float across = (at.x - press.x) * 2.6;
      float under = exp(-across * across);
      float top = at.y - press.y;
      moved.y -= press.z * under * smoothstep(-1.1, 0.0, top);
      moved += vec2((t.x - 0.5) * 2.2, t.y * 0.55) * press.w * under * smoothstep(-0.35, 0.0, top) * step(0.55, s.z);
    }
    at += moved;
    float shimmer = pow(0.5 + 0.5 * sin(at.x * 1.7 + at.y * 0.8 - uTime * 1.3), 6.0);
    Shape o;
    // On a phone the letters are a third the size on the page, so the points
    // are finer, sit tighter on the letter and glow less: at the desktop's
    // settings they ran together and the name read as a smear.
    o.pos = vec3(at + (t.xy - 0.5) * mix(0.02, 0.011, uMobile), (t.z - 0.5) * mix(0.06, 0.03, uMobile));
    o.glow = (0.85 + 0.3 * t.w + shimmer * 0.45) * mix(1.0, 1.05, uMobile);
    // The brand gradient across the name; on paper it stays in the blues,
    // like the page's royal-blue type.
    o.hue = clamp(at.x / (uHalfW * 1.8) + 0.5, 0.0, 1.0) * mix(1.0, 0.3, uLight);
    o.size = (0.95 + shimmer * 0.3) * mix(1.0, 0.7, uMobile);
    // Big screens: every letter reads at rest. On the dark page blue is the
    // dimmest of the three colours, so its end is lifted; on paper, where
    // only the shimmer was dark enough, the points are fuller.
    float wide = 1.0 - uMobile;
    o.glow *= 1.0 + wide * mix(0.9 * (1.0 - smoothstep(0.0, 0.45, o.hue)), 0.5, uLight);
    o.size *= 1.0 + wide * mix(0.08, 0.2, uLight);
    return o;
  }

  // 0 · hero, the other half: raw data streaming across the screen behind
  // the name, thick in the middle.
  Shape stream(vec4 s, vec4 t) {
    float u = fract(s.x + uTime * 0.006);
    vec3 c = vec3(
      (u - 0.5) * uHalfW * 2.7,
      sin(u * 4.2 + 0.8) * uHalfH * 0.3 + sin(u * 11.0 - uTime * 0.3) * 0.15,
      cos(u * 5.0) * 1.4 - 0.6
    );
    // Thin where it enters and leaves the screen, a broad band mid-way that
    // twists as it flows; a dense bright core with a haze around it.
    float width = 0.2 + 1.6 * pow(sin(u * PI), 1.5);
    float r = width * pow(s.y, 1.35);
    float a = s.z * TAU + u * 7.0 - uTime * 0.3;
    vec3 off = vec3(0.0, cos(a) * r * 0.75, sin(a) * r * 1.3);
    if (s.w > 0.92) off *= 2.4;
    Shape o;
    o.pos = c + off;
    o.glow = 0.25 + 0.75 * pow(1.0 - s.y, 1.5);
    o.hue = u * 1.15 - 0.08 + (t.x - 0.5) * 0.2;
    o.size = 0.75 + t.y * 0.55;
    return o;
  }

#ifndef OPENING
  // 1 · work: nodes and the edges between them, data flowing both ways.
  Shape network(vec4 s, vec4 t) {
    Shape o;
    if (s.w < 0.34) {
      int k = int(floor(s.x * ${NODE_COUNT}.0));
      float f = uNodeFocus[k];
      o.pos = uNodes[k] + sphereDir(t.xy) * (0.22 + 0.32 * f) * pow(s.y, 1.6);
      o.glow = (0.5 + 0.6 * (1.0 - s.y)) * (1.0 - uFocusAmt * 0.45 * (1.0 - f)) + f * 0.7;
      o.hue = mix(0.12 + t.z * 0.2, 1.0, f);
      o.size = 1.0 + f * 0.5;
    } else if (s.w < 0.88) {
      vec2 e = uEdges[int(floor(s.x * ${EDGES.length}.0))];
      vec3 a = uNodes[int(e.x)];
      vec3 b = uNodes[int(e.y)];
      float u = fract(s.y + uTime * 0.05 * (0.4 + s.z) * (t.w > 0.5 ? 1.0 : -1.0));
      vec3 bend = normalize(cross(b - a, vec3(0.0, 0.0, 1.0)) + 1e-4);
      float f = max(uNodeFocus[int(e.x)], uNodeFocus[int(e.y)]);
      o.pos = mix(a, b, u) + bend * sin(u * PI) * 0.18 + (t.xyz - 0.5) * 0.04;
      o.glow = (0.26 + 0.25 * pow(sin(u * PI), 4.0)) * (1.0 - uFocusAmt * 0.4 * (1.0 - f)) + f * 0.45;
      o.hue = mix(0.05 + t.z * 0.25, 0.85, f);
      o.size = 0.65;
    } else {
      o.pos = sphereDir(s.yz) * (2.8 + t.x * 1.6);
      o.glow = 0.12 + t.y * 0.12;
      o.hue = t.z * 0.4;
      o.size = 0.5;
    }
    o.pos = uNetRot * o.pos + uNetCenter;
    return o;
  }

  // 3 · skills: four layers turning in opposite directions, with buses
  // carrying data up between them. Each layer starts as a loose cloud and
  // locks into its ring as the Skills sentence reaches its tools (uLayers);
  // the buses run once the whole stack stands. Where Skills has its tower
  // (uTower), a layer's points wait as the outline of the floor to come, on
  // the very spot in the window (place.ts has the same sums), and are gone
  // once the floor is there.
  vec3 floorPlan(float k, float a, vec4 t) {
    vec3 q = vec3(cos(a), 0.0, sin(a)) * (${(RADIUS + 0.06).toFixed(2)} + (t.x - 0.5) * 0.07);
    q.y = (1.5 - k) * ${SPACING.toFixed(2)} + (t.y - 0.5) * 0.04;
    float lift = q.y * ${Math.cos(TILT).toFixed(5)} - q.z * ${Math.sin(TILT).toFixed(5)};
    float near = q.y * ${Math.sin(TILT).toFixed(5)} + q.z * ${Math.cos(TILT).toFixed(5)};
    float unit = uTowerAt.z * ${FAR.toFixed(1)} / (${FAR.toFixed(1)} - near);
    vec3 seen = vec3(uTowerAt.xy + vec2(q.x, lift) * unit, -1.0) * uFocus;
    vec3 world = transpose(mat3(viewMatrix)) * (seen - viewMatrix[3].xyz);
    return transpose(uPlaceRots[3]) * (world - uPlaces[3]);
  }
  Shape stack(vec4 s, vec4 t) {
    Shape o;
    float k = floor(s.x * 4.0);
    vec3 loose = sphereDir(t.xy) * (1.4 + 1.6 * t.z) + vec3(0.0, (1.5 - k) * 0.4, 0.0);
    loose += snoise3(loose * 0.4 + uTime * 0.08) * 0.35;
    float built;
    vec3 plan = loose;
    if (s.w < 0.85) {
      float dir = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
      float a = s.y * TAU + uTime * 0.12 * dir;
      float r = 1.9 + (t.x - 0.5) * 0.14;
      o.pos = vec3(cos(a) * r, (1.5 - k) * 0.95 + (t.y - 0.5) * 0.05, sin(a) * r);
      o.glow = 0.38 + 0.4 * t.z;
      o.hue = k / 3.0 * 0.75 + t.w * 0.15;
      o.size = 0.8;
      built = uLayers[int(k)];
      if (uTower > 0.5) plan = floorPlan(k, a, t);
    } else {
      float a = floor(s.y * 6.0) / 6.0 * TAU + uTime * 0.05;
      o.pos = vec3(cos(a) * 1.9, (fract(s.z + uTime * 0.08) - 0.5) * 2.85, sin(a) * 1.9);
      o.glow = 0.55;
      o.hue = 0.92;
      o.size = 0.6;
      built = uLayers[3];
    }
    // Each point snaps in on its own beat.
    built = smoothstep(0.0, 1.0, clamp((built - t.w * 0.35) / 0.65, 0.0, 1.0));
    o.pos = mix(loose, o.pos, built);
    o.glow *= mix(0.4, 1.0, built);
    o.pos = rotX(o.pos, ${STACK_TILT.toFixed(2)});
    o.pos += vec3(mix(uHalfW * 0.55, 0.0, uMobile), mix(0.0, uHalfH * 0.45, uMobile), -1.0);
    if (uTower > 0.5) {
      o.pos = plan;
      o.glow = s.w < 0.85 && !gGhost ? (0.2 + 0.25 * t.z) * (1.0 - built) : 0.0;
    }
    return o;
  }

  // 4 · creds: a crystal (an icosahedron of light) around a warm
  // core, turning slowly, with glints running along its edges.
  // Its corners are also placed on the page's side, in labels() below: keep
  // the two the same.
  uniform vec3 uCorners[${CORNER_COUNT}];
  uniform vec2 uCornerEdges[30];

  Shape crystal(vec4 s, vec4 t) {
    Shape o;
    if (s.w < 0.28) {
      o.pos = uCorners[int(floor(s.x * 12.0))] + sphereDir(t.xy) * 0.16 * pow(s.y, 1.6);
      o.glow = 0.5 + 0.6 * (1.0 - s.y);
      o.hue = 0.18 + t.z * 0.2;
      o.size = 0.9;
    } else if (s.w < 0.9) {
      vec2 e = uCornerEdges[int(floor(s.x * 30.0))];
      float glint = pow(0.5 + 0.5 * sin(s.y * 12.0 - uTime * 1.4 + s.z * 6.0), 10.0);
      o.pos = mix(uCorners[int(e.x)], uCorners[int(e.y)], s.y) + (t.xyz - 0.5) * 0.03;
      o.glow = 0.26 + glint * 0.7;
      o.hue = mix(0.12, 0.9, glint);
      o.size = 0.6 + glint * 0.5;
    } else {
      o.pos = sphereDir(t.xy) * 0.55 * pow(s.y, 2.0);
      o.glow = 0.25 + 0.6 * (1.0 - s.y);
      o.hue = 0.95;
      o.size = 0.8;
    }
    o.pos *= 0.82 + 0.03 * sin(uTime * 0.8);
    o.pos = rotX(rotY(o.pos, uTime * 0.12 + 0.4), 0.35 + sin(uTime * 0.2) * 0.1);
    // Rolled, flattened and pushed down by whoever is running on it.
    float c = cos(uBall.x), n = sin(uBall.x);
    o.pos.xy = vec2(o.pos.x * c + o.pos.y * n, o.pos.y * c - o.pos.x * n) * vec2(1.0 + uBall.z * 0.5, 1.0 - uBall.z);
    o.pos.y -= uBall.y;
    o.pos += vec3(mix(uHalfW * 0.6, 0.0, uMobile), mix(-0.1, uHalfH * 0.45, uMobile), -0.5);
    return o;
  }

  // 5 · contact: a ring around the closing line, data spiralling into it.
  Shape ring(vec4 s, vec4 t) {
    Shape o;
    vec3 anchor = ringAt();
    float R = anchor.z;
    float a = s.x * TAU + uTime * 0.06 - uWheel;
    if (s.w < 0.8) {
      float r = 0.3 * pow(s.y, 1.8);
      float b = s.z * TAU + uTime * 0.4;
      vec3 radial = vec3(cos(a), sin(a), 0.0);
      o.pos = radial * (R + cos(b) * r) + vec3(0.0, 0.0, sin(b) * r * 1.6);
      o.glow = 0.4 + 0.7 * (1.0 - s.y);
      o.hue = 0.5 + 0.5 * sin(a + uTime * 0.2);
      o.size = 0.8 + t.x * 0.4;
    } else {
      float u = fract(s.y + uTime * 0.04);
      float aa = a + u * 3.0;
      o.pos = vec3(cos(aa), sin(aa), 0.0) * R * (1.0 + u * 0.9) + vec3(0.0, 0.0, -u * 2.0);
      o.glow = 0.35 * (1.0 - u);
      o.hue = 0.5 + 0.5 * sin(aa);
      o.size = 0.6;
    }
    o.pos.xy += anchor.xy;
    return o;
  }

  // 2 · about: no shape at all. The points scatter into a faint, deep haze
  // far behind the text and drift slowly, so About reads as words over a
  // quiet sky. (It was a timeline, a line through five glowing stops; the
  // owner found it looked like a nerve.)
  Shape haze(vec4 s, vec4 t) {
    Shape o;
    float depth = mix(-1.5, -9.0, pow(s.z, 0.8));
    float spread = 1.0 - depth * 0.12;
    o.pos = vec3(
      (s.x - 0.5) * uHalfW * 2.6 * spread,
      (s.y - 0.5) * uHalfH * 2.6 * spread,
      depth
    );
    o.pos += vec3(sin(uTime * 0.05 + t.x * TAU), cos(uTime * 0.04 + t.y * TAU), 0.0) * 0.25;
    o.glow = 0.1 + 0.22 * pow(t.z, 3.0);
    o.hue = t.w * 0.9;
    o.size = 0.45 + 0.3 * t.x;
    return o;
  }

#endif

  Shape formation(float k, vec4 s, vec4 t) {
#ifdef OPENING
    if (uNameCount > 0.5 && s.w < 0.6) return nameShape(s, t);
    return stream(s, t);
#else
    if (k < 0.5) {
      if (uNameCount > 0.5 && s.w < 0.6) return nameShape(s, t);
      return stream(s, t);
    }
    if (k < 1.5) return network(s, t);
    if (k < 2.5) return haze(s, t);
    if (k < 3.5) return stack(s, t);
    if (k < 4.5) return crystal(s, t);
    return ring(s, t);
#endif
  }

  // A point in a place's own frame, in the world (see world.ts).
  vec3 place(float k, vec3 local) {
    int i = int(k + 0.5);
    return uPlaces[i] + uPlaceRots[i] * local;
  }

  void main() {
#ifdef OPENING
    if (aGhost > 0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
#endif
    vec3 pos;
    float glow;
    float hue;
    float size;
    float open = 1.0;

    // A ghost is a faint standing copy of one chapter's shape at its place, so
    // the world ahead is already there as you fly toward it. It gives way
    // where you are, since the swarm itself is there.
    gGhost = aGhost > 0.5;
    float k = floor(aSeed2.y * ${PLACE_COUNT}.0);
    // The shapes are worked out here once and once more below, and nowhere
    // else: drivers write each call out in full, and take seconds over it.
    float from = gGhost ? k : uFrom;
    Shape a = formation(from, aSeed, aSeed2);
    pos = place(from, a.pos);
    glow = a.glow;
    hue = a.hue;
    size = a.size;
#ifdef OPENING
    // Scrolled away before the other shapes are in: the stream goes along with
    // the page, and the name goes with the hero, so it's never on other words.
    if (uNameCount > 0.5 && aSeed.w < 0.6) glow *= 1.0 - smoothstep(0.12, 0.5, uChapter);
    pos = mix(pos, place(uTo, a.pos), smoothstep(0.0, 1.0, uMix));
#else
    if (gGhost) {
      glow *= 0.3 * smoothstep(0.35, 0.9, abs(uChapter - k)) * uIntro * uAhead;
      // Contact's ring only shows from Credentials on: seen small from Work it
      // read as a stray circle beside the text.
      if (k > 4.5) glow *= smoothstep(4.0, 4.6, uChapter);
      // Credentials' crystal looked like a smudge beside the text from there.
      else if (k > 3.5) glow *= smoothstep(3.3, 3.8, uChapter);
    } else if (uMix > 0.0) {
      // The swarm travels with you: it leaves one place's shape and
      // re-forms as the next at the next place, each point on its own beat,
      // swirling through noise on the way.
      Shape b = formation(uTo, aSeed, aSeed2);
      float m = smoothstep(0.0, 1.0, clamp((uMix - aSeed2.w * 0.4) / 0.6, 0.0, 1.0));
      pos = mix(pos, place(uTo, b.pos), m);
      float flight = m * (1.0 - m) * 4.0;
      pos += snoise3(pos * 0.25 + aSeed.xyz * 3.0 + uTime * 0.1) * flight * 1.3;
      glow = mix(glow, b.glow, m) + flight * 0.15;
      hue = mix(hue, b.hue, m);
      size = mix(size, b.size, m);
    }
#endif
    if (!gGhost) {
      // Hardly at all for the tower's outlines, which have a floor to fit.
      float fits = uTower * smoothstep(0.7, 0.2, abs(uChapter - 3.0));
      pos += snoise3(pos * 0.35 + uTime * 0.05) * mix(0.06, 0.008, fits);

      // The intro: everything starts folded into its loading line and
      // opens out from the middle. Until then the page draws the line.
      open = smoothstep(0.0, 1.0, clamp((uIntro - abs(aSeed.x - 0.5) * 0.6 - aSeed2.z * 0.15) / 0.5, 0.0, 1.0));
      vec3 folded = place(0.0, vec3((aSeed.x - 0.5) * 2.0 * uHalfW, uSeam + (aSeed2.x - 0.5) * 0.02, 0.0));
      pos = mix(folded, pos, open);
      glow = mix(0.9, glow, open) * smoothstep(0.0, 0.05, uIntro);
      hue = mix(aSeed.x, hue, open);
    }

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);

    // The pointer pulls points toward it like gravity, twisting them round
    // it as they come; holding the button down pulls harder and wider.
    vec4 clip = projectionMatrix * mv;
    vec2 d = (clip.xy / clip.w - uPointer) * vec2(uAspect, 1.0);
    float pull = uPointerOn * smoothstep(mix(0.32, 0.5, uPress), 0.0, length(d)) * open * (1.0 - aGhost);
    // Someone standing on the name holds the letter under them.
    float under = (pos.x - uNamePress[${FOOTHOLDS - 1}].x) * 1.8;
    pull *= 1.0 - 0.94 * uNameHeld * exp(-under * under);
    float twist = pull * (0.8 + uPress * 1.6);
    vec2 drawn = mat2(cos(twist), sin(twist), -sin(twist), cos(twist)) * d * (1.0 - pull * mix(0.45, 0.75, uPress));
    mv.xy += (drawn - d) * -mv.z * uTanHalf;
    glow += pull * 0.6;

    gl_Position = projectionMatrix * mv;
    // Points flying close past the lens fade out before they can swell over
    // the page; nothing draws at or behind it.
    glow *= smoothstep(uFocus * 0.2, uFocus * 0.55, -mv.z);
    // Depth of field: points off the focal plane (what the camera looks at)
    // open into larger, fainter, flatter discs.
    // Flying between places the swarm swirls past the lens; out of focus it
    // would open into a cloud of large discs, so travel holds the blur and
    // the point size down.
    float blur = clamp(abs(-mv.z - uFocus) * 0.3 - 0.2, 0.0, 1.0) * (1.0 - 0.75 * uTravel);
    gl_PointSize = clamp(uSize * size * (1.0 + blur * 2.2) * uViewH / (2.0 * uTanHalf * max(-mv.z, 0.4)), 0.0, mix(36.0, 12.0, uTravel));
    vColor = palette(hue);
    vAlpha = clamp(glow, 0.0, 1.6) * uDim / (1.0 + blur * 2.5);
    vBlur = blur;
    // Text safe zones: points that land behind a block of the page's text
    // (marked data-stage-safe, passed as NDC rectangles) fade far back, so
    // glow never sits under words.
    vec2 ndc = gl_Position.xy / max(gl_Position.w, 1e-4);
    float behindText = 0.0;
    for (int k = 0; k < SAFE_ZONES; k++) {
      if (float(k) >= uSafeCount) break;
      vec4 r = uSafe[k];
      vec2 q = abs(ndc - (r.xy + r.zw) * 0.5) - (r.zw - r.xy) * 0.5;
      float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      behindText = max(behindText, smoothstep(0.05, -0.02, outside));
    }
    vAlpha *= mix(1.0, 0.12, behindText * uSafeOn);
    // Faded-out points cost nothing to draw.
    if (vAlpha < 0.002) gl_PointSize = 0.0;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uLight;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vBlur;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = smoothstep(0.5, mix(0.05, 0.42, vBlur), d);
    float core = smoothstep(0.2, 0.0, d) * (1.0 - vBlur);
    vec3 col = vColor * (0.6 + core * 0.8) + core * 0.3 * (1.0 - uLight);
    gl_FragColor = vec4(col, soft * vAlpha * mix(1.0, 0.85, uLight));
    #include <colorspace_fragment>
  }
`;

// Deterministic randoms, so the shapes are the same on every visit.
const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const createParticles = (opts: { mobile: boolean; theme: Theme }): Piece => {
  // The swarm, plus the faint standing copies of every place's shape.
  const swarm = opts.mobile ? 9000 : 24000;
  const ghosts = opts.mobile ? 3000 : 8000;
  const count = swarm + ghosts;
  const random = mulberry32(20240801);
  const seeds = new Float32Array(count * 4);
  const seeds2 = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) {
    seeds[i] = random();
    seeds2[i] = random();
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 4));
  geometry.setAttribute("aSeed2", new BufferAttribute(seeds2, 4));
  geometry.setAttribute("aGhost", new BufferAttribute(new Float32Array(count).map((_, i) => (i < swarm ? 0 : 1)), 1));

  const uniforms = {
    uTime: { value: 0 },
    uFrom: { value: 0 },
    uTo: { value: 1 },
    uMix: { value: 0 },
    uIntro: { value: 0 },
    uHalfW: { value: 1 },
    uHalfH: { value: 1 },
    uMobile: { value: opts.mobile ? 1 : 0 },
    uViewH: { value: 1 },
    uTanHalf: { value: 1 },
    uSize: { value: 0.034 },
    uAspect: { value: 1 },
    uDim: { value: 1 },
    uPointer: { value: new Vector2() },
    uPointerOn: { value: 0 },
    uNodes: { value: NODES.map((n) => n.clone()) },
    uEdges: { value: EDGES },
    uNodeFocus: { value: new Array(NODE_COUNT).fill(0) },
    uFocusAmt: { value: 0 },
    uNetRot: { value: new Matrix3() },
    uNetCenter: { value: new Vector3() },
    uRing: { value: new Vector3(0, 0, 3) },
    uWheel: { value: 0 },
    uPlaces: { value: placePositions },
    uPlaceRots: { value: placeRotations },
    uChapter: { value: 0 },
    uFocus: { value: 10 },
    uLayers: { value: [0, 0, 0, 0] },
    uTower: { value: 0 },
    uTowerAt: { value: new Vector3() },
    uPress: { value: 0 },
    uName: { value: new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType) as DataTexture },
    uNameCount: { value: 0 },
    uNameSize: { value: new Vector2(1, 1) },
    uNamePress: { value: Array.from({ length: FOOTHOLDS }, () => new Vector4()) },
    uNameHeld: { value: 0 },
    uBall: { value: new Vector3() },
    uCorners: { value: CORNERS },
    uCornerEdges: { value: CORNER_EDGES },
    uColA: { value: new Color() },
    uColB: { value: new Color() },
    uColC: { value: new Color() },
    uLight: { value: 0 },
    uSafe: { value: Array.from({ length: SAFE_ZONES }, () => new Vector4()) },
    uSafeCount: { value: 0 },
    uSafeOn: { value: 1 },
    uTravel: { value: 0 },
    uSeam: { value: 0 },
    uAhead: { value: 0 },
  };

  // The whole program holds all six shapes and takes a graphics driver a
  // second or more to compile the first time. The hero opens on one that
  // only knows its own, and the whole one takes over once it's in.
  const program = (defines: Record<string, number> = {}) =>
    new ShaderMaterial({ uniforms, defines, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false });
  const opening = program({ OPENING: 1 });
  const material = program();
  let wholeAt = 0;

  const points = new Points(geometry, opening);
  points.frustumCulled = false;

  let theme = opts.theme;
  const setTheme = (next: Theme) => {
    theme = next;
    const p = PALETTES[next];
    uniforms.uColA.value.set(p.a);
    uniforms.uColB.value.set(p.b);
    uniforms.uColC.value.set(p.c);
    uniforms.uLight.value = p.light;
    [opening, material].forEach((m) => {
      m.blending = next === "dark" ? AdditiveBlending : NormalBlending;
    });
  };
  setTheme(opts.theme);

  const rotation = new Matrix4();
  const euler = new Euler();
  const netRot = new Matrix3();
  const netCenter = new Vector3();

  // The network turns slowly and leans with the pointer; labels need the
  // same transform, so it's built here rather than in the shader.
  const placeNetwork = (f: Frame) => {
    // It sways rather than spins, so the tagged nodes never line up.
    euler.set(-0.18 + f.pointer.y * 0.12 * f.pointer.on, Math.sin(f.time * 0.12) * 0.32 + f.pointer.x * 0.2 * f.pointer.on + f.spin, 0);
    rotation.makeRotationFromEuler(euler).multiplyScalar(f.mobile ? 0.62 : 0.92);
    netRot.setFromMatrix4(rotation);
    netCenter.set(f.mobile ? 0 : f.halfW * 0.56, f.mobile ? f.halfH * 0.42 : -0.05, 0);
  };

  // Work's nodes in the world, as network() places them this frame.
  const nodeWorld = NODES.map(() => new Vector3());
  const stackCenter = new Vector3();
  const cornerPoints = Array.from({ length: CORNER_COUNT + 1 }, () => new Vector3());
  const crystalTurn = new Euler();

  return {
    object: points,
    setTheme,
    update(f) {
      const from = Math.min(PLACE_COUNT - 1, Math.floor(f.chapter));
      uniforms.uTime.value = f.time;
      uniforms.uMobile.value = f.mobile ? 1 : 0;
      // Point size goes with the point budget (fewer, larger points on
      // phones), not with the layout.
      uniforms.uSize.value = opts.mobile ? 0.045 : 0.034;
      uniforms.uFrom.value = from;
      uniforms.uTo.value = Math.min(PLACE_COUNT - 1, from + 1);
      uniforms.uMix.value = f.chapter - from;
      uniforms.uChapter.value = f.chapter;
      uniforms.uFocus.value = f.focusDist;
      uniforms.uLayers.value = f.layers;
      const { tower } = stageState;
      uniforms.uTower.value = tower ? 1 : 0;
      // From pixels to how far off the camera's middle, a unit away from it.
      const px = (2 * f.tanHalf) / window.innerHeight;
      if (tower) uniforms.uTowerAt.value.set((tower.x - window.innerWidth / 2) * px, (window.innerHeight / 2 - tower.y) * px, tower.unit * px);
      uniforms.uPress.value = f.pointer.press;
      uniforms.uIntro.value = f.intro;
      uniforms.uAhead.value = wholeAt ? Math.min(1, (performance.now() - wholeAt) / 900) : 0;
      uniforms.uHalfW.value = f.halfW;
      uniforms.uHalfH.value = f.halfH;
      uniforms.uViewH.value = f.viewH;
      uniforms.uTanHalf.value = f.tanHalf;
      uniforms.uAspect.value = f.aspect;
      uniforms.uDim.value = perChapter(DIM[theme], f.chapter) * (f.mobile ? perChapter(PHONE_DIM, f.chapter) : 1);
      uniforms.uPointer.value.set(f.pointer.x, f.pointer.y);
      uniforms.uPointerOn.value = f.pointer.on;
      uniforms.uNodeFocus.value = f.focus;
      uniforms.uFocusAmt.value = Math.max(...f.focus);
      uniforms.uRing.value.set(f.ring.x, f.ring.y, f.ring.r);
      uniforms.uWheel.value = f.ring.turn;
      f.safe.forEach((r, i) => uniforms.uSafe.value[i].set(r.x0, r.y0, r.x1, r.y1));
      uniforms.uSafeCount.value = f.safeCount;
      // Diving into a node, the camera flies through it: no dimming then.
      // A node behind Work's text is bright enough to show through the usual
      // fade, so there it goes entirely.
      uniforms.uSafeOn.value = (1 - f.dive) * (1 + 0.136 * Math.max(0, 1 - Math.abs(f.chapter - 1) * 2));
      uniforms.uTravel.value = f.travel;
      uniforms.uNameHeld.value = f.held * Math.max(0, 1 - f.chapter * 4);
      f.press.forEach((p, i) => uniforms.uNamePress.value[i].set(p.x, p.y, p.by, p.scatter));
      uniforms.uBall.value.set(f.ball.roll, f.ball.dip, f.ball.squash);
      placeNetwork(f);
      uniforms.uNetRot.value.copy(netRot);
      uniforms.uNetCenter.value.copy(netCenter);
      NODES.forEach((n, i) => toWorld(1, nodeWorld[i].copy(n).applyMatrix3(netRot).add(netCenter)));
    },
    nodes: () => nodeWorld,
    // The name's points as a float texture, 128 to a row, that nameShape()
    // reads by index.
    setName(name) {
      uniforms.uName.value.dispose();
      const rows = name ? Math.ceil(name.count / 128) : 1;
      const texels = new Float32Array(128 * rows * 4);
      for (let i = 0; i < (name?.count ?? 0); i++) {
        texels[i * 4] = name!.points[i * 2];
        texels[i * 4 + 1] = name!.points[i * 2 + 1];
      }
      const texture = new DataTexture(texels, 128, rows, RGBAFormat, FloatType);
      texture.needsUpdate = true;
      uniforms.uName.value = texture;
      uniforms.uNameSize.value.set(128, rows);
      uniforms.uNameCount.value = name?.count ?? 0;
      uniforms.uSeam.value = name?.seam ?? 0;
    },
    async finish(compile, still, draw) {
      const one = new BufferGeometry();
      Object.entries(geometry.attributes).forEach(([key, value]) => one.setAttribute(key, value));
      one.setDrawRange(0, 1);
      const waiting = new Points(one, material);
      waiting.frustumCulled = false;
      await compile(waiting);
      await still;
      draw(waiting);
      points.material = material;
      wholeAt = performance.now();
    },
    labels(f) {
      // The crystal's corners, and its middle last, placed as crystal() places
      // them.
      const scale = 0.82 + 0.03 * Math.sin(f.time * 0.8);
      crystalTurn.set(0.35 + Math.sin(f.time * 0.2) * 0.1, f.time * 0.12 + 0.4, 0, "XYZ");
      const c = Math.cos(f.ball.roll);
      const s = Math.sin(f.ball.roll);
      cornerPoints.forEach((p, i) => {
        if (i < CORNER_COUNT) p.copy(CORNERS[i]).multiplyScalar(scale).applyEuler(crystalTurn);
        else p.set(0, 0, 0);
        p.set((p.x * c + p.y * s) * (1 + f.ball.squash * 0.5), (p.y * c - p.x * s) * (1 - f.ball.squash) - f.ball.dip, p.z);
        toWorld(4, p.add(stackCenter.set(f.mobile ? 0 : f.halfW * 0.6, f.mobile ? f.halfH * 0.45 : -0.1, -0.5)));
      });
      const near = (chapter: number) => Math.max(0, 1 - Math.abs(f.chapter - chapter) * 2.2);
      return [
        // Work's tags step aside while the camera dives into a node.
        { set: "work", points: nodeWorld, visible: near(1) * (1 - f.dive) },
        { set: "creds", points: cornerPoints, visible: near(4) },
      ];
    },
    dispose() {
      geometry.dispose();
      uniforms.uName.value.dispose();
      opening.dispose();
      material.dispose();
    },
  };
};
