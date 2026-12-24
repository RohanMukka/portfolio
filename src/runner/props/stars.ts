import * as THREE from "three";

/** What goes round a head that has just hit something. t: seconds. Radius 1,
    its middle at the origin. */
export const make = () => {
  const object = new THREE.Group();
  // Ten points round the edge, and a middle that stands out on both sides.
  const points = [0, 0, 0.12, 0, 0, -0.12];
  const faces: number[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.2 : 0.44;
    points.push(Math.sin((i * Math.PI) / 5) * r, Math.cos((i * Math.PI) / 5) * r, 0);
    const [here, next] = [i + 2, ((i + 1) % 10) + 2];
    faces.push(0, next, here, 1, here, next);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setIndex(faces);
  const yellow = new THREE.MeshBasicMaterial({ color: "#ffd23f" });
  const stars = [0, 1, 2].map(() => new THREE.Mesh(shape, yellow));
  object.add(...stars);
  return {
    object,
    update: (t: number) =>
      stars.forEach((star, i) => {
        const a = t * 7 + (i * Math.PI * 2) / 3;
        star.position.set(Math.cos(a), 0.12 * Math.sin(a * 2), Math.sin(a));
        star.rotation.z = t * 4;
      }),
  };
};
