import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  NoToneMapping,
  NormalBlending,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Object3D,
} from "three";
import type { Theme } from "../lib/theme";
import { LG } from "../lib/breakpoints";
import { motionPaused, onMotionPaused } from "../lib/motion";
import { createClock, type ClockStep } from "./clock";
import { BACKDROP } from "./glsl";
import { createParticles } from "./particles";
import { createLens } from "./post";
import { sampleName } from "./name";
import { CORNER_COUNT, NODE_COUNT, SAFE_ZONES, type Frame, type Piece } from "./piece";
import { ball, emitStageLabels, footholds, onStageWake, stageState, stageStats, settle, TOUR_RUN, type LabelSet, type ScreenPoint, wheel } from "./store";
import { CHAPTERS, createTimeline, type TimelineReading } from "./timeline";
import { cameraAt, FLOOR_Y, PLACE_COUNT, placePositions, placeRotations, VIEW_DISTANCE } from "./world";

// The page's 3D stage: one fixed canvas behind every section. A backdrop of
// soft glows and a faint dot grid, a drift of dust at many depths that
// parallaxes as the page scrolls, and the centrepiece, tens of thousands of
// points that take a new shape for each chapter of the page (particles.ts).

export type Stage = {
  setTheme: (theme: Theme) => void;
  setPointer: (ndc: { x: number; y: number } | null) => void;
  setPress: (down: boolean) => void;
  resize: (width: number, height: number) => void;
  start: () => void;
  stop: () => void;
  dispose: () => void;
  /** Settles once a frame has actually been drawn, so the canvas can fade in with something on it. */
  firstFrame: Promise<void>;
};

const THEMES = {
  dark: {
    bg: "#0a0a0d",
    glows: [["#1e3a8a", 0.24], ["#312e81", 0.2], ["#5b21b6", 0.06]] as const,
    dots: "#94a3b8",
    dotAlpha: 0.15,
    dust: "#a5b4fc",
    dustAlpha: 0.55,
  },
  light: {
    bg: "#f4f1ea",
    glows: [["#ffffff", 0.6], ["#eadfcd", 0.55], ["#c45c26", 0.07]] as const,
    dots: "#003399",
    dotAlpha: 0.16,
    dust: "#003399",
    dustAlpha: 0.35,
  },
};

const FOV = 40;
const INTRO_MS = 2200;
const WORLD_UP = new Vector3(0, 1, 0);

const backdropVertex = /* glsl */ `
  varying vec3 vDir;
  varying vec2 vNdc;
  void main() {
    // Direction of the camera ray through this corner, in world space.
    vec4 view = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
    vDir = (inverse(viewMatrix) * vec4(view.xyz / view.w, 0.0)).xyz;
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const backdropFragment = /* glsl */ `
  varying vec3 vDir;
  varying vec2 vNdc;
  ${BACKDROP}
  void main() {
    gl_FragColor = vec4(backdrop(vNdc, cameraPosition, normalize(vDir)), 1.0);
    #include <colorspace_fragment>
  }
`;

// Dust hangs in a wide tube along the whole flight path (and a little past
// both ends), drifting slowly, so flying between places means flying
// through it.
const dustVertex = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uPlaces[${PLACE_COUNT}];
  uniform float uTime;
  uniform float uTanHalf;
  uniform float uViewH;
  uniform float uPixel;
  varying float vAlpha;
  void main() {
    float u = aSeed.z * ${(PLACE_COUNT + 0.6).toFixed(1)} - 0.8;
    int i = int(clamp(floor(u), 0.0, ${(PLACE_COUNT - 2).toFixed(1)}));
    vec3 centre = mix(uPlaces[i], uPlaces[i + 1], u - float(i));
    vec3 pos = centre + vec3((aSeed.x - 0.5) * 34.0, (aSeed.y - 0.5) * 20.0, 0.0);
    pos += vec3(cos(uTime * 0.15 + aSeed.w * 20.0), sin(uTime * 0.2 + aSeed.w * 30.0), 0.0) * 0.4;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float dist = -mv.z;
    gl_Position = projectionMatrix * mv;
    // Motes right by the lens fade out: as big soft discs they read as
    // smudges on the page.
    float near = smoothstep(5.0, 3.0, dist);
    float size = 0.025 * uViewH / (2.0 * uTanHalf * max(dist, 0.5));
    gl_PointSize = dist < 0.3 ? 0.0 : min(size, 12.0 * uPixel);
    // Twinkle, and fade into the distance.
    vAlpha = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.6 + aSeed.w) + aSeed.x * 40.0), 3.0))
      * exp(-max(dist - 10.0, 0.0) * 0.03) * (1.0 - near);
  }
`;

const dustFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vAlpha;
  void main() {
    float soft = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uColor, soft * vAlpha * uAlpha);
    #include <colorspace_fragment>
  }
`;

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

// GPU time per frame, for X-Ray, where the browser exposes WebGL timer
// queries (many don't, for privacy; then it's null and X-Ray says so). One
// query at a time: a frame is timed only once the last result is read.
const createGpuTimer = (gl: WebGLRenderingContext | WebGL2RenderingContext) => {
  if (!("createQuery" in gl)) return null;
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!ext) return null;
  let running: WebGLQuery | null = null;
  let pending: WebGLQuery | null = null;
  return {
    begin: () => {
      if (pending) return;
      running = gl.createQuery();
      if (running) gl.beginQuery(ext.TIME_ELAPSED_EXT, running);
    },
    end: () => {
      if (!running) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending = running;
      running = null;
    },
    poll: (): number | null => {
      if (!pending || !gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) return null;
      const nanoseconds = gl.getQueryParameter(pending, gl.QUERY_RESULT) as number;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      gl.deleteQuery(pending);
      pending = null;
      return disjoint ? null : nanoseconds / 1e6;
    },
  };
};

// Settles once the stage's shaders are compiled and it can draw without
// stalling. The intro waits on it (HeroIntro.tsx), capped like its other tasks.
let markReady = () => {};
export const stageReady = new Promise<void>((resolve) => {
  markReady = resolve;
});

export const createStage = (
  canvas: HTMLCanvasElement,
  opts: { theme: Theme; mobile: boolean },
): Stage => {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping; // keep page colours exact
  // Draw calls are counted per frame (X-Ray), across the lens's passes.
  renderer.info.autoReset = false;
  const gpuTimer = createGpuTimer(renderer.getContext());
  stageStats.gpuTimers = !!gpuTimer;

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 400);
  const tanHalf = Math.tan(((FOV / 2) * Math.PI) / 180);

  let theme = opts.theme;

  // Backdrop
  const backdropUniforms = {
    uBg: { value: new Color() },
    uGlow: { value: [new Color(), new Color(), new Color()] },
    uGlowAlpha: { value: [0, 0, 0] },
    uDotColor: { value: new Color() },
    uDotAlpha: { value: 0 },
    uDrift: { value: new Vector2() },
    uFloorY: { value: FLOOR_Y },
    uAspect: { value: 1 },
  };
  const backdropMaterial = new ShaderMaterial({
    uniforms: backdropUniforms,
    vertexShader: backdropVertex,
    fragmentShader: backdropFragment,
    depthTest: false,
    depthWrite: false,
  });
  const backdropGeometry = new PlaneGeometry(2, 2);
  const backdrop = new Mesh(backdropGeometry, backdropMaterial);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -2;
  scene.add(backdrop);

  // Dust
  const DUST = opts.mobile ? 1600 : 4000;
  const dustSeeds = new Float32Array(DUST * 4).map(() => Math.random());
  const dustGeometry = new BufferGeometry();
  dustGeometry.setAttribute("position", new BufferAttribute(new Float32Array(DUST * 3), 3));
  dustGeometry.setAttribute("aSeed", new BufferAttribute(dustSeeds, 4));
  const dustUniforms = {
    uPlaces: { value: placePositions },
    uTime: { value: 0 },
    uTanHalf: { value: tanHalf },
    uViewH: { value: 1 },
    uPixel: { value: renderer.getPixelRatio() },
    uColor: { value: new Color() },
    uAlpha: { value: 0 },
  };
  const dustMaterial = new ShaderMaterial({
    uniforms: dustUniforms,
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const dust = new Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  dust.renderOrder = -1;
  scene.add(dust);

  const applyTheme = (next: Theme) => {
    theme = next;
    const t = THEMES[next];
    backdropUniforms.uBg.value.set(t.bg);
    t.glows.forEach(([c, a], i) => {
      backdropUniforms.uGlow.value[i].set(c);
      backdropUniforms.uGlowAlpha.value[i] = a;
    });
    backdropUniforms.uDotColor.value.set(t.dots);
    backdropUniforms.uDotAlpha.value = t.dotAlpha;
    dustUniforms.uColor.value.set(t.dust);
    dustUniforms.uAlpha.value = t.dustAlpha;
    dustMaterial.blending = next === "dark" ? AdditiveBlending : NormalBlending;
    dustMaterial.needsUpdate = true;
    piece.setTheme(next);
    lens.setTheme(next);
  };

  // Centrepiece
  const piece: Piece = createParticles({ mobile: opts.mobile, theme });
  scene.add(piece.object);
  const lens = createLens(renderer, scene, camera, theme);

  // Wakes the stage for anything that changes what it would draw (see
  // clock.ts), once it's running; before that, start() draws the first frame.
  let live = false;
  const wake = (reason: string) => {
    if (!live) return;
    stageStats.reason = reason;
    clock.wake(reason);
  };

  // The hero name, drawn in points once its font is in and again whenever
  // the heading changes size. The page's own heading steps back (index.css,
  // html[data-stage-name]) only once a frame has drawn the name in points
  // (handOffName), so there's never a moment with no name on screen.
  let nameTimer = 0;
  let hasName = false;
  const drawName = () => {
    const name = sampleName(opts.mobile ? 5400 : 12000, frame.halfH);
    piece.setName?.(name);
    hasName = !!name;
    if (!name) delete document.documentElement.dataset.stageName;
    wake("name");
  };
  // Called after each drawn frame. Before the intro opens its plates still
  // cover the hero, so the heading can go at once; if the stage arrived
  // after the intro had begun (a slow connection), the heading waits for the
  // points to finish forming over it, then the two cross-fade.
  const handOffName = () => {
    const root = document.documentElement;
    if (!hasName || "stageName" in root.dataset) return;
    if (frame.intro > 0 && frame.intro < 1) return;
    root.dataset.stageName = "";
  };
  const nameWatch = new ResizeObserver(() => {
    clearTimeout(nameTimer);
    nameTimer = window.setTimeout(drawName, 150);
  });
  document.fonts.ready.then(() => {
    drawName();
    const heading = document.querySelector("[data-hero-name]");
    if (heading) nameWatch.observe(heading);
  });

  // Eased state. The chapters' offsets change when the page's layout does
  // (fonts, a filter, a phone turning), which changes what the stage shows
  // without any scrolling.
  const timeline = createTimeline(() => wake("layout"));
  const reading: TimelineReading = { chapter: 0, progress: CHAPTERS.map(() => 0) };
  const frame: Frame = {
    time: 0,
    chapter: 0,
    progress: CHAPTERS.map(() => 0),
    pointer: { x: 0, y: 0, on: 0, press: 0 },
    spin: 0,
    intro: 0,
    focus: new Array(NODE_COUNT).fill(0),
    halfW: 1,
    halfH: VIEW_DISTANCE * tanHalf,
    aspect: 1,
    mobile: opts.mobile,
    viewH: 1,
    tanHalf,
    ring: { x: 0, y: 0, r: 3, turn: 0 },
    dive: 0,
    focusDist: VIEW_DISTANCE,
    layers: [0, 0, 0, 0],
    safe: Array.from({ length: SAFE_ZONES }, () => ({ x0: 0, y0: 0, x1: 0, y1: 0 })),
    safeCount: 0,
    travel: 0,
    press: footholds.spots.map(() => ({ x: 0, y: 0, by: 0, scatter: 0 })),
    held: 0,
    ball: { roll: 0, dip: 0, squash: 0 },
  };
  const pointerTarget = { x: 0, y: 0, active: false, down: false };
  let width = 1;
  let height = 1;
  let first = true;

  // Contact's heading carries data-ring; the ring follows it as it scrolls.
  let ringEl: Element | null = null;
  const placeRing = () => {
    if (!ringEl || !ringEl.isConnected) ringEl = document.querySelector("[data-ring]");
    if (!ringEl) return;
    const r = ringEl.getBoundingClientRect();
    const toWorld = (2 * frame.halfH) / height;
    frame.ring.x = (r.left + r.width / 2 - width / 2) * toWorld;
    frame.ring.y = -(r.top + r.height / 2 - height / 2) * toWorld;
    frame.ring.r = Math.max(r.width * 0.5 * 1.08, r.height * 1.1) * toWorld;
    frame.ring.turn = wheel.turn;
  };

  // Blocks of the page's text (data-stage-safe) that the swarm fades behind:
  // the ones on screen, in normalised device coordinates. Skipped when inert
  // or nearly transparent.
  const placeSafeZones = () => {
    let n = 0;
    for (const el of document.querySelectorAll<HTMLElement>("[data-stage-safe]")) {
      if (n === SAFE_ZONES) break;
      // One of the pinned projects counts while it's on show, though its
      // links don't work until it's in place (Leads.tsx).
      const shown = el.closest("article")?.style.visibility;
      if (shown === "hidden" || (!shown && el.closest("[inert]")) || parseFloat(el.style.opacity || "1") < 0.3) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.bottom < 0 || r.top > height || r.right < 0 || r.left > width) continue;
      const zone = frame.safe[n++];
      zone.x0 = (r.left / width) * 2 - 1;
      zone.x1 = (r.right / width) * 2 - 1;
      zone.y0 = 1 - (r.bottom / height) * 2;
      zone.y1 = 1 - (r.top / height) * 2;
    }
    frame.safeCount = n;
  };

  const project = new Vector3();
  const screens: Record<LabelSet, ScreenPoint[]> = {
    work: Array.from({ length: NODE_COUNT }, () => ({ x: 0, y: 0 })),
    creds: Array.from({ length: CORNER_COUNT + 1 }, () => ({ x: 0, y: 0 })),
  };
  const shown: Record<LabelSet, boolean> = { work: false, creds: false };

  // Tags on the scene's labelled points, placed on screen for the page.
  const sendLabels = () => {
    for (const group of piece.labels?.(frame) ?? []) {
      const screen = screens[group.set];
      if (group.visible > 0) {
        group.points.forEach((p, i) => {
          project.copy(p).project(camera);
          screen[i].x = (project.x * 0.5 + 0.5) * width;
          screen[i].y = (-project.y * 0.5 + 0.5) * height;
        });
        emitStageLabels(group.set, screen, group.visible * frame.intro);
        shown[group.set] = true;
      } else if (shown[group.set]) {
        emitStageLabels(group.set, screen, 0);
        shown[group.set] = false;
      }
    }
  };

  // Where the footholds on the name have got to on screen (store.ts).
  const placeFootholds = () => {
    const toWorld = (2 * frame.halfH) / height;
    let moved = 0;
    footholds.spots.forEach((spot, i) => {
      const press = frame.press[i];
      press.x = (spot.restX - width / 2) * toWorld;
      press.y = -(spot.restY - height / 2) * toWorld;
      press.by = footholds.on ? spot.press * toWorld : 0;
      press.scatter = footholds.on ? spot.scatter : 0;
      if (!footholds.on) return;
      project.set(press.x, press.y - press.by, 0).project(camera);
      const x = (project.x * 0.5 + 0.5) * width;
      const y = (-project.y * 0.5 + 0.5) * height;
      moved = Math.max(moved, Math.abs(spot.x - x) + Math.abs(spot.y - y));
      spot.x = x;
      spot.y = y;
    });
    if (frame.chapter < 1 && moved > 0.05) footholds.onMove?.();
  };

  // The camera flies the path between places (world.ts) as the chapters
  // change, leans with the pointer across its view, and banks into the
  // turns while it's travelling.
  const eye = new Vector3();
  const target = new Vector3();
  const ahead = new Vector3();
  const aheadTarget = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  // Work's pinned scene: the camera leaves the rest view and flies close to
  // each leading project's node in turn, holding on each. The node sits
  // right of centre, where the project's working piece opens out of it.
  const tourNode = new Vector3();
  const tourEye = new Vector3();
  const tourTarget = new Vector3();
  const tourOffset = new Vector3();
  const placeTour = () => {
    const nodes = piece.nodes?.();
    const stops = stageState.tourStops;
    if (!nodes || stops < 2) return;
    const p = frame.progress[1];
    const weight = Math.max(0, 1 - Math.abs(frame.chapter - 1) * 2) * smooth(0, TOUR_RUN[0], p) * (1 - smooth(TOUR_RUN[1], 1, p));
    if (weight <= 0) return;
    // It goes with the boxes, wherever the page has them (Leads.tsx).
    const at = Math.min(stops - 1, Math.max(0, stageState.tourAt));
    const i = Math.min(stops - 2, Math.floor(at));
    tourNode.lerpVectors(nodes[i], nodes[i + 1], settle(at - i));
    tourTarget.copy(tourNode).add(tourOffset.set(-1.3, 0, 0).applyMatrix3(placeRotations[1]));
    tourEye.copy(tourTarget).add(tourOffset.set(0, 0.3, 4.4).applyMatrix3(placeRotations[1]));
    eye.lerp(tourEye, weight);
    target.lerp(tourTarget, weight);
    frame.focusDist += (eye.distanceTo(tourNode) - frame.focusDist) * weight;
  };

  // Opening a case study: the camera turns to the project's node and flies
  // straight into it, until its glow fills the frame and the page opens out
  // of it (CaseStudy.tsx); closing pulls back out the same way.
  let diveNode = 0;
  const diveEye = new Vector3();
  const placeDive = () => {
    const nodes = piece.nodes?.();
    if (!nodes || frame.dive <= 0.001) return;
    const node = nodes[diveNode];
    diveEye.subVectors(eye, node).normalize().multiplyScalar(0.35).add(node);
    eye.lerp(diveEye, smooth(0, 1, frame.dive));
    target.lerp(node, smooth(0, 0.5, frame.dive));
    frame.focusDist += (eye.distanceTo(node) - frame.focusDist) * frame.dive;
  };

  const placeCamera = () => {
    const { pointer } = frame;
    cameraAt(frame.chapter, eye, target);
    cameraAt(frame.chapter + 0.02, ahead, aheadTarget);
    const sideways = ahead.sub(eye).dot(right.subVectors(target, eye).cross(WORLD_UP).normalize());
    frame.focusDist = VIEW_DISTANCE;
    placeTour();
    placeDive();
    forward.subVectors(target, eye).normalize();
    right.crossVectors(forward, WORLD_UP).normalize();
    up.crossVectors(right, forward);
    eye.addScaledVector(right, pointer.x * 0.35 * pointer.on).addScaledVector(up, pointer.y * 0.22 * pointer.on);
    camera.position.copy(eye);
    camera.up.copy(WORLD_UP);
    camera.lookAt(target);
    const travelling = Math.sin(Math.PI * (frame.chapter % 1));
    camera.rotateZ(Math.max(-0.22, Math.min(0.22, -sideways * 0.35)) * travelling);
  };

  let running = false;
  let markDrawn = () => {};
  const firstFrame = new Promise<void>((resolve) => {
    markDrawn = resolve;
  });
  // The name has all but formed and nothing else has started. Scrolling on
  // before that, it's the first rest between two turns of the wheel, or when
  // the next section's shape is due.
  const REST_MS = 200;
  let restFrom = 0;
  let restAt = -1;
  let markStill = () => {};
  const still = new Promise<void>((resolve) => {
    markStill = resolve;
  });

  // One frame (see clock.ts): eases everything toward where the page and the
  // pointer say it should be, draws, and reports whether anything is still
  // on its way. Eased values move on real time (`dt`); the shapes' own
  // motion (frame.time) runs on the clock's time (`simDt`), which slows to a
  // stop once nothing is happening.
  const step: ClockStep = (dt, simDt, now) => {
    // Nothing to draw while a case study covers the page.
    if (stageState.covered) return null;
    const cpuStart = performance.now();
    frame.time += simDt;

    timeline.read(window.scrollY, height, reading);
    const k = first ? 1 : ease(4.5, dt);
    frame.chapter += (reading.chapter - frame.chapter) * k;
    let changing = Math.abs(reading.chapter - frame.chapter) > 1e-4;
    reading.progress.forEach((p, i) => {
      frame.progress[i] += (p - frame.progress[i]) * (first ? 1 : ease(7, dt));
      changing ||= Math.abs(p - frame.progress[i]) > 1e-4;
    });
    first = false;

    frame.focus.forEach((w, i) => {
      const to = stageState.focus === i ? 1 : 0;
      frame.focus[i] += (to - w) * ease(6, dt);
      changing ||= Math.abs(to - frame.focus[i]) > 1e-3;
    });

    const pointer = frame.pointer;
    const on = pointerTarget.active ? 1 : 0;
    const press = pointerTarget.down ? 1 : 0;
    pointer.x += (pointerTarget.x - pointer.x) * ease(5, dt);
    pointer.y += (pointerTarget.y - pointer.y) * ease(5, dt);
    pointer.on += (on - pointer.on) * ease(3, dt);
    pointer.press += (press - pointer.press) * ease(pointerTarget.down ? 4 : 2, dt);
    // Where the pointer is only shows while it's over the stage.
    const pointerMoving = Math.abs(pointerTarget.x - pointer.x) > 1e-3 || Math.abs(pointerTarget.y - pointer.y) > 1e-3;
    changing ||= (pointer.on > 1e-3 && pointerMoving) || Math.abs(on - pointer.on) > 1e-3 || Math.abs(press - pointer.press) > 1e-3;

    // A spun network coasts on after it's let go, slowing to a stop, then
    // drifts back round to face you, where its tags read best.
    if (stageState.spinning) {
      changing = true;
    } else {
      stageState.spin += stageState.spinSpeed * dt;
      stageState.spinSpeed *= Math.exp(-2.2 * dt);
      if (Math.abs(stageState.spinSpeed) < 0.15) {
        const facing = Math.round(stageState.spin / (2 * Math.PI)) * 2 * Math.PI;
        stageState.spin += (facing - stageState.spin) * ease(0.6, dt);
        changing ||= Math.abs(facing - stageState.spin) > 1e-3;
      } else {
        changing = true;
      }
    }
    frame.spin = stageState.spin;

    // Diving into a node as its case study opens, or pulling back out.
    if (stageState.dive >= 0) diveNode = stageState.dive;
    const diveTo = stageState.dive >= 0 ? 1 : 0;
    frame.dive += (diveTo - frame.dive) * ease(stageState.dive >= 0 ? 2.4 : 3, dt);
    changing ||= Math.abs(diveTo - frame.dive) > 1e-4;
    stageState.chapter = frame.chapter;

    const held = footholds.on ? footholds.held : 0;
    frame.held += (held - frame.held) * ease(6, dt);
    changing ||= Math.abs(held - frame.held) > 1e-3;

    frame.intro = stageState.openedAt ? Math.min(1, (now - stageState.openedAt) / INTRO_MS) : 0;
    changing ||= frame.intro > 0 && frame.intro < 1;
    if (frame.chapter > 3.5) placeRing();
    // Each Skills layer locks into place as its stretch of the scene scrolls
    // by, or goes into the tower's floor just before the floor is there.
    const early = stageState.tower ? 0.05 : 0;
    frame.layers.forEach((_, k) => {
      const at = stageState.layerAt[k];
      frame.layers[k] = smooth(at - early - 0.05, at - early + 0.04, frame.progress[3]);
    });
    frame.travel = Math.sin(Math.PI * (frame.chapter % 1));
    placeSafeZones();

    placeCamera();
    camera.updateMatrixWorld();
    placeFootholds();
    frame.ball.roll = ball.sentRoll = ball.roll;
    frame.ball.dip = (ball.dip * 2 * frame.halfH) / height;
    ball.sentDip = ball.dip;
    frame.ball.squash = ball.squash;
    backdropUniforms.uDrift.value.set(pointer.x * 0.08 * pointer.on, pointer.y * 0.06 * pointer.on);
    dustUniforms.uTime.value = frame.time;

    piece.update(frame);
    renderer.info.reset();
    const gpu = gpuTimer?.poll();
    if (gpu !== undefined && gpu !== null) stageStats.gpuMs = gpu;
    gpuTimer?.begin();
    lens.render(frame.time);
    gpuTimer?.end();
    stageStats.drawCalls = renderer.info.render.calls;
    if (dt > 0) stageStats.timeScale = simDt / dt;
    stageStats.cpuMs[stageStats.frames % stageStats.cpuMs.length] = performance.now() - cpuStart;
    stageStats.frames++;
    markDrawn();
    stageState.drawnAt ||= now;
    if (frame.chapter !== restAt) [restAt, restFrom] = [frame.chapter, now];
    if (frame.chapter < 0.01 ? frame.intro > 0.92 : now - restFrom > REST_MS || frame.chapter > 0.85) markStill();
    handOffName();
    sendLabels();
    adapt(dt);
    return changing;
  };

  // For X-Ray: the lens's passes, and what the stage holds on the GPU (its
  // point attributes plus the lens's buffers).
  const attributeBytes = [piece.object, dust, backdrop].reduce(
    (sum, object) => sum + Object.values((object as Points).geometry.attributes).reduce((n, a) => n + (a.array as ArrayLike<number> & { byteLength: number }).byteLength, 0),
    0,
  );
  const describeLens = () => {
    const { passes, bytes } = lens.describe();
    stageStats.passes = passes;
    stageStats.gpuBytes = attributeBytes + bytes;
  };

  const clock = createClock(step, {
    paused: motionPaused,
    covered: () => stageState.covered,
    onMode: (mode) => {
      stageState.awake = mode !== "asleep" && mode !== "covered";
      // For X-Ray: time in each mode, and the last minute's changes.
      const now = performance.now();
      if (stageStats.modeSince) stageStats.modeMs[stageStats.mode] += now - stageStats.modeSince;
      stageStats.mode = mode;
      stageStats.modeSince = now;
      stageStats.reason = clock.reason;
      stageStats.history.push({ mode, at: now });
      while (stageStats.history.length > 1 && stageStats.history[1].at < now - 60000) stageStats.history.shift();
    },
  });
  const unwatchWake = onStageWake(wake);
  // Pausing motion lets the drift wind down; playing it again picks it up.
  const unwatchMotion = onMotionPaused(() => wake("motion"));

  // If the first couple of seconds after the intro run slow (an integrated
  // GPU on a big screen, say), drop the bloom; if that's still not enough,
  // draw at one pixel per CSS pixel.
  const sampled = { frames: 0, seconds: 0, steps: 0 };
  const adapt = (dt: number) => {
    if (frame.intro < 1 || sampled.steps >= 2) return;
    sampled.frames += 1;
    sampled.seconds += dt;
    if (sampled.frames < 120) return;
    const slow = sampled.seconds / sampled.frames > 1 / 40;
    sampled.frames = 0;
    sampled.seconds = 0;
    sampled.steps = slow ? sampled.steps + 1 : 2;
    if (!slow) return;
    if (sampled.steps === 1) {
      lens.lighten();
      describeLens();
    } else if (renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      lens.setSize(width, height, 1);
      frame.viewH = height;
      dustUniforms.uPixel.value = 1;
      dustUniforms.uViewH.value = height;
    }
  };

  // While developing: the eased state and the clock, a way to step frames by
  // hand when the page is in a hidden tab (where the browser stops
  // animating; pass simDt 0 to hold the shapes still), and a way to set the
  // shapes' own time, so two renders can be compared exactly.
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __stageFrame: frame,
      __stageState: stageState,
      __stageClock: clock,
      __stageNodes: () => piece.nodes?.().map((n) => n.clone().project(camera)),
      __stageStep: (frames = 1, simDt?: number) => {
        for (let i = 0; i < frames; i++) step(0.1, simDt ?? 0.1 * clock.timeScale, performance.now());
      },
      __stageSetTime: (seconds: number) => {
        frame.time = seconds;
      },
    });
  }

  applyTheme(opts.theme);

  // Compile the opening's and the lens's shaders before the first frame, in
  // parallel where the browser allows it. Linked on first render instead,
  // the particles' program held the main thread for over a second. The lens
  // draws the scene into a buffer, and programs differ by target, so the
  // scene compiles against one.
  const buffer = new WebGLRenderTarget(1, 1);
  const compile = (object: Object3D) => {
    renderer.setRenderTarget(buffer);
    const done = renderer.compileAsync(object, camera, scene);
    renderer.setRenderTarget(null);
    return done.catch(() => undefined);
  };
  const compiled = Promise.all([compile(scene), lens.compile().catch(() => undefined)]).then(() => markReady());
  // The rest of the particles' shapes, while the hero opens.
  firstFrame
    .then(() =>
      piece.finish?.(compile, still, (object) => {
        renderer.setRenderTarget(buffer);
        renderer.render(object, camera);
        renderer.setRenderTarget(null);
      }),
    )
    .then(() => {
      buffer.dispose();
      stageState.whole = true;
      wake("shapes");
    });

  return {
    firstFrame,
    setTheme: (next) => {
      applyTheme(next);
      describeLens();
      wake("theme");
    },
    setPointer: (ndc) => {
      pointerTarget.active = !!ndc;
      if (ndc) {
        pointerTarget.x = ndc.x;
        pointerTarget.y = ndc.y;
      }
      wake("pointer");
    },
    setPress: (down) => {
      pointerTarget.down = down;
      wake("press");
    },
    resize: (w, h) => {
      width = Math.max(1, w);
      height = Math.max(1, h);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frame.aspect = width / height;
      // The layout follows the window (phones turning, windows resizing);
      // the point budget set at start doesn't. Below lg the page stacks its
      // text full width, so the shapes move above it, as on phones.
      frame.mobile = width < LG;
      frame.halfW = frame.halfH * frame.aspect;
      frame.viewH = height * renderer.getPixelRatio();
      lens.setSize(width, height, renderer.getPixelRatio());
      describeLens();
      backdropUniforms.uAspect.value = frame.aspect;
      dustUniforms.uViewH.value = frame.viewH;
      wake("resize");
    },
    start: () => {
      if (running) return;
      running = true;
      compiled.then(() => {
        if (!running) return;
        live = true;
        clock.wake("start");
      });
    },
    stop: () => {
      running = false;
      live = false;
      clock.stop();
    },
    dispose: () => {
      running = false;
      live = false;
      clock.stop();
      unwatchWake();
      unwatchMotion();
      timeline.dispose();
      nameWatch.disconnect();
      clearTimeout(nameTimer);
      delete document.documentElement.dataset.stageName;
      stageState.chapter = -1;
      piece.dispose();
      lens.dispose();
      backdropGeometry.dispose();
      backdropMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
