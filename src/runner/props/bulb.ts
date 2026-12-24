import * as THREE from "three";

// The bright idea that isn't: a light bulb over the head.
/** t: 0 → 1 pops up and glows, 1 → 2 flickers, 2 → 3 bursts into bits. */
export const make = () => {
  const object = new THREE.Group();
  const whole = new THREE.Group();
  const light = new THREE.MeshBasicMaterial({ color: "#ffd873" });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), light);
  glass.position.y = 0.17;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.1, 16), light);
  neck.position.y = 0.04;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.09, 12), new THREE.MeshStandardMaterial({ color: "#8b90a8", roughness: 0.35 }));
  cap.position.y = -0.05;
  whole.add(glass, neck, cap);
  const BITS = 14;
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.045, 0.02), new THREE.MeshBasicMaterial({ color: "#ffd873" }), BITS);
  bits.frustumCulled = false;
  object.add(whole, bits);
  const bit = new THREE.Object3D();
  const lit = new THREE.Color("#ffd873");
  const off = new THREE.Color("#4a4f6d");
  return {
    object,
    update: (t: number) => {
      const up = Math.min(1, Math.max(0, t));
      whole.visible = t < 2;
      whole.scale.setScalar(Math.max(0.001, up < 1 ? 1.25 * Math.sin(up * 2.2) : 1));
      light.color.copy(t > 1 && Math.sin(t * 60) + Math.sin(t * 37) > 0.2 ? off : lit);
      const s = Math.min(1, Math.max(0, t - 2));
      bits.visible = t >= 2 && s < 1;
      for (let i = 0; i < BITS; i++) {
        const a = (i / BITS) * Math.PI * 2;
        const far = (0.25 + 0.3 * ((i * 7) % 5) / 5) * (1 - (1 - s) ** 2);
        bit.position.set(Math.cos(a) * far, 0.15 + Math.sin(a) * far - s * s * 0.5, Math.sin(i * 5) * 0.1);
        bit.rotation.set(t * 9 + i, t * 7, i);
        bit.scale.setScalar(Math.max(0.001, 1 - s));
        bit.updateMatrix();
        bits.setMatrixAt(i, bit.matrix);
      }
      bits.instanceMatrix.needsUpdate = true;
    },
  };
};
