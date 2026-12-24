import * as THREE from "three";

/** A loose brick. t: seconds from when it hits his hat, below 0 on its way
    down. The origin is the ground at his feet. */
export const make = () => {
  const object = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: "#c8623a", roughness: 0.85 }));
  return {
    object,
    update: (t: number) => {
      object.visible = t > -0.35 && t < 0.6;
      if (t < 0) object.position.set(0, 2.05 + 6 * -t, 0);
      else object.position.set(-1.1 * t, Math.max(0.08, 2.05 + 1.6 * t - 8 * t * t), 0.25);
      object.rotation.set(0, 0.3, t < 0 ? t * 5 : t * 11);
    },
  };
};
