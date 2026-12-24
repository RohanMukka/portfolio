// What makes Runner's materials look like cloth and not clay: the places
// light can't get into are darker (scripts/runner/shade.mjs worked them out),
// his edges catch the light behind him, and sleeves and trousers crease
// where they bend.

import { Color, MeshPhysicalMaterial, Vector3 } from "three";
import type { Theme } from "../lib/theme";

/** The joints whose cloth bunches up, where they are in the model. */
const JOINTS: [string, [number, number, number]][] = [
  ["farmL", [0.4, 1.13, -0.01]],
  ["farmR", [-0.4, 1.13, -0.01]],
  ["shinL", [0.135, 0.47, 0.025]],
  ["shinR", [-0.135, 0.47, 0.025]],
];
const EDGE: Record<Theme, { cool: string; warm: string; much: number }> = {
  dark: { cool: "#7fa2ff", warm: "#ffa766", much: 0.85 },
  light: { cool: "#b9ccff", warm: "#ffd2a8", much: 0.4 },
};

export const makeCloth = () => {
  const shared = {
    uBend: { value: JOINTS.map(() => 0) },
    uJoint: { value: JOINTS.map(([, at]) => new Vector3(...at)) },
    uCool: { value: new Color() },
    uWarm: { value: new Color() },
  };
  return {
    /** The bone below each joint, for `bend`. */
    joints: JOINTS.map(([bone]) => bone),
    /** How far a joint is bent, 0 straight to 1. */
    bend: (joint: number, much: number) => {
      shared.uBend.value[joint] = much;
    },
    theme: (name: Theme) => {
      const { cool, warm, much } = EDGE[name];
      shared.uCool.value.set(cool).multiplyScalar(much);
      shared.uWarm.value.set(warm).multiplyScalar(much);
    },
    /** `creases`: how deep they are in this one, 0 for none. */
    dress: (material: MeshPhysicalMaterial, creases: number) => {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared, { uCreases: { value: creases } });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float shade;\nvarying float vShade;\nvarying vec3 vMade;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShade = shade;\nvMade = position;");
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
varying float vShade;
varying vec3 vMade;
uniform float uCreases;
uniform float uBend[4];
uniform vec3 uJoint[4];
uniform vec3 uCool;
uniform vec3 uWarm;
float crease(vec3 p) {
  // Slow folds over all of it, and rings round a bent joint.
  float slack = sin(p.y * 34.0 + sin(p.x * 17.0 + p.z * 11.0) * 1.6) * sin(p.x * 13.0 - p.z * 19.0 + p.y * 7.0);
  float h = slack * 0.0035;
  for (int i = 0; i < 4; i++) {
    vec3 d = p - uJoint[i];
    float near = exp(-dot(d, d) * 55.0);
    h += near * (0.25 + uBend[i]) * 0.0085 * sin((d.y + abs(d.x) * (i < 2 ? -0.8 : 0.0)) * 78.0 + sin(d.z * 24.0 + d.x * 15.0 + d.y * 31.0) * 1.9);
  }
  return h * uCreases;
}`,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
if (uCreases > 0.0) {
  vec3 dx = dFdx(-vViewPosition);
  vec3 dy = dFdy(-vViewPosition);
  float h = crease(vMade);
  vec3 r1 = cross(dy, normal);
  vec3 r2 = cross(normal, dx);
  float det = dot(dx, r1);
  vec3 slope = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - slope);
}`,
          )
          .replace(
            "#include <aomap_fragment>",
            `#include <aomap_fragment>
// Light that gets in there has bounced off the same colour, so it darkens
// towards that and not to grey.
vec3 open = pow(vec3(clamp(vShade * 1.2, 0.0, 1.0)), 2.6 - 1.4 * diffuseColor.rgb);
reflectedLight.indirectDiffuse *= open;
reflectedLight.directDiffuse *= mix(vec3(1.0), open, 0.8);
reflectedLight.indirectSpecular *= open;`,
          )
          .replace(
            "#include <opaque_fragment>",
            `// Off the shape itself: the creases would tear the bright edge into bits.
vec3 smoothly = nonPerturbedNormal;
float edge = 0.8 * smoothstep(0.35, 1.0, 1.0 - clamp(dot(smoothly, normalize(vViewPosition)), 0.0, 1.0)) * vShade;
outgoingLight += edge * (uCool * smoothstep(0.1, -0.7, smoothly.x - smoothly.y * 0.4) + uWarm * smoothstep(0.25, 0.9, smoothly.x + smoothly.y * 0.2));
#include <opaque_fragment>`,
          );
      };
    },
  };
};
