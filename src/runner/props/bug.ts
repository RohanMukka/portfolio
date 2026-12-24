import * as THREE from "three";

/** A small round bug. t: its own time in seconds, for the legs and wings;
    negative once it's lying still. */
export const make = () => {
  const object = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: "#8be04e", emissive: "#2f6b12", roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: "#1b1c33" });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 12), green);
  body.scale.set(1, 0.72, 1.25);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), dark);
  head.position.z = 0.1;
  object.add(body, head);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    eye.position.set(s * 0.028, 0.028, 0.125);
    object.add(eye);
  }
  const legs = [-1, 1].flatMap((side) =>
    [-0.05, 0, 0.05].map((z, i) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), dark);
      leg.position.set(side * 0.085, -0.03, z);
      leg.userData = { side, i };
      object.add(leg);
      return leg;
    }),
  );
  const wings = [-1, 1].map((side) => {
    const shape = new THREE.SphereGeometry(0.07, 12, 8);
    shape.scale(1, 0.08, 0.6);
    shape.translate(side * 0.07, 0, 0);
    const wing = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: "#d8ecff" }));
    wing.position.set(side * 0.02, 0.05, -0.02);
    object.add(wing);
    return wing;
  });
  return {
    object,
    update: (t: number) => {
      const live = t >= 0;
      legs.forEach((leg) => {
        leg.rotation.z = leg.userData.side * (0.9 + (live ? 0.35 * Math.sin(t * 40 + leg.userData.i * 2) : 0.5));
      });
      wings.forEach((wing, i) => (wing.rotation.z = (i ? 1 : -1) * (live ? 0.5 + 0.7 * Math.sin(t * 70) : -0.1)));
    },
  };
};
