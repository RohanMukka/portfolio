// The little that the 3D pieces in the projects' boxes need of WebGL2, by
// hand: a few matrices, meshes drawn many times over, and one light with
// shadows. Loaded only when a box with 3D in it comes near.

export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

// ---- matrices, by columns ----

export const multiply = (a: Mat4, b: Mat4): Mat4 => {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
};
export const perspective = (fov: number, aspect: number, near: number, far: number): Mat4 => {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
};
export const ortho = (half: number, near: number, far: number): Mat4 =>
  new Float32Array([1 / half, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, 2 / (near - far), 0, 0, 0, (far + near) / (near - far), 1]);
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const lookAt = (eye: Vec3, at: Vec3, up: Vec3 = [0, 1, 0]): Mat4 => {
  const z = unit(sub(eye, at));
  const x = unit(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
};
/** A point through a matrix, divided by its depth: -1 to 1 across the canvas. */
export const project = (m: Mat4, [x, y, z]: Vec3) => {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return { x: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, y: (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w };
};

/** "#1d3fbf" as light, not as the screen's numbers. */
export const ink = (hex: string): Vec3 => {
  const n = parseInt(hex.trim().slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2) as Vec3;
};

// ---- shapes ----

/** Corners of triangles: position, normal, colour, glow. */
export const STRIDE = 10;
export class Shape {
  data: number[] = [];
  tri(a: Vec3, b: Vec3, c: Vec3, colour: Vec3, glow = 0, normals?: [Vec3, Vec3, Vec3]) {
    const flat = normals ? null : unit(cross(sub(b, a), sub(c, a)));
    [a, b, c].forEach((p, i) => this.data.push(...p, ...(flat ?? normals![i]), ...colour, glow));
  }
  /** Corners in turn, anticlockwise from outside. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, colour: Vec3, glow = 0) {
    this.tri(a, b, c, colour, glow);
    this.tri(a, c, d, colour, glow);
  }
  /** A box about `at`, turned `yaw` about its own upright. */
  box(at: Vec3, size: Vec3, colour: Vec3, yaw = 0, glow = 0) {
    const [w, h, d] = size.map((v) => v / 2);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const p = (x: number, y: number, z: number): Vec3 => [at[0] + x * w * c + z * d * s, at[1] + y * h, at[2] - x * w * s + z * d * c];
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), colour, glow);
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), colour, glow);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), colour, glow);
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), colour, glow);
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), colour, glow);
    return this;
  }
  /** Turned from a line of [radius, height], smooth, about the upright. */
  turned(line: [number, number][], sides: number, colour: Vec3, glow = 0) {
    const n = line.map((_, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    });
    const at = (i: number, k: number): [Vec3, Vec3] => {
      const t = (k / sides) * Math.PI * 2;
      return [
        [line[i][0] * Math.cos(t), line[i][1], line[i][0] * Math.sin(t)],
        [n[i][0] * Math.cos(t), n[i][1], n[i][0] * Math.sin(t)],
      ];
    };
    for (let i = 0; i < line.length - 1; i++)
      for (let k = 0; k < sides; k++) {
        const [a, na] = at(i, k);
        const [b, nb] = at(i, k + 1);
        const [c, nc] = at(i + 1, k + 1);
        const [d, nd] = at(i + 1, k);
        this.tri(a, c, b, colour, glow, [na, nc, nb]);
        this.tri(a, d, c, colour, glow, [na, nd, nc]);
      }
    return this;
  }
}

// ---- drawing ----

/** Canvas pixels to a CSS pixel. Twice over on an ordinary screen: at one dot
    a pixel small print is mush and thin edges are stairs. */
export const sharpness = (canvas: HTMLCanvasElement) => {
  const screen = window.devicePixelRatio || 1;
  return (screen < 1.75 ? screen * 2 : Math.min(3, screen)) * ((canvas as { currentCSSZoom?: number }).currentCSSZoom ?? 1);
};

export type GL = WebGL2RenderingContext;

export const compile = (gl: GL, vertex: string, fragment: string) => {
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
    gl.compileShader(shader);
    if (import.meta.env.DEV && !gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "the 3D could not start");
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };
  return { program, at };
};

/** Per copy: where it stands, its turn, its size (x, y, z), how far it leans,
    then colour and glow. */
export const COPY = 12;

export type Mesh = { vao: WebGLVertexArrayObject; corners: number; copies: number; buffer: WebGLBuffer | null; room: number };

/** Without `copies` it's drawn once, where it was made. */
export const makeMesh = (gl: GL, shape: Shape, copies = 0): Mesh => {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape.data), gl.STATIC_DRAW);
  const lay = (at: number, size: number, stride: number, offset: number, each = 0) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(at, each);
  };
  lay(0, 3, STRIDE, 0);
  lay(1, 3, STRIDE, 3);
  lay(2, 4, STRIDE, 6);
  let buffer: WebGLBuffer | null = null;
  if (copies) {
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, copies * COPY * 4, gl.DYNAMIC_DRAW);
    lay(3, 4, COPY, 0, 1);
    lay(4, 4, COPY, 4, 1);
    lay(5, 4, COPY, 8, 1);
  }
  gl.bindVertexArray(null);
  return { vao, corners: shape.data.length / STRIDE, copies: 0, buffer, room: copies };
};
export const setCopies = (gl: GL, mesh: Mesh, data: Float32Array, count: number) => {
  mesh.copies = count;
  if (!count) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * COPY);
};
export const drawMesh = (gl: GL, mesh: Mesh) => {
  gl.bindVertexArray(mesh.vao);
  if (!mesh.buffer) {
    // One copy, as it was made.
    gl.vertexAttrib4f(3, 0, 0, 0, 0);
    gl.vertexAttrib4f(4, 1, 1, 1, 0);
    gl.vertexAttrib4f(5, 1, 1, 1, 0);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.corners);
  } else if (mesh.copies) gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.corners, mesh.copies);
};

/** What the light sees, for shadows. */
export const makeShadow = (gl: GL, size: number) => {
  const map = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const frame = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  gl.drawBuffers([gl.NONE]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { map, frame, size };
};

/** The corners of every mesh, turned and set down where its copy stands. */
export const STAND = `
layout(location=0) in vec3 aAt; layout(location=1) in vec3 aNormal; layout(location=2) in vec4 aInk;
layout(location=3) in vec4 aSpot; layout(location=4) in vec4 aSize; layout(location=5) in vec4 aTint;
vec3 turned(vec3 p){ float l=aSize.w; p=vec3(p.x, p.y*cos(l)-p.z*sin(l), p.y*sin(l)+p.z*cos(l)); float c=cos(aSpot.w), s=sin(aSpot.w); return vec3(p.x*c+p.z*s, p.y, -p.x*s+p.z*c); }
vec3 stood(){ return turned(aAt*aSize.xyz)+aSpot.xyz; }
`;
/** How lit a point is, 0 to 1, with soft edges. */
export const SHADE = `
uniform highp sampler2DShadow uShadow; uniform float uTexel;
float lit(vec4 at, float facing){ vec3 p=at.xyz/at.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.; p.z-=.0012+.002*(1.-facing); float s=0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) s+=texture(uShadow, vec3(p.xy+vec2(x,y)*uTexel*1.2, p.z)); return s/9.; }
`;
