import { CROWDED, GATES } from "../../../../lib/gates";
import type { Theme } from "../../../../lib/theme";
import { beat, clamp01, smooth } from "../dots";
import { compile, COPY, drawMesh, ink, lookAt, makeMesh, makeShadow, multiply, ortho, perspective, project, setCopies, SHADE, Shape, STAND, unit, type GL, type Mat4, type Mesh, type Vec3 } from "./gl";

// SafeFlow's demo stadium as a model you can turn. Every seat stands for 50
// fans, and each gate's stand is as large and as full as the demo data says.
// The crowd stuck at the full gate walks round to the one that's picked, or
// is stopped by its barrier. It draws only while something moves.

const FANS = 50;
const ROWS = 9;
const QUEUE = 130;
const SOUTH = Math.PI / 2;
// The stands: from the pitch side out.
const A = 5.5;
const B = 3.9;
const STEP = 0.46;
const RISE = 0.31;
const BASE = 0.4;
const OUT_A = A + ROWS * STEP;
const OUT_B = B + ROWS * STEP;
const TOP = BASE + ROWS * RISE;
// Where people walk round it.
const WALK = 1.75;
const PLAZA = 15.5;
const DOOR_ROW = 4;

const rim = (off: number, t: number): [number, number] => [(OUT_A + off) * Math.cos(t), (OUT_B + off) * Math.sin(t)];
const row = (r: number, t: number): Vec3 => [(A + (r + 0.5) * STEP) * Math.cos(t), BASE + (r + 1) * RISE, (B + (r + 0.5) * STEP) * Math.sin(t)];
/** Facing the pitch from there. */
const inward = (x: number, z: number) => Math.atan2(-x, -z);

// Each gate has the part of the ring its share of the seats needs; C's is at
// the front.
const all = GATES.reduce((n, g) => n + g.capacity, 0);
const order = [2, 3, 0, 1];
type Part = { from: number; to: number; mid: number };
const parts: Part[] = [];
let edge = SOUTH - (CROWDED.capacity / all) * Math.PI;
for (const g of order) {
  const wide = (GATES[g].capacity / all) * Math.PI * 2;
  parts[g] = { from: edge, to: edge + wide, mid: edge + wide / 2 };
  edge += wide;
}
export const gateAngle = (g: number) => parts[g].mid;

type Seat = { at: Vec3; yaw: number; t: number; r: number };

/** A gate's seats, the ones filled first at the front. */
const seatsOf = (g: number): Seat[] => {
  const { from, to, mid } = parts[g];
  const count = GATES[g].capacity / FANS;
  const lines = Array.from({ length: ROWS }, (_, r) => {
    const at: { t: number; along: number }[] = [];
    let along = 0;
    let last = row(r, from + 0.03);
    for (let k = 0; k <= 160; k++) {
      const t = from + 0.03 + ((to - from - 0.06) * k) / 160;
      const p = row(r, t);
      // Room for the way in, in the middle.
      const door = Math.abs(r - DOOR_ROW) <= 1 && Math.hypot(p[0] - row(r, mid)[0], p[2] - row(r, mid)[2]) < 0.5;
      if (!door) along += Math.hypot(p[0] - last[0], p[2] - last[2]);
      last = p;
      at.push({ t, along });
    }
    return at;
  });
  const total = lines.reduce((n, l) => n + l.at(-1)!.along, 0);
  const seats: Seat[] = [];
  let owed = 0;
  lines.forEach((line, r) => {
    owed += (count * line.at(-1)!.along) / total;
    const n = Math.round(owed) - seats.length;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const along = ((i + 0.5) / n) * line.at(-1)!.along;
      while (line[k].along < along) k++;
      const at = row(r, line[k].t);
      seats.push({ at, yaw: inward(at[0], at[2]), t: line[k].t, r });
    }
  });
  const full = GATES[g].occupancy / GATES[g].capacity;
  // Loosely from the front, so a half-empty stand looks like one.
  const rank = (s: Seat, i: number) => s.r / ROWS + beat(i + g * 999, 7) * (1.1 - full);
  return seats.map((s, i) => ({ s, k: rank(s, i) })).sort((a, b) => a.k - b.k).map(({ s }) => s);
};

const LOOKS: Record<Theme, Record<"ground" | "wall" | "step" | "seat" | "pitch" | "stripe" | "line" | "frame" | "blue" | "orange" | "sky" | "floor" | "sun" | "red", string>> = {
  dark: { ground: "#1a2748", wall: "#2c3d6e", step: "#1d2a50", seat: "#33477f", pitch: "#1f49b8", stripe: "#2553cb", line: "#c9d8ff", frame: "#8fa5da", blue: "#7da2ff", orange: "#ff8a3d", sky: "#6f8dff", floor: "#2a2350", sun: "#fff0dc", red: "#ff4b4b" },
  light: { ground: "#dcd9d2", wall: "#f3f1ec", step: "#d6d8e4", seat: "#b7c0dc", pitch: "#3f68dd", stripe: "#4d76ea", line: "#ffffff", frame: "#ffffff", blue: "#2347c5", orange: "#dd6420", sky: "#dfe7ff", floor: "#c9bfb2", sun: "#fff6e6", red: "#c9301f" },
};

const VERTEX = `${STAND}
uniform mat4 uSee, uLight; uniform vec4 uWave; uniform vec2 uRound; uniform float uPeople;
out vec3 vAt, vNormal; out vec4 vInk, vLit; out float vUp;
void main(){
  vec3 p=stood(); vUp=aAt.y;
  if(uPeople>.5){
    // Up on their feet near the pointer, and as the wave comes round.
    float near=uWave.w*smoothstep(uWave.z, 0., distance(aSpot.xz, uWave.xy));
    float t=atan(aSpot.z/${OUT_B.toFixed(2)}, aSpot.x/${OUT_A.toFixed(2)}); float d=mod(t-uRound.x+9.42478, 6.28319)-3.14159;
    p.y+=max(near*.42, uRound.y*exp(-d*d*9.)*.55)*step(.4, aSpot.y);
  }
  vAt=p; vNormal=turned(aNormal); vInk=vec4(aInk.rgb*aTint.rgb, aInk.a+aTint.a);
  vLit=uLight*vec4(p+vNormal*.02,1.); gl_Position=uSee*vec4(p,1.);
}`;
const FRAGMENT = `${SHADE}
in vec3 vAt, vNormal; in vec4 vInk, vLit; in float vUp; out vec4 oInk;
uniform vec3 uSun, uSunInk, uSky, uFloor, uEye; uniform float uNight;
void main(){
  vec3 n=normalize(vNormal), v=normalize(uEye-vAt); if(!gl_FrontFacing) n=-n;
  float f=max(0., dot(n,uSun)); float s=f>0. ? lit(vLit,f) : 0.;
  vec3 ambient=mix(uFloor,uSky,n.y*.5+.5);
  vec3 c=vInk.rgb*(ambient+uSunInk*f*s);
  // The bowl is darker down between its rows, and catches light at its edges.
  c+=uSky*pow(1.-max(0.,dot(n,v)),3.)*.22*vInk.rgb;
  c+=vInk.rgb*vInk.a;
  c=c/(1.+c*.22);
  float r=length(vAt.xz/vec2(1.,.93)); float a=vAt.y<.05 ? 1.-smoothstep(${(PLAZA * 0.62).toFixed(2)},${(PLAZA * 0.9).toFixed(2)},r) : 1.;
  oInk=vec4(pow(c,vec3(.4545))*a, a);
}`;
const DARK_VERTEX = `${STAND}
uniform mat4 uLight; void main(){ gl_Position=uLight*vec4(stood(),1.); }`;
const DARK_FRAGMENT = `void main(){}`;

// The way there, drawn on the ground: dashes running from the full gate.
const WAY_VERTEX = `layout(location=0) in vec4 aAt; uniform mat4 uSee; out vec2 vWay; void main(){ vWay=aAt.xy; gl_Position=uSee*vec4(aAt.z,.05,aAt.w,1.); }`;
const WAY_FRAGMENT = `in vec2 vWay; out vec4 oInk; uniform vec3 uInk; uniform vec3 uWay; uniform float uClock;
void main(){
  // How far round from the front, either way, in turns of the ring.
  float d=abs(vWay.x); float on=step(d,uWay.x*uWay.y)*(uWay.z==0. ? 1. : step(0.,vWay.x*uWay.z));
  float dash=fract(d*52.+abs(vWay.y-.5)*1.1-uClock*3.); float a=on*smoothstep(0.,.1,dash)*(1.-smoothstep(.38,.48,dash))*.95;
  if(a<.01) discard; oInk=vec4(uInk*a,a);
}`;

// Soft lights: round the lamps, and in the gates.
const HALO_VERTEX = `layout(location=0) in vec2 aCorner; uniform mat4 uSee; uniform vec4 uAt; uniform vec2 uAspect; out vec2 vCorner; void main(){ vCorner=aCorner; vec4 p=uSee*vec4(uAt.xyz,1.); p.xy+=aCorner*uAt.w*uAspect; gl_Position=p; }`;
const HALO_FRAGMENT = `in vec2 vCorner; out vec4 oInk; uniform vec4 uInk; void main(){ float d=length(vCorner); float a=pow(max(0.,1.-d),2.6)+.7*pow(max(0.,1.-d*3.2),2.); oInk=vec4(uInk.rgb*a*uInk.a,0.); }`;

/** Where a walker is going, one leg after another. */
type Walker = { x: number; y: number; z: number; vx: number; vz: number; yaw: number; wait: number; leg: "queue" | "round" | "door" | "inside" | "up" | "along" | "sat"; dir: number; lane: number; seat: Seat | null; t: number; from: Vec3; step: number; blue: number; pop: number };

export type Stadium = {
  /** The model comes up, the stands fill and the crowd gathers. */
  arrive: () => void;
  /** Sends the crowd to a gate, or has its barrier stop them. */
  pick: (gate: number, refused: boolean) => void;
  theme: (theme: Theme) => void;
  dispose: () => void;
};
type Options = {
  theme: Theme;
  /** Nothing plays: every change goes straight to how it ends. */
  still: () => boolean;
  /** Each gate's place on the canvas (0 to 1), whenever it moves. */
  onGates: (at: { x: number; y: number; front: boolean }[], pitch: { x: number; y: number }) => void;
  onPick: (gate: number) => void;
};

export const mountStadium = (canvas: HTMLCanvasElement, options: Options): Stadium | null => {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" }) as GL | null;
  if (!gl) return null;

  const solid = compile(gl, VERTEX, FRAGMENT);
  const dark = compile(gl, DARK_VERTEX, DARK_FRAGMENT);
  const way = compile(gl, WAY_VERTEX, WAY_FRAGMENT);
  const halo = compile(gl, HALO_VERTEX, HALO_FRAGMENT);
  const shadow = makeShadow(gl, 2048);

  // ---- the model ----

  const seats = GATES.map((_, g) => seatsOf(g));
  const filled = GATES.map((g) => Math.round(g.occupancy / FANS));
  let look = LOOKS[options.theme];
  let night = options.theme === "dark";
  let bowl: Mesh;
  let chairs: Mesh;
  let folk: Mesh;
  let walkersMesh: Mesh;
  let bar: Mesh;
  let ink3: Record<keyof (typeof LOOKS)["dark"], Vec3>;
  const lamps: Vec3[] = [];

  const build = () => {
    ink3 = Object.fromEntries(Object.entries(look).map(([k, v]) => [k, ink(v)])) as typeof ink3;
    const s = new Shape();
    const ring = (n: number, at: (t: number) => [Vec3, Vec3], colour: Vec3 | ((t: number) => Vec3), glow = 0, skip?: (t: number) => boolean) => {
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2;
        const u = ((k + 1) / n) * Math.PI * 2;
        if (skip?.((t + u) / 2)) continue;
        const [a, b] = at(t);
        const [c, d] = at(u);
        s.quad(a, b, d, c, typeof colour === "function" ? colour((t + u) / 2) : colour, glow);
      }
    };
    const N = 120;
    // The ground it stands on, and the pitch.
    ring(64, (t) => [[0, 0, 0], [PLAZA * Math.cos(t), 0, PLAZA * 0.93 * Math.sin(t)]].reverse() as [Vec3, Vec3], ink3.ground);
    ring(N, (t) => [[A * Math.cos(t), 0.12, B * Math.sin(t)], [0, 0.12, 0]], ink3.step);
    const W = 3.55;
    const H = 2.25;
    for (let k = 0; k < 10; k++) {
      const x = -W + (k * W) / 5;
      s.quad([x, 0.14, H], [x + W / 5, 0.14, H], [x + W / 5, 0.14, -H], [x, 0.14, -H], k % 2 ? ink3.pitch : ink3.stripe, night ? 0.35 : 0);
    }
    const mark = (x0: number, z0: number, x1: number, z1: number) => s.quad([x0, 0.155, z1], [x1, 0.155, z1], [x1, 0.155, z0], [x0, 0.155, z0], ink3.line, night ? 0.5 : 0.1);
    const w = 0.045;
    for (const z of [-H + 0.15, H - 0.15]) mark(-W + 0.15, z - w, W - 0.15, z + w);
    for (const x of [-W + 0.15, 0, W - 0.15]) mark(x - w, -H + 0.15, x + w, H - 0.15);
    for (const side of [-1, 1]) {
      const x = side * (W - 0.15);
      const e = side * (W - 1.05);
      mark(Math.min(e, e) - w, -1.05, e + w, 1.05);
      for (const z of [-1.05, 1.05]) mark(Math.min(x, e), z - w, Math.max(x, e), z + w);
    }
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const b = ((k + 1) / 40) * Math.PI * 2;
      const p = (r: number, t: number): Vec3 => [r * Math.cos(t), 0.155, r * Math.sin(t)];
      s.quad(p(0.72, b), p(0.8, b), p(0.8, a), p(0.72, a), ink3.line, night ? 0.5 : 0.1);
    }
    // The rows: a riser and a step each, tinted by whose stand it is.
    ring(N, (t) => [[A * Math.cos(t), 0.12, B * Math.sin(t)], [A * Math.cos(t), BASE, B * Math.sin(t)]], ink3.wall);
    const aisle = (t: number) => parts.some((p) => Math.abs(((t - p.from + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.028);
    for (let r = 0; r < ROWS; r++) {
      const a = A + r * STEP;
      const b = B + r * STEP;
      const y = BASE + (r + 1) * RISE;
      const tone = (t: number): Vec3 => (aisle(t) ? ink3.frame : ink3.step);
      ring(N * 2, (t) => [[a * Math.cos(t), y - RISE, b * Math.sin(t)], [a * Math.cos(t), y, b * Math.sin(t)]], ink3.wall);
      ring(N * 2, (t) => [[a * Math.cos(t), y, b * Math.sin(t)], [(a + STEP) * Math.cos(t), y, (b + STEP) * Math.sin(t)]], tone);
    }
    // The outside: a wall with fins, a rim that shines, and a gate a stand.
    const wide = (g: number) => 0.95 / Math.hypot(OUT_A * Math.sin(parts[g].mid), OUT_B * Math.cos(parts[g].mid));
    const inGate = (t: number) => parts.some((p, g) => Math.abs(((t - p.mid + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < wide(g));
    const out = (off: number, y: number) => (t: number): Vec3 => [(OUT_A + off) * Math.cos(t), y, (OUT_B + off) * Math.sin(t)];
    ring(N * 2, (t) => [out(0.12, TOP + 0.28)(t), out(0.3, 0)(t)], ink3.wall, 0, inGate);
    ring(N * 2, (t) => [out(0.12, TOP + 0.28)(t), out(0.2, 1.7)(t)], ink3.wall, 0, (t) => !inGate(t));
    ring(N, (t) => [out(0, TOP)(t), out(0, TOP + 0.28)(t)], ink3.wall);
    ring(N, (t) => [out(0, TOP + 0.28)(t), out(0.12, TOP + 0.28)(t)], ink3.frame, night ? 0.7 : 0.1);
    for (let k = 0; k < 72; k++) {
      const t = ((k + 0.5) / 72) * Math.PI * 2;
      if (inGate(t)) continue;
      const [x, z] = rim(0.3, t);
      s.box([x, TOP / 2 + 0.1, z], [0.09, TOP + 0.1, 0.3], ink3.frame, inward(x, z));
    }
    parts.forEach(({ mid }, g) => {
      const [x, z] = rim(0.35, mid);
      const yaw = inward(x, z);
      const side: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const colour = GATES[g] === CROWDED ? ink3.orange : ink3.blue;
      for (const k of [-1, 1]) s.box([x + side[0] * k * 0.92, 0.95, z + side[2] * k * 0.92], [0.26, 1.9, 0.95], ink3.frame, yaw);
      s.box([x, 1.9, z], [2.1, 0.3, 1.05], ink3.frame, yaw);
      const [fx, fz] = rim(0.9, mid);
      s.box([fx, 1.9, fz], [1.7, 0.13, 0.06], colour, yaw, night ? 3.5 : 1.2);
      const [dx, dz] = rim(-0.1, mid);
      s.box([dx, 0.85, dz], [1.6, 1.7, 0.05], colour, yaw, night ? 0.5 : 0.25);
      // Its way into the stand.
      const m = row(DOOR_ROW, mid);
      s.box([m[0], m[1] + 0.12, m[2]], [0.62, 0.5, 0.75], ink3.frame, yaw);
      const e = row(DOOR_ROW - 0.86, mid);
      s.box([e[0], m[1] + 0.06, e[2]], [0.42, 0.38, 0.03], colour, yaw, night ? 1.6 : 0.4);
    });
    // Four lamps.
    lamps.length = 0;
    for (const t of [0.72, Math.PI - 0.72, Math.PI + 0.72, -0.72]) {
      const [x, z] = rim(0.75, t);
      const yaw = inward(x, z);
      s.box([x, 2.6, z], [0.16, 5.2, 0.16], ink3.frame, yaw);
      s.box([x, 5.35, z], [1.25, 0.62, 0.14], ink3.frame, yaw);
      const [ix, iz] = rim(0.66, t);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) s.box([ix + Math.cos(yaw) * (i - 1.5) * 0.28, 5.22 + j * 0.27, iz - Math.sin(yaw) * (i - 1.5) * 0.28], [0.2, 0.18, 0.06], ink3.sun, yaw, night ? 5 : 1);
      lamps.push([ix, 5.35, iz]);
    }
    bowl = makeMesh(gl, s);

    const white: Vec3 = [1, 1, 1];
    const chair = new Shape().box([0, 0.05, 0.02], [0.2, 0.05, 0.17], white).box([0, 0.14, -0.07], [0.2, 0.16, 0.03], white);
    chairs = makeMesh(gl, chair, 1400);
    // People as pawns.
    const pawn = new Shape();
    pawn.turned([[0, 0], [0.1, 0.005], [0.105, 0.05], [0.085, 0.16], [0.075, 0.24], [0.03, 0.275], [0, 0.28]], 9, white);
    pawn.turned([[0, 0.26], [0.052, 0.285], [0.072, 0.335], [0.052, 0.388], [0, 0.41]], 9, [1.5, 1.4, 1.35]);
    folk = makeMesh(gl, pawn, 1400);
    walkersMesh = makeMesh(gl, pawn, QUEUE);
    const b = new Shape();
    for (let k = 0; k < 7; k++) b.box([(k - 3) * 0.3, 0, 0], [0.3, 0.2, 0.12], k % 2 ? [0.95, 0.95, 0.95] : [1, 0.05, 0.03], 0, night ? 0.8 : 0.1);
    bar = makeMesh(gl, b, 1);
  };

  // The dashes' track, by turns from the front gate: -0.5 to 0.5.
  const track = gl.createVertexArray()!;
  gl.bindVertexArray(track);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const strip: number[] = [];
  const TRACK = 180;
  for (let k = 0; k <= TRACK; k++) {
    const u = k / TRACK - 0.5;
    for (const e of [0, 1]) {
      const [x, z] = rim(WALK - 0.42 + e * 0.84, SOUTH + u * Math.PI * 2);
      strip.push(u, e, x, z);
    }
  }
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const square = gl.createVertexArray()!;
  gl.bindVertexArray(square);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // ---- the crowd ----

  const spots = Array.from({ length: QUEUE }, (_, i): [number, number] => {
    // Packed at the gate, looser further out.
    const back = Math.sqrt((i + 0.5) / QUEUE);
    const [, z] = rim(0, parts[2].mid);
    const across = (beat(i, 3) - 0.5) * (1.6 + back * 7.4);
    return [across, z + 0.95 + back * 2.3 - across * across * 0.075];
  });
  const walkers: Walker[] = spots.map(([x, z], i) => ({ x, y: 0, z, vx: 0, vz: 0, yaw: inward(x, z), wait: 0, leg: "queue", dir: 1, lane: 0, seat: null, t: 0, from: [0, 0, 0], step: beat(i, 9) * 6, blue: 0, pop: 0 }));

  let born = -1; // seconds since it arrived, or -1 before
  let target = -1;
  let refused = false;
  let picked = 0; // seconds since the pick
  let wave = -1; // seconds into the wave round the stands
  let barAt = 0;
  let barTo = 0;
  const FILL_S = 2.3;
  const GROW_S = 1.1;

  const queueUp = () => walkers.forEach((w, i) => Object.assign(w, { x: spots[i][0], y: 0, z: spots[i][1], vx: 0, vz: 0, yaw: inward(spots[i][0], spots[i][1]), leg: "queue", seat: null, blue: 0, pop: -beat(i, 11) * 0.35 }));

  const setOff = (gate: number) => {
    if (walkers.some((w) => w.leg !== "queue")) queueUp();
    const goal = parts[gate].mid;
    const turn = ((goal - SOUTH + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const opposite = Math.abs(turn) > 2.4;
    const free = seats[gate].slice(filled[gate], filled[gate] + QUEUE);
    // Whoever is at the outside goes first.
    walkers.forEach((w, i) => {
      w.leg = "round";
      w.dir = opposite ? (w.x > 0 ? -1 : 1) : Math.sign(turn);
      w.lane = (beat(i, 5) - 0.5) * 1.5;
      w.wait = opposite ? clamp01(1 - Math.abs(w.x) / 3) * 0.7 + beat(i, 6) * 0.35 : clamp01(0.5 + (w.x * w.dir) / 6) * 0.9 + beat(i, 6) * 0.3;
      w.seat = free[i];
    });
  };

  const SPEED = 8.2;
  /** One step of everyone walking; true while anyone still is. */
  const walk = (dt: number) => {
    let moving = false;
    const goal = target >= 0 ? parts[target].mid : SOUTH;
    const [gx, gz] = rim(0.7, goal);
    const [ix, iz] = rim(-0.2, goal);
    for (const w of walkers) {
      if (w.pop < 1) {
        w.pop = Math.min(1, w.pop + dt * 3.2);
        moving = true;
      }
      if (w.leg === "queue" || w.leg === "sat") continue;
      moving = true;
      if (w.wait > 0) {
        w.wait -= dt;
        continue;
      }
      if (w.leg === "round" || w.leg === "door") {
        let tx = gx;
        let tz = gz;
        if (w.leg === "round") {
          const t = Math.atan2(w.z / (OUT_B + WALK), w.x / (OUT_A + WALK));
          // The rest of the way round; a full turn less a little is just past it.
          const left = ((goal - t) * w.dir + Math.PI * 6) % (Math.PI * 2);
          if (left < 0.16 || left > 5.6) w.leg = "door";
          else [tx, tz] = rim(WALK + w.lane * 0.75, t + w.dir * Math.min(left, 0.3));
        } else {
          if (Math.hypot(w.x - gx, w.z - gz) < 0.55 || w.t > 0) w.t = 1;
          if (w.t > 0) [tx, tz] = [ix, iz];
        }
        const d = Math.hypot(tx - w.x, tz - w.z) || 1;
        let ax = ((tx - w.x) / d) * SPEED;
        let az = ((tz - w.z) / d) * SPEED;
        for (const o of walkers) {
          if (o === w || (o.leg !== "round" && o.leg !== "door")) continue;
          const ox = w.x - o.x;
          const oz = w.z - o.z;
          const q = ox * ox + oz * oz;
          if (q > 0.12 || q === 0) continue;
          const push = (1 - Math.sqrt(q) / 0.346) * 16;
          const l = Math.sqrt(q);
          ax += (ox / l) * push;
          az += (oz / l) * push;
        }
        const k = 1 - Math.exp(-9 * dt);
        w.vx += (ax - w.vx) * k;
        w.vz += (az - w.vz) * k;
        w.x += w.vx * dt;
        w.z += w.vz * dt;
        w.yaw = Math.atan2(w.vx, w.vz);
        w.step += dt * 17;
        if (w.leg === "door" && w.t > 0 && Math.hypot(w.x - ix, w.z - iz) < 0.6) {
          w.leg = "inside";
          w.t = 0;
        }
        continue;
      }
      const seat = w.seat!;
      const mid = parts[target].mid;
      if (w.leg === "inside") {
        w.t += dt / 0.35;
        if (w.t < 1) continue;
        const at = row(DOOR_ROW - 1, mid);
        Object.assign(w, { leg: "up", t: 0, x: at[0], y: at[1], z: at[2], from: at });
      }
      // Up or down the aisle to the row, then along it.
      const up = w.leg === "up";
      const t = (v: number) => mid + (seat.t - mid) * v;
      const length = up ? Math.max(0.3, Math.abs(seat.r - DOOR_ROW + 1) * STEP) : Math.max(0.2, Math.hypot(seat.at[0] - row(seat.r, mid)[0], seat.at[2] - row(seat.r, mid)[2]));
      w.t += (dt * 5.5) / length;
      const to = up ? row(DOOR_ROW - 1 + (seat.r - DOOR_ROW + 1) * clamp01(w.t), mid) : row(seat.r, t(clamp01(w.t)));
      w.yaw = Math.atan2(to[0] - w.x, to[2] - w.z);
      [w.x, w.y, w.z] = to;
      w.step += dt * 17;
      if (!up) w.blue = clamp01(w.t);
      if (w.t >= 1) {
        w.t = 0;
        w.leg = up ? "along" : "sat";
        if (!up) Object.assign(w, { x: seat.at[0], y: seat.at[1], z: seat.at[2], yaw: seat.yaw, blue: 1, step: 0 });
      }
    }
    return moving;
  };

  const copy = new Float32Array(1400 * COPY);
  const put = (i: number, x: number, y: number, z: number, yaw: number, size: number, tall: number, lean: number, c: Vec3, glow: number) => {
    const o = i * COPY;
    copy[o] = x;
    copy[o + 1] = y;
    copy[o + 2] = z;
    copy[o + 3] = yaw;
    copy[o + 4] = size;
    copy[o + 5] = size * tall;
    copy[o + 6] = size;
    copy[o + 7] = lean;
    copy[o + 8] = c[0];
    copy[o + 9] = c[1];
    copy[o + 10] = c[2];
    copy[o + 11] = glow;
  };
  const pops = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);
  const shades = (c: Vec3, i: number): Vec3 => {
    const k = 0.72 + beat(i, 8) * 0.56;
    return [c[0] * k, c[1] * k, c[2] * k];
  };

  let filledDrawn = false;
  const drawFolk = () => {
    if (filledDrawn) return;
    // Round the ring from the front, both ways.
    const at = (s: Seat, i: number) => {
      const round = Math.abs(((s.t - SOUTH + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / Math.PI;
      return pops((born - GROW_S * 0.6 - round * (FILL_S - 0.7) - beat(i, 4) * 0.25) / 0.45);
    };
    let n = 0;
    seats.forEach((list, g) =>
      list.slice(0, filled[g]).forEach((s, i) => {
        const size = at(s, i);
        if (size) put(n++, s.at[0], s.at[1], s.at[2], s.yaw, size * 1.12, 1, 0, shades(GATES[g] === CROWDED ? ink3.orange : ink3.blue, i + g * 500), night ? 0.12 : 0);
      }),
    );
    setCopies(gl, folk, copy, n);
    filledDrawn = born > GROW_S + FILL_S;
  };
  const drawWalkers = () => {
    let n = 0;
    const hop = refused && picked > 0.45 && picked < 1.5 ? picked - 0.45 : -1;
    walkers.forEach((w, i) => {
      if (w.leg === "inside" || w.pop <= 0) return;
      const walking = w.leg !== "queue" && w.leg !== "sat" && w.wait <= 0;
      const bob = walking ? Math.abs(Math.sin(w.step)) * 0.09 : hop > 0 ? Math.max(0, Math.sin(hop * 9 + beat(i, 12) * 2)) * 0.16 * (1 - hop / 1.05) : 0;
      const c = w.blue ? (ink3.orange.map((v, k) => v + (ink3.blue[k] - v) * w.blue) as Vec3) : ink3.orange;
      put(n++, w.x, w.y + bob, w.z, w.yaw, 1.22 * pops(w.pop), 1, walking ? 0.16 : 0, shades(c, i), night ? 0.25 : 0);
    });
    setCopies(gl, walkersMesh, copy, n);
  };
  const drawChairs = () => {
    let n = 0;
    for (const list of seats) for (const s of list) put(n++, s.at[0], s.at[1], s.at[2], s.yaw, 1, 1, 0, ink3.seat, 0);
    setCopies(gl, chairs, copy, n);
  };

  // ---- the view ----

  const FOV = 0.44;
  let yaw = 0.16;
  let tilt = 0.76;
  let spin = 0;
  let held = false;
  let see: Mat4 = new Float32Array(16);
  let eye: Vec3 = [0, 0, 1];
  let near = { x: 0, z: 0, on: 0, to: 0 };

  const middle = (): Vec3 => [0.75 * Math.sin(yaw), 0.4, 0.75 * Math.cos(yaw)];
  const view = () => {
    const w = canvas.width / Math.max(1, canvas.height);
    // Far enough for all of it, whichever way the canvas is short.
    const far = Math.max(16.4 / Math.tan(FOV / 2) / w * 0.88, 11.2 / Math.tan(FOV / 2) * 0.88);
    const come = born < 0 ? 0 : smooth(clamp01(born / (GROW_S + FILL_S)));
    const y = yaw - (1 - come) * 0.9;
    const t = tilt - (1 - come) * 0.3;
    const at = middle();
    eye = [at[0] + Math.sin(y) * Math.cos(t) * far, at[1] + Math.sin(t) * far, at[2] + Math.cos(y) * Math.cos(t) * far];
    see = multiply(perspective(FOV, w, far - 20, far + 24), lookAt(eye, at));
  };

  const sun = unit([-0.55, 1.15, 0.5]);
  const light = multiply(ortho(16.5, 1, 60), lookAt([sun[0] * 30, sun[1] * 30, sun[2] * 30], [0, 0, 0]));

  const meshes = () => [bowl, chairs, folk, walkersMesh, ...(barAt > 0.01 ? [bar] : [])];
  const draw = () => {
    view();
    drawFolk();
    drawWalkers();
    if (barAt > 0.01 && target >= 0) {
      const [x, z] = rim(1.15, parts[target].mid);
      put(0, x, 0.62 + (1 - barAt) * 1.6, z, inward(x, z), 1, 1, 0, [1, 1, 1], 0);
      setCopies(gl, bar, copy, 1);
    }
    const list = meshes();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.frame);
    gl.viewport(0, 0, shadow.size, shadow.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(dark.program);
    gl.uniformMatrix4fv(dark.at("uLight"), false, light);
    for (const m of list) drawMesh(gl, m);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(solid.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow.map);
    gl.uniform1i(solid.at("uShadow"), 0);
    gl.uniform1f(solid.at("uTexel"), 1 / shadow.size);
    gl.uniformMatrix4fv(solid.at("uSee"), false, see);
    gl.uniformMatrix4fv(solid.at("uLight"), false, light);
    gl.uniform3fv(solid.at("uSun"), sun);
    const power = night ? 1.55 : 1.15;
    gl.uniform3f(solid.at("uSunInk"), ink3.sun[0] * power, ink3.sun[1] * power, ink3.sun[2] * power);
    const sky = night ? 0.95 : 0.62;
    gl.uniform3f(solid.at("uSky"), ink3.sky[0] * sky, ink3.sky[1] * sky, ink3.sky[2] * sky);
    gl.uniform3fv(solid.at("uFloor"), ink3.floor.map((v) => v * (night ? 1 : 0.5)));
    gl.uniform3fv(solid.at("uEye"), eye);
    gl.uniform4f(solid.at("uWave"), near.x, near.z, 2.6, near.on);
    const round = wave < 0 ? 0 : wave / 2.6;
    gl.uniform2f(solid.at("uRound"), (target >= 0 ? parts[target].mid : 0) + round * Math.PI * 2.4, wave < 0 ? 0 : Math.min(1, round * 8, (1 - round) * 5));
    for (const m of list) {
      gl.uniform1f(solid.at("uPeople"), m === folk || m === walkersMesh ? 1 : 0);
      drawMesh(gl, m);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (target >= 0) {
      const turn = (((parts[target].mid - SOUTH + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / (Math.PI * 2);
      gl.useProgram(way.program);
      gl.uniformMatrix4fv(way.at("uSee"), false, see);
      gl.uniform3fv(way.at("uInk"), (refused ? ink(look.red) : ink3.blue).map((v) => v ** 0.4545));
      // How far it has run, how far it goes, and which way round (0: both).
      gl.uniform3f(way.at("uWay"), smooth(clamp01(picked / (refused ? 0.5 : 0.9))), Math.abs(turn), Math.abs(turn) > 0.38 ? 0 : Math.sign(turn));
      gl.uniform1f(way.at("uClock"), picked);
      gl.bindVertexArray(track);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (TRACK + 1) * 2);
    }
    if (night) {
      gl.useProgram(halo.program);
      gl.uniformMatrix4fv(halo.at("uSee"), false, see);
      gl.uniform2f(halo.at("uAspect"), canvas.height / canvas.width / Math.tan(FOV / 2), 1 / Math.tan(FOV / 2));
      gl.bindVertexArray(square);
      const glow = (at: Vec3, size: number, c: Vec3, k: number) => {
        gl.uniform4f(halo.at("uAt"), ...at, size);
        gl.uniform4f(halo.at("uInk"), ...c, k);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      const on = clamp01((born - 0.5) / 0.5);
      lamps.forEach((at, i) => glow(at, 2.6, [1, 0.93, 0.82], 0.55 * clamp01(on * 4 - i * 0.7)));
      parts.forEach(({ mid }, g) => {
        const [x, z] = rim(1, mid);
        glow([x, 1, z], 2, refused && g === target ? ink3.red : GATES[g] === CROWDED ? ink3.orange : ink3.blue, 0.34 * on);
      });
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);

    options.onGates(
      parts.map(({ mid }) => {
        const [x, z] = rim(0.7, mid);
        const p = project(see, [x, 3.5, z]);
        return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2, front: Math.cos(Math.atan2(x, z) - yaw) > -0.2 };
      }),
      (({ x, y }) => ({ x: x / 2 + 0.5, y: 0.5 - y / 2 }))(project(see, [0, 0.15, 0.5])),
    );
  };

  // ---- time ----

  let frame = 0;
  let before = 0;
  let over = false;
  const tick = (now: number) => {
    frame = 0;
    if (over) return;
    const dt = Math.min(0.05, before ? (now - before) / 1000 : 1 / 60);
    before = now;
    if (options.still()) finish();
    let busy = false;
    if (born >= 0 && born < GROW_S + FILL_S + 0.2) {
      born += dt;
      busy = true;
    }
    const steps = dt > 0.02 ? 2 : 1;
    let walks = false;
    for (let k = 0; k < steps; k++) walks = walk(dt / steps) || walks;
    if (target >= 0) {
      const was = picked;
      picked += dt;
      // Everyone's in: the stands do the wave.
      if (!refused && !walks && wave < 0 && was > 1) wave = 0;
      if (walks || picked < 2) busy = true;
    }
    if (wave >= 0 && wave < 2.6) {
      wave = Math.min(2.6, wave + dt);
      busy = true;
    }
    if (Math.abs(barTo - barAt) > 0.001) {
      barAt = barTo > barAt ? Math.min(1, barAt + dt * 4.5) : Math.max(0, barAt - dt * 5);
      busy = true;
    }
    if (!held && Math.abs(spin) > 0.02) {
      yaw += spin * dt;
      spin *= Math.exp(-3.2 * dt);
      busy = true;
    }
    if (Math.abs(near.to - near.on) > 0.004) {
      near.on += (near.to - near.on) * (1 - Math.exp(-(near.to > near.on ? 14 : 5) * dt));
      busy = true;
    } else near.on = near.to;
    draw();
    if (busy || walks) wake();
    else before = 0;
  };
  const wake = () => {
    if (!frame && !over && canvas.width > 1) frame = requestAnimationFrame(tick);
  };
  /** Straight to how it ends. */
  const finish = () => {
    if (born >= 0) born = 99;
    for (let k = 0; k < 1400 && walk(1 / 60); k++);
    if (target >= 0) picked = 99;
    wave = target >= 0 && !refused ? 99 : -1;
    barAt = barTo;
    spin = 0;
  };

  // ---- the visitor ----

  let last = { x: 0, y: 0, t: 0, moved: 0 };
  let calm = 0;
  const under = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, wide: r.width };
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    held = true;
    spin = 0;
    last = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (held) {
      const dx = e.clientX - last.x;
      const time = performance.now();
      const turn = (-dx / under(e).wide) * 3.6;
      yaw += turn;
      spin = spin * 0.5 + (turn / Math.max(0.008, (time - last.t) / 1000)) * 0.5;
      last = { x: e.clientX, y: e.clientY, t: time, moved: last.moved + Math.abs(dx) + Math.abs(e.clientY - last.y) };
    } else if (e.pointerType === "mouse" && born > 2 && !options.still()) {
      // Where the pointer is over the stands, on a level half way up them.
      const at = under(e);
      const w = canvas.width / canvas.height;
      const f = Math.tan(FOV / 2);
      const z: Vec3 = unit([eye[0] - middle()[0], eye[1] - middle()[1], eye[2] - middle()[2]]);
      const x = unit([z[2], 0, -z[0]]);
      const y: Vec3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      const [a, b] = [(at.x * 2 - 1) * f * w, (1 - at.y * 2) * f];
      const d: Vec3 = [x[0] * a + y[0] * b - z[0], x[1] * a + y[1] * b - z[1], x[2] * a + y[2] * b - z[2]];
      const far = (1.7 - eye[1]) / d[1];
      near = { ...near, x: eye[0] + d[0] * far, z: eye[2] + d[2] * far, to: 1 };
      clearTimeout(calm);
      calm = window.setTimeout(() => {
        near.to = 0;
        wake();
      }, 350);
    } else return;
    wake();
  };
  const up = (e: PointerEvent) => {
    if (!held) return;
    held = false;
    if (performance.now() - last.t > 80) spin = 0;
    spin = Math.max(-5, Math.min(5, spin));
    if (e.type === "pointerup" && last.moved < 6) {
      // A tap on or by a gate picks it.
      const at = under(e);
      const all = parts.map(({ mid }) => {
        const [x, z] = rim(0.7, mid);
        const p = project(see, [x, 1.2, z]);
        return Math.hypot(p.x / 2 + 0.5 - at.x, (0.5 - p.y / 2 - at.y) * (canvas.height / canvas.width));
      });
      const best = all.indexOf(Math.min(...all));
      if (all[best] < 0.16) options.onPick(best);
    }
    wake();
  };
  const leave = () => {
    near.to = 0;
    wake();
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", leave);

  build();
  drawChairs();
  const size = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1) * ((canvas as { currentCSSZoom?: number }).currentCSSZoom ?? 1);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (!w || (canvas.width === w && canvas.height === h)) return;
    canvas.width = w;
    canvas.height = h;
    // At once, so a resize never shows it empty.
    draw();
    wake();
  };
  const watch = new ResizeObserver(size);
  watch.observe(canvas);
  size();

  return {
    arrive: () => {
      if (born >= 0) return;
      born = 0;
      walkers.forEach((w, i) => (w.pop = -(GROW_S + FILL_S * 0.4) * 3.2 - spots[i][1] * 0.12 - beat(i, 11) * 0.5));
      wake();
    },
    pick: (gate, no) => {
      if (born < 0) born = 0;
      born = Math.max(born, GROW_S + FILL_S + 0.1);
      walkers.forEach((w) => (w.pop = Math.max(w.pop, 1)));
      target = gate;
      refused = no;
      picked = 0;
      wave = -1;
      barTo = no ? 1 : 0;
      barAt = 0;
      if (no) {
        if (walkers.some((w) => w.leg !== "queue")) queueUp();
      } else setOff(gate);
      wake();
    },
    theme: (theme) => {
      look = LOOKS[theme];
      night = theme === "dark";
      build();
      drawChairs();
      filledDrawn = false;
      wake();
    },
    dispose: () => {
      over = true;
      cancelAnimationFrame(frame);
      clearTimeout(calm);
      watch.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
};
