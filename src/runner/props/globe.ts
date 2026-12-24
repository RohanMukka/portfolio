import * as THREE from "three";

// A small dotted globe to run on. Its dots are the land ones of 900 spread
// evenly over a sphere (from Natural Earth's 110m map), kept as the gaps
// between their numbers in base 36 ("0" and a letter: 36 or more).
const DOTS = 900;
const LAND =
  "73553132122111122121112122311111121133231211311322131121311311213113221311331134131132241441322131421113531422131134132132332344233232332853325268322132858535265826d2652422b2d422b26247284162b262b242526247244452247248724854472cm05eld";

const spot = (lat: number, lon: number, r = 1) => {
  const a = (lat * Math.PI) / 180;
  const o = (lon * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)).multiplyScalar(r);
};

const HYDERABAD = spot(17.4, 78.5);
const NORMAN = spot(35.2, -97.4);
/** The great circle from one to the other. */
const AXIS = new THREE.Vector3().crossVectors(HYDERABAD, NORMAN).normalize();
const FAR = HYDERABAD.angleTo(NORMAN);

/** t: 0 with Hyderabad under his feet, 1 with Norman. Radius 1, its middle at the origin. */
export const make = () => {
  const object = new THREE.Group();
  const world = new THREE.Group();
  object.add(world);
  const sea = new THREE.Mesh(new THREE.SphereGeometry(0.97, 32, 24), new THREE.MeshStandardMaterial({ color: "#1c2a78", roughness: 0.6 }));
  world.add(sea);

  const land: number[] = [];
  for (let i = 0, at = -1; i < LAND.length; i++) {
    at += LAND[i] === "0" ? LAND.charCodeAt(++i) - 12 : parseInt(LAND[i], 36);
    land.push(at);
  }
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 8), new THREE.MeshBasicMaterial({ color: "#a9c4ff" }), land.length);
  const face = new THREE.Object3D();
  land.forEach((at, i) => {
    const lat = (Math.asin(1 - (2 * (at + 0.5)) / DOTS) * 180) / Math.PI;
    face.position.copy(spot(lat, ((at * 137.50776) % 360) - 180, 0.985));
    face.lookAt(face.position.clone().multiplyScalar(2));
    face.updateMatrix();
    dots.setMatrixAt(i, face.matrix);
  });
  world.add(dots);

  // The way there, drawn as he runs it.
  const STEPS = 28;
  const trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff9a4a" }), STEPS);
  for (let i = 0; i < STEPS; i++) {
    face.position.copy(HYDERABAD).applyAxisAngle(AXIS, (FAR * i) / (STEPS - 1));
    face.updateMatrix();
    trail.setMatrixAt(i, face.matrix);
  }
  world.add(trail);
  for (const at of [HYDERABAD, NORMAN]) {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshBasicMaterial({ color: "#ff7417" }));
    pin.position.copy(at);
    world.add(pin);
  }

  // Turned so the way runs over the top, passing under his feet as he runs right.
  const top = new THREE.Vector3();
  const out = new THREE.Vector3();
  const toUs = AXIS.clone().negate();
  const basis = new THREE.Matrix4();
  return {
    object,
    update: (t: number) => {
      const k = Math.min(1, Math.max(0, t));
      top.copy(HYDERABAD).applyAxisAngle(AXIS, FAR * k);
      out.crossVectors(top, AXIS);
      // Across, up and towards us, laid onto x, y and z.
      basis.makeBasis(out.negate(), top, toUs);
      world.quaternion.setFromRotationMatrix(basis).invert();
      trail.count = Math.max(1, Math.round(STEPS * k));
    },
  };
};
