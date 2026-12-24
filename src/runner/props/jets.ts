import * as THREE from "three";

// Two flames under the backpack, and the puff when they give out.
const tongue = (r: number, l: number, colour: string, side: THREE.Side) => {
  const shape = new THREE.ConeGeometry(r, l * 0.85, 14, 1, true).rotateX(Math.PI).translate(0, -l * 0.575, 0);
  const round = new THREE.SphereGeometry(r, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, (l * 0.15) / r, 1).translate(0, -l * 0.15, 0);
  const material = new THREE.MeshBasicMaterial({ color: colour, side });
  return new THREE.Group().add(new THREE.Mesh(shape, material), new THREE.Mesh(round, material));
};
/** The outer ones show only their far side, so the inner ones show through. */
const flame = () => new THREE.Group().add(tongue(0.09, 0.56, "#ff7417", THREE.BackSide), tongue(0.06, 0.36, "#ffc24a", THREE.BackSide), tongue(0.034, 0.2, "#ffffff", THREE.FrontSide));

/** t: 0 to 1 is how hard they burn; 1 to 2, the smoke drifting off once they've
    gone out. Attached under the backpack, in the model's units. */
export const make = () => {
  const object = new THREE.Group();
  const flames = [-0.09, 0.09].map((x) => {
    const f = flame();
    f.position.x = x;
    object.add(f);
    return f;
  });
  const grey = new THREE.MeshStandardMaterial({ color: "#8f93a8", roughness: 1 });
  const puffs = Array.from({ length: 6 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 9), grey);
    m.userData = { x: ((i % 3) - 1) * 0.13, y: -0.12 - (i % 2) * 0.12, late: i * 0.05 };
    object.add(m);
    return m;
  });
  let beat = 0;
  return {
    object,
    update: (t: number) => {
      beat++;
      const burn = t <= 1 ? t : 0;
      flames.forEach((f, i) => {
        f.visible = burn > 0.01;
        f.scale.set(0.8 + 0.3 * burn, burn * (0.85 + 0.25 * Math.sin(beat * 1.9 + i * 2)), 1);
      });
      puffs.forEach((m) => {
        const k = Math.min(1, Math.max(0, (t - 1 - m.userData.late) / 0.7));
        m.visible = k > 0 && k < 1;
        m.position.set(m.userData.x * (1 + 1.4 * k), m.userData.y + 0.35 * k, 0);
        m.scale.setScalar(Math.max(0.01, 1.3 * Math.sin(Math.PI * k ** 0.6)));
      });
    },
  };
};
