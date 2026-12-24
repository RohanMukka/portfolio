import * as THREE from "three";

const COUNT = 26;
const HIGH = 3.4;
const random = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// When the umbrella over him is open, and when the rain stops (seconds).
export const OPENS = 1.15;
export const STOPS = 3.1;
const ROOF = 2.45;
const WIDE = 0.62;
const HEAD = 1.9;

// ReviewGuard's reviews, spilling over the edge of their box: square drops,
// blue for genuine and orange for fake, that fall and bounce off his head,
// then off his umbrella. The origin is the ground at his feet.
/** t: seconds since the rain began; none are left after STOPS + 1.2. */
export const make = () => {
  const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), new THREE.MeshBasicMaterial(), COUNT);
  drops.frustumCulled = false;
  const blue = new THREE.Color("#4a7dff");
  const orange = new THREE.Color("#ff8a3c");
  for (let i = 0; i < COUNT; i++) drops.setColorAt(i, random(i, 4) < 0.3 ? orange : blue);
  const at = new THREE.Object3D();
  return {
    object: drops,
    update: (t: number) => {
      const [roof, wide] = t > OPENS ? [ROOF, WIDE] : [HEAD, 0.22];
      for (let i = 0; i < COUNT; i++) {
        const every = 0.9 + random(i, 1) * 0.4;
        const began = random(i, 2) * every;
        const turn = Math.floor((t - began) / every);
        const s = ((t - began) / every - turn) * every;
        const x = (random(i + turn * 31, 3) - 0.5) * 1.5;
        const shown = t > began && began + turn * every < STOPS;
        const under = Math.abs(x) < wide ? roof - 0.25 * (x / (wide)) ** 2 : 0;
        const hits = (HIGH - under) / 4.6;
        let [px, py] = [x, HIGH - 4.6 * s];
        if (s > hits) {
          const b = s - hits;
          px = x + (Math.sign(x) || 1) * b * 1.1;
          py = under + 1.5 * b - 6 * b * b;
        }
        at.position.set(px, Math.max(0, py), 0.1);
        at.rotation.set(0, 0, s > hits ? (s - hits) * 9 : 0);
        at.scale.setScalar(shown && py > -0.05 ? 1 : 0.0001);
        at.updateMatrix();
        drops.setMatrixAt(i, at.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
};
