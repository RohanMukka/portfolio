import { ask, marked, PAGES, type Answer } from "../../../../lib/ask";
import type { Theme } from "../../../../lib/theme";
import { beat, clamp01 } from "../dots";
import { compile, ink, lookAt, makeShadow, multiply, ortho, perspective, project, SHADE, sharpness, unit, type GL, type Mat4, type Vec3 } from "./gl";

export { ask, marked, PAGES };
export type { Answer };

// NexusRAG's search as a room of pages: one for each project, with its real
// text on it. A question whirls them round; the best match comes to the front
// with the words that matched marked, the next two stand beside it and the
// rest wait behind. It draws only while something moves.

const N = PAGES.length;
const W = 1.16;
const H = 1.54;
const TEX_W = 512;
const TEX_H = 680;

// ---- what's on a page ----

/** Draws a page as numbers, not colours: red is ink, green is the accent's
    ink, blue is the marker, from 0.15 where it starts to 1 where it ends. */
const printer = () => {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: false })!;
  const face = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--face-${name}`);
  const sans = face("sans");
  const display = face("display");
  const serif = face("serif");
  const M = 40;
  const ROOM = TEX_W - M * 2;

  return (p: number, passage: number | null, looked: string[]) => {
    const page = PAGES[p];
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, TEX_W, TEX_H);
    ctx.globalCompositeOperation = "lighter";
    ctx.textBaseline = "alphabetic";
    let size = 78;
    do ctx.font = `700 ${(size -= 2)}px ${display}`;
    while (ctx.measureText(page.title).width > ROOM);
    ctx.fillStyle = "#f00";
    ctx.fillText(page.title, M - 2, 98);
    size = 45;
    do ctx.font = `italic 400 ${--size}px ${serif}`;
    while (ctx.measureText(page.tagline).width > ROOM);
    ctx.fillStyle = "#0f0";
    ctx.fillText(page.tagline, M, 148);

    // The passage that matched is always on the page, first.
    const list = page.passages.map((text, i) => ({ text, on: i === passage }));
    if (passage !== null) list.unshift(...list.splice(passage, 1));
    let y = 208;
    size = 0;
    for (const { text, on } of list) {
      const pieces = marked(text, on ? looked : []);
      // Whole words to a line, though only a part of one may be marked.
      const words: (typeof pieces)[] = [[]];
      for (const { text: t, hit } of pieces)
        for (const part of t.split(/(?<=\s)/)) {
          words.at(-1)!.push({ text: part, hit });
          if (/\s$/.test(part)) words.push([]);
        }
      const set = (px: number) => {
        ctx.font = `${on ? 600 : 500} ${px}px ${sans}`;
        const spans: { x: number; y: number; w: number; hit: boolean; text: string }[] = [];
        let [x, line] = [M, y];
        for (const word of words) {
          if (x > M && x + ctx.measureText(word.map((q) => q.text).join("").trimEnd()).width > TEX_W - M) {
            x = M;
            line += px * 1.36;
          }
          for (const q of word) {
            const w = ctx.measureText(q.text).width;
            spans.push({ x, y: line, w, ...q });
            x += w;
          }
        }
        return { spans, end: line };
      };
      // As large as the page allows; the first is always there, the rest
      // only if they fit at a size worth reading.
      const first = !size;
      size ||= 35;
      let laid = set(size);
      while (size > (first ? 20 : 25) && laid.end > TEX_H - M) laid = set((size -= 2));
      if (laid.end > TEX_H - M) break;
      const hits = laid.spans.filter((s) => s.hit);
      hits.forEach((s, i) => {
        const ramp = ctx.createLinearGradient(s.x - 5, 0, s.x + s.w + 5, 0);
        const at = (k: number) => `rgb(0 0 ${Math.round((0.15 + (0.85 * (i + k)) / hits.length) * 255)})`;
        ramp.addColorStop(0, at(0));
        ramp.addColorStop(1, at(1));
        ctx.fillStyle = ramp;
        ctx.fillRect(s.x - 5, s.y - size * 0.95, s.w + 10, size * 1.28);
      });
      // Everything else on a marked page is a little quieter.
      ctx.fillStyle = on || passage === null ? "#f00" : "#c00";
      for (const s of laid.spans) ctx.fillText(s.text, s.x, s.y);
      y = laid.end + size * 1.95;
    }
    return canvas;
  };
};

// ---- shaders ----

// Paper: bent about its upright, and rippling when it's on the move.
const PAPER = `
layout(location=0) in vec2 aAt; uniform mat4 uStand; uniform vec3 uBend;
vec3 bent(vec2 p){ float k=uBend.x; float z=-k*p.x*p.x*1.1+uBend.y*sin(p.y*3.4+p.x*1.7+uBend.z)*.09*(1.+p.y); return vec3(p, z); }
`;
const VERTEX = `${PAPER}
uniform mat4 uSee, uLight; out vec3 vAt, vNormal; out vec2 vOn; out vec4 vLit;
void main(){
  vec2 p=aAt*vec2(${W},${H}); vec3 at=bent(p);
  vec3 dx=bent(p+vec2(.01,0.))-at, dy=bent(p+vec2(0.,.01))-at;
  vNormal=normalize(mat3(uStand)*cross(dx,dy)); vec4 w=uStand*vec4(at,1.); vAt=w.xyz; vOn=vec2(aAt.x+.5,.5-aAt.y);
  vLit=uLight*vec4(w.xyz+vNormal*.015,1.); gl_Position=uSee*w;
}`;
const FRAGMENT = `${SHADE}
precision highp sampler2DArray;
in vec3 vAt, vNormal; in vec2 vOn; in vec4 vLit; out vec4 oInk;
uniform sampler2DArray uPrint; uniform float uPage, uMark, uDim, uNight, uHover; uniform vec3 uSun, uPaper, uText, uAccent, uTagline, uShadeInk, uSweep; uniform vec2 uSoft;
void main(){
  vec3 n=normalize(vNormal); bool front=gl_FrontFacing; if(!front) n=-n;
  float f=max(0.,dot(n,uSun)); float s=f>0.?lit(vLit,f):0.;
  vec3 c=uPaper;
  if(front){
    vec3 print=texture(uPrint, vec3(vOn,uPage), -.5).rgb;
    float marker=smoothstep(.06,.12,print.b)*(1.-smoothstep(uMark-.03,uMark,print.b));
    c=mix(c, uAccent*1.25+.12, marker*.82);
    // Mixed as the eye sees it: mixed as light, small print comes out pale.
    c=sqrt(c); c=mix(c, sqrt(uText), print.r); c=mix(c, sqrt(uTagline), print.g); c*=c;
  }
  vec3 light=mix(uShadeInk, vec3(1.), .46+.62*f*s);
  c*=light;
  // The search passing over them.
  float d=vAt.x-uSweep.x; c+=uAccent*exp(-d*d*5.)*uSweep.y*.8;
  c=mix(c, uShadeInk*(uNight>.5?.55:1.1), uDim);
  c+=uHover*.08;
  oInk=vec4(pow(max(c,0.),vec3(.4545)),1.);
}`;
const DARK_VERTEX = `${PAPER}
uniform mat4 uLight; void main(){ gl_Position=uLight*uStand*vec4(bent(aAt*vec2(${W},${H})),1.); }`;

const FLOOR_VERTEX = `layout(location=0) in vec2 aAt; uniform mat4 uSee,uLight; out vec2 vAt; out vec4 vLit; void main(){ vec4 p=vec4(aAt.x*8.,-1.02,aAt.y*8.,1.); vAt=aAt; vLit=uLight*p; gl_Position=uSee*p; }`;
const FLOOR_FRAGMENT = `${SHADE}
in vec2 vAt; in vec4 vLit; out vec4 oInk; uniform vec3 uGlow; uniform float uDeep;
void main(){ float r=length(vAt*vec2(1.,1.25)); float a=1.-smoothstep(.1,.72,r); float s=1.-lit(vLit,1.); vec3 c=uGlow*a*a; float dark=s*uDeep*a; oInk=vec4(c*(1.-s*.8), max(dark, a*a*.25)); }`;

// ---- where pages stand ----

type Spot = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; size: number; dim: number; bend: number };

const deck = (i: number): Spot => ({ x: (beat(i, 2) - 0.5) * 0.12, y: -0.92 + i * 0.028, z: 1.1 + (beat(i, 3) - 0.5) * 0.1, yaw: (beat(i, 4) - 0.5) * 0.35, pitch: -Math.PI / 2, roll: 0, size: 0.95, dim: 0, bend: 0 });
/** The rows at the back, `i` of `n`. */
const waits = (i: number, n: number, dim: number): Spot => {
  const back = i % 2;
  const half = Math.ceil(n / 2);
  const k = half > 1 ? ((i - back) / 2 / (half - 1) - 0.5) * 2 : 0;
  const a = k * (back ? 0.92 : 1.02) + (back ? 0.04 : 0);
  const r = back ? 5.2 : 4.3;
  return { x: Math.sin(a) * r * 0.88, y: back ? 1.3 : 0.02, z: 1.9 - Math.cos(a) * r, yaw: -a * 0.8, pitch: back ? 0.06 : -0.02, roll: (beat(i, 6) - 0.5) * 0.09, size: 0.98, dim, bend: 0.22 };
};
const FIRST: Spot = { x: 0, y: 0.6, z: 2.35, yaw: 0, pitch: -0.05, roll: 0, size: 1.9, dim: 0, bend: 0.08 };
const beside = (side: number): Spot => ({ x: side * 1.98, y: 0.2, z: 1.0, yaw: -side * 0.42, pitch: -0.03, roll: -side * 0.03, size: 1.12, dim: 0.12, bend: 0.18 });

const stand = (s: Spot): Mat4 => {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(s.yaw), Math.sin(s.yaw), Math.cos(s.pitch), Math.sin(s.pitch), Math.cos(s.roll), Math.sin(s.roll)];
  // Roll, then pitch, then yaw.
  const k = s.size;
  return new Float32Array([
    k * (cy * cr + sy * sp * sr), k * cp * sr, k * (-sy * cr + cy * sp * sr), 0,
    k * (-cy * sr + sy * sp * cr), k * cp * cr, k * (sy * sr + cy * sp * cr), 0,
    k * sy * cp, k * -sp, k * cy * cp, 0,
    s.x, s.y, s.z, 1,
  ]);
};

const LOOKS: Record<Theme, { paper: string; text: string; accent: string; tagline: string; shade: string; glow: Vec3; deep: number }> = {
  dark: { paper: "#f1efe9", text: "#0d1c4d", accent: "#ff8a3d", tagline: "#b3430c", shade: "#26346b", glow: [0.1, 0.17, 0.46], deep: 0.6 },
  light: { paper: "#ffffff", text: "#002366", accent: "#e8712c", tagline: "#b3430c", shade: "#a9b2d0", glow: [0, 0, 0], deep: 0.3 },
};

export type Library = {
  arrive: () => void;
  /** Shows an answer: its pages in order. None found sends them all back. */
  show: (answer: Answer) => void;
  theme: (theme: Theme) => void;
  dispose: () => void;
};
type Options = {
  theme: Theme;
  still: () => boolean;
  /** A page was picked, by its project's number in PAGES. */
  onPick: (page: number) => void;
  /** The best page is in its place, or they're all back. */
  onLand: () => void;
  /** The page under the pointer and the middle of its top edge (0 to 1), or null. */
  onHover: (at: { page: number; x: number; y: number } | null) => void;
};

export const mountLibrary = async (canvas: HTMLCanvasElement, options: Options): Promise<Library | null> => {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true }) as GL | null;
  if (!gl) return null;
  const paper = compile(gl, VERTEX, FRAGMENT);
  const dark = compile(gl, DARK_VERTEX, "void main(){}");
  const floor = compile(gl, FLOOR_VERTEX, FLOOR_FRAGMENT);
  const shadow = makeShadow(gl, 1024);

  // One sheet, 14 across and 18 up.
  const sheet = gl.createVertexArray()!;
  gl.bindVertexArray(sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const grid: number[] = [];
  const [C, R] = [14, 18];
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      const [x, y, u, v] = [c / C - 0.5, r / R - 0.5, (c + 1) / C - 0.5, (r + 1) / R - 0.5];
      grid.push(x, y, u, y, u, v, x, y, u, v, x, v);
    }
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ground = gl.createVertexArray()!;
  gl.bindVertexArray(ground);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // Every page's print, a sheet each.
  await document.fonts.ready;
  const print = printer();
  const prints = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, prints);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, TEX_W, TEX_H, N);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fine = gl.getExtension("EXT_texture_filter_anisotropic");
  if (fine) gl.texParameterf(gl.TEXTURE_2D_ARRAY, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  const load = (p: number, passage: number | null = null, looked: string[] = []) => {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, prints);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, p, TEX_W, TEX_H, 1, gl.RGBA, gl.UNSIGNED_BYTE, print(p, passage, looked));
  };
  for (let p = 0; p < N; p++) {
    load(p);
    // One a frame, so the page never waits for them.
    await new Promise((done) => setTimeout(done, 16));
  }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  const marks = new Set<number>();

  // ---- the pages ----

  type Sheet = { from: Spot; to: Spot; now: Spot; whirl: number; wait: number; mark: number; lift: number; wave: number };
  const sheets: Sheet[] = PAGES.map((_, i) => ({ from: deck(i), to: deck(i), now: deck(i), whirl: 0, wait: 0, mark: 0, lift: 0, wave: 0 }));
  let look = LOOKS[options.theme];
  let night = options.theme === "dark";
  let clock = 99; // seconds since they set off
  let marking = false;
  let landed = true; // the best page is in its place, and they've been told
  let trip = 1.5;
  let hover = -1;
  let first = -1;
  let shown: Answer | null = null;
  const MARK_S = 0.8;

  const send = (to: Spot[], whirl: number, seconds: number) => {
    trip = seconds;
    clock = 0;
    landed = false;
    sheets.forEach((s, i) => {
      s.from = { ...s.now };
      s.to = to[i];
      s.whirl = whirl;
      s.wait = beat(i, 5) * 0.28;
      s.mark = 0;
    });
  };

  const settleAt = (answer: Answer) => {
    const order = answer.found.map((f) => f.page);
    const to: Spot[] = [];
    const rest = [...order.slice(3), ...PAGES.keys()].filter((p, i, all) => all.indexOf(p) === i && !order.slice(0, 3).includes(p));
    order.slice(0, 3).forEach((p, k) => (to[p] = k === 0 ? FIRST : beside(k === 1 ? 1 : -1)));
    // Nothing found: they all go back, and hang their heads.
    rest.forEach((p, i) => {
      to[p] = waits(i, rest.length, answer.found.length ? (order.includes(p) ? 0.3 : 0.5) : 0.42);
      if (!answer.found.length) to[p] = { ...to[p], pitch: 0.42, bend: 0.5, y: to[p].y - 0.1 };
    });
    return to;
  };

  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const move = (dt: number) => {
    let busy = false;
    clock += dt;
    sheets.forEach((s, i) => {
      const t = clamp01((clock - s.wait) / (trip - 0.28));
      const k = ease(t);
      if (t < 1) busy = true;
      if (!landed && (first < 0 ? clock > trip * 0.7 : i === first && t > 0.8)) {
        landed = true;
        options.onLand();
      }
      const { from: a, to: b } = s;
      for (const key of ["x", "y", "z", "yaw", "pitch", "roll", "size", "dim", "bend"] as const) s.now[key] = a[key] + (b[key] - a[key]) * k;
      const air = 4 * k * (1 - k);
      if (s.whirl && t > 0 && t < 1) {
        // Round the middle of the room on the way, one full turn.
        const turn = Math.PI * 2 * k * s.whirl;
        const r = air * (1.9 + beat(i, 8) * 0.9);
        s.now.x += Math.sin(turn + i * 0.37) * r;
        s.now.z += Math.cos(turn + i * 0.37) * r * 0.55 - air * 0.9;
        s.now.y += air * (beat(i, 9) * 1.5 - 0.25);
        s.now.yaw += turn;
        s.now.dim *= 1 - air;
        s.now.size += (0.92 - s.now.size) * air * 0.7;
      } else if (t > 0 && t < 1) {
        s.now.y += air * (0.5 + beat(i, 9) * 0.9);
        s.now.z += air * 0.5;
      }
      s.wave = air;
      const up = i === hover && i !== first ? 1 : 0;
      if (Math.abs(up - s.lift) > 0.004) {
        s.lift += (up - s.lift) * (1 - Math.exp(-13 * dt));
        busy = true;
      } else s.lift = up;
      if (s.lift) {
        s.now.y += s.lift * 0.2;
        s.now.z += s.lift * 0.45;
        s.now.dim *= 1 - s.lift;
      }
      const goal = marking && marks.has(i) ? 1.06 : 0;
      if (clock > trip * 0.8 && s.mark < goal) {
        s.mark = Math.min(goal, s.mark + dt / MARK_S);
        busy = true;
      }
    });
    return busy;
  };

  // ---- the view ----

  const FOV = 0.5;
  let see: Mat4 = new Float32Array(16);
  let lean = { x: 0, y: 0, toX: 0, toY: 0 };
  const view = () => {
    const w = canvas.width / Math.max(1, canvas.height);
    const far = Math.max(8.1, 13.6 / w);
    const eye: Vec3 = [lean.x * 1.5, 1.35 - lean.y * 0.7, 2.35 + far * 0.8];
    see = multiply(perspective(FOV, w, 1, 40), lookAt(eye, [lean.x * 0.1, 0.5, 0.6]));
  };
  const sun = unit([-0.5, 1.0, 0.95]);
  const light = multiply(ortho(6.4, 1, 40), lookAt([sun[0] * 18, sun[1] * 18, sun[2] * 18], [0, 0, 0]));
  const tint = (v: string) => ink(v);

  const draw = () => {
    view();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    const stands = sheets.map((s) => stand(s.now));
    const bend = (at: (n: string) => WebGLUniformLocation | null, i: number) => gl.uniform3f(at("uBend"), sheets[i].now.bend, sheets[i].wave * 1.6, clock * 9 + i);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.frame);
    gl.viewport(0, 0, shadow.size, shadow.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(dark.program);
    gl.uniformMatrix4fv(dark.at("uLight"), false, light);
    gl.bindVertexArray(sheet);
    stands.forEach((m, i) => {
      gl.uniformMatrix4fv(dark.at("uStand"), false, m);
      bend(dark.at, i);
      gl.drawArrays(gl.TRIANGLES, 0, grid.length / 2);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow.map);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, prints);

    gl.useProgram(floor.program);
    gl.depthMask(false);
    gl.uniformMatrix4fv(floor.at("uSee"), false, see);
    gl.uniformMatrix4fv(floor.at("uLight"), false, light);
    gl.uniform1i(floor.at("uShadow"), 0);
    gl.uniform1f(floor.at("uTexel"), 1.6 / shadow.size);
    gl.uniform3fv(floor.at("uGlow"), look.glow);
    gl.uniform1f(floor.at("uDeep"), look.deep);
    gl.bindVertexArray(ground);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthMask(true);

    gl.useProgram(paper.program);
    gl.uniformMatrix4fv(paper.at("uSee"), false, see);
    gl.uniformMatrix4fv(paper.at("uLight"), false, light);
    gl.uniform1i(paper.at("uShadow"), 0);
    gl.uniform1i(paper.at("uPrint"), 1);
    gl.uniform1f(paper.at("uTexel"), 1.4 / shadow.size);
    gl.uniform1f(paper.at("uNight"), night ? 1 : 0);
    gl.uniform3fv(paper.at("uSun"), sun);
    gl.uniform3fv(paper.at("uPaper"), tint(look.paper));
    gl.uniform3fv(paper.at("uText"), tint(look.text));
    gl.uniform3fv(paper.at("uAccent"), tint(look.accent));
    gl.uniform3fv(paper.at("uTagline"), tint(look.tagline));
    gl.uniform3fv(paper.at("uShadeInk"), tint(look.shade));
    const pass = clamp01((clock - trip * 0.45) / 0.7);
    gl.uniform3f(paper.at("uSweep"), -4.5 + pass * 9, marking && pass > 0 && pass < 1 ? 1 : 0, 0);
    gl.bindVertexArray(sheet);
    stands.forEach((m, i) => {
      const s = sheets[i];
      gl.uniformMatrix4fv(paper.at("uStand"), false, m);
      bend(paper.at, i);
      gl.uniform1f(paper.at("uPage"), i);
      gl.uniform1f(paper.at("uMark"), s.mark);
      gl.uniform1f(paper.at("uDim"), s.now.dim);
      gl.uniform1f(paper.at("uHover"), s.lift);
      gl.drawArrays(gl.TRIANGLES, 0, grid.length / 2);
    });
    gl.bindVertexArray(null);
    if (hover >= 0 && hover !== first) {
      const p = project(multiply(see, stands[hover]), [0, H / 2 + 0.08, 0]);
      options.onHover({ page: hover, x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 });
    } else options.onHover(null);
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
    let busy = false;
    if (options.still()) {
      for (let k = 0; k < 90; k++) move(0.05);
      lean = { x: 0, y: 0, toX: 0, toY: 0 };
    } else {
      busy = move(dt);
      const k = 1 - Math.exp(-6 * dt);
      const far = Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y);
      if (far > 0.003) {
        lean.x += (lean.toX - lean.x) * k;
        lean.y += (lean.toY - lean.y) * k;
        busy = true;
      }
      const pass = (clock - trip * 0.45) / 0.7;
      if (marking && pass < 1) busy = true;
    }
    draw();
    if (busy) wake();
    else before = 0;
  };
  const wake = () => {
    if (!frame && !over && canvas.width > 1) frame = requestAnimationFrame(tick);
  };

  // ---- the visitor ----

  const under = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
  };
  /** The nearest page there, or -1. */
  const pageAt = ({ x, y }: { x: number; y: number }) => {
    let best = -1;
    let near = Infinity;
    sheets.forEach((s, i) => {
      const m = multiply(see, stand(s.now));
      const p = [[-W, -H], [W, -H], [W, H], [-W, H]].map(([a, b]) => project(m, [a / 2, b / 2, 0]));
      const side = p.map((a, k) => {
        const b = p[(k + 1) % 4];
        return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0;
      });
      if (side.every((v) => v === side[0]) && p[0].w < near) {
        near = p[0].w;
        best = i;
      }
    });
    return best;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || options.still()) return;
    const at = under(e);
    lean.toX = at.x;
    lean.toY = -at.y;
    const p = clock > trip ? pageAt(at) : -1;
    hover = p;
    canvas.style.cursor = p >= 0 && p !== first ? "pointer" : "";
    wake();
  };
  const onLeave = () => {
    lean.toX = lean.toY = 0;
    hover = -1;
    wake();
  };
  const onClick = (e: MouseEvent) => {
    const p = pageAt(under(e as PointerEvent));
    if (p >= 0 && p !== first) {
      hover = -1;
      options.onPick(p);
    }
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("click", onClick);

  const size = () => {
    const ratio = sharpness(canvas);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (!w || (canvas.width === w && canvas.height === h)) return;
    canvas.width = w;
    canvas.height = h;
    draw();
    wake();
  };
  const watch = new ResizeObserver(size);
  watch.observe(canvas);
  size();

  let here = false;
  const play = (whirl: number, seconds: number) => {
    if (!shown) return;
    const best = shown.found.slice(0, 3);
    [...marks].forEach((p) => !best.some((f) => f.page === p) && load(p));
    marks.clear();
    best.forEach((f) => {
      load(f.page, f.passage, shown!.looked);
      marks.add(f.page);
    });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    first = best[0]?.page ?? -1;
    marking = best.length > 0;
    send(settleAt(shown), whirl, seconds);
    wake();
  };
  return {
    // Dealt from the deck.
    arrive: () => {
      here = true;
      play(0, 1.7);
    },
    show: (answer) => {
      shown = answer;
      if (here) play(1, 1.9);
    },
    theme: (theme) => {
      look = LOOKS[theme];
      night = theme === "dark";
      wake();
    },
    dispose: () => {
      over = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
};
