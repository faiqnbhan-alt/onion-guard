import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from './palette';

/**
 * All models are procedural and low-poly. Each is merged down to at most four meshes,
 * one per material, so the whole arena stays cheap to draw.
 */
type Mat = 'body' | 'dark' | 'light' | 'accent';
export interface Model extends THREE.Group { userData: { accent: THREE.MeshStandardMaterial; spin?: THREE.Object3D } }

const shared = {
  body: new THREE.MeshStandardMaterial({ color: C.body, roughness: 0.62, metalness: 0.25, flatShading: true }),
  dark: new THREE.MeshStandardMaterial({ color: C.dark, roughness: 0.8, metalness: 0.2, flatShading: true }),
  light: new THREE.MeshStandardMaterial({ color: C.light, roughness: 0.5, metalness: 0.3, flatShading: true }),
};

class Kit {
  private parts: Record<Mat, THREE.BufferGeometry[]> = { body: [], dark: [], light: [], accent: [] };
  add(m: Mat, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    this.parts[m].push(geo);
    return this;
  }
  box(m: Mat, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) { return this.add(m, new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry); }
  cyl(m: Mat, r1: number, r2: number, h: number, seg: number, x = 0, y = 0, z = 0) { return this.add(m, new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z); }
  done(color: number): Model {
    const g = new THREE.Group() as Model;
    const accent = new THREE.MeshStandardMaterial({ color: 0x0a0f14, emissive: color, emissiveIntensity: 1.5, roughness: 0.4, flatShading: true });
    for (const m of Object.keys(this.parts) as Mat[]) {
      if (!this.parts[m].length) continue;
      const geo = mergeGeometries(this.parts[m]);
      this.parts[m].forEach((x) => x.dispose());
      const mesh = new THREE.Mesh(geo, m === 'accent' ? accent : shared[m]);
      mesh.castShadow = m !== 'accent';
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    g.userData = { accent };
    return g;
  }
}

/** Free a model's own geometry and accent material. Shared materials stay alive. */
export function disposeModel(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const k of Array.isArray(m.material) ? m.material : [m.material]) if (!Object.values(shared).includes(k as THREE.MeshStandardMaterial)) k.dispose();
  });
  o.removeFromParent();
}

function vault() {
  const k = new Kit();
  k.cyl('dark', 1.75, 1.95, 0.35, 8, 0, 0.18);
  k.cyl('body', 1.25, 1.45, 1.9, 8, 0, 1.3);
  k.cyl('light', 1.36, 1.36, 0.16, 8, 0, 0.55).cyl('light', 1.36, 1.3, 0.16, 8, 0, 2.1);
  k.cyl('accent', 1.4, 1.4, 0.09, 8, 0, 1.3);
  k.cyl('dark', 0.85, 1.2, 0.35, 8, 0, 2.4);
  k.add('accent', new THREE.OctahedronGeometry(0.5), 0, 3.15);
  // Vault door with a spoked wheel, facing the viewer.
  k.add('light', new THREE.CylinderGeometry(0.62, 0.62, 0.14, 10), 0, 1.35, 1.3, Math.PI / 2);
  k.add('dark', new THREE.TorusGeometry(0.36, 0.06, 5, 10), 0, 1.35, 1.42);
  for (let i = 0; i < 3; i++) k.add('dark', new THREE.BoxGeometry(0.72, 0.07, 0.07), 0, 1.35, 1.42, 0, 0, (i * Math.PI) / 3);
  const g = k.done(C.core);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 5, 24), g.userData.accent);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 3.15;
  g.add(ring);
  g.userData.spin = ring;
  return g;
}

/** The classic router symbol: a low drum with four arrows on top. */
function router(color: number, tall = false) {
  const k = new Kit();
  const h = tall ? 0.9 : 0.62;
  k.cyl('dark', 1, 1.08, 0.2, 14, 0, 0.1);
  k.cyl('body', 0.92, 0.92, h, 14, 0, 0.2 + h / 2);
  k.cyl('accent', 0.95, 0.95, 0.07, 14, 0, 0.2 + h * 0.5);
  k.cyl('light', 0.84, 0.92, 0.08, 14, 0, 0.24 + h);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const out = i % 2 ? 1 : -1;
    k.add('accent', new THREE.BoxGeometry(0.34, 0.06, 0.1), Math.cos(a) * 0.4, 0.31 + h, -Math.sin(a) * 0.4, 0, a);
    k.add('accent', new THREE.ConeGeometry(0.14, 0.2, 3), Math.cos(a) * (0.4 + out * 0.2), 0.31 + h, -Math.sin(a) * (0.4 + out * 0.2), 0, a, out > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  if (tall) for (const s of [-1, 1]) k.add('light', new THREE.CylinderGeometry(0.035, 0.035, 0.95, 5), s * 0.6, 1.55, -0.55, 0, 0, -s * 0.25);
  return k.done(color);
}

/** Brick wall with hot mortar. */
function firewall(color: number) {
  const k = new Kit();
  k.box('dark', 2.3, 0.22, 0.95, 0, 0.11);
  k.box('accent', 1.94, 1.36, 0.3, 0, 0.92);
  for (let r = 0; r < 4; r++) {
    const shift = r % 2;
    const cols = shift ? [-0.68, 0, 0.68] : [-0.85, -0.34, 0.34, 0.85];
    for (const x of cols) k.box(r % 2 ? 'body' : 'light', !shift && Math.abs(x) > 0.5 ? 0.3 : 0.62, 0.31, 0.5, x, 0.39 + r * 0.36);
  }
  return k.done(color);
}

/** A watchtower with a rotating eye. */
function ips(color: number) {
  const k = new Kit();
  k.cyl('dark', 0.85, 1, 0.25, 6, 0, 0.12);
  k.cyl('body', 0.34, 0.62, 1.3, 6, 0, 0.9);
  k.cyl('accent', 0.46, 0.5, 0.08, 6, 0, 0.95);
  k.cyl('light', 0.55, 0.36, 0.22, 6, 0, 1.62);
  const g = k.done(color);
  const head = new Kit().box('dark', 0.7, 0.42, 0.6, 0, 0, 0).done(color);
  head.userData.accent.dispose();
  const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 10), g.userData.accent);
  eye.rotation.x = Math.PI / 2;
  eye.position.z = 0.34;
  head.add(eye);
  head.position.y = 1.95;
  g.add(head);
  g.userData.spin = head;
  return g;
}

function rack(color: number, units = 5) {
  const k = new Kit();
  const h = units * 0.36 + 0.2;
  k.box('dark', 1.5, 0.16, 1.2, 0, 0.08);
  k.box('body', 1.24, h, 1, 0, 0.16 + h / 2);
  for (let i = 0; i < units; i++) {
    const y = 0.42 + i * 0.36;
    k.box('dark', 1.08, 0.27, 0.08, 0, y, 0.5);
    k.box('accent', 0.4, 0.06, 0.05, -0.24, y, 0.55);
    k.box(i % 2 ? 'accent' : 'light', 0.08, 0.08, 0.05, 0.36, y, 0.55);
  }
  k.box('light', 1.3, 0.08, 1.06, 0, 0.2 + h);
  return k.done(color);
}

function netSwitch(color: number) {
  const k = new Kit();
  k.box('dark', 2, 0.16, 1.25, 0, 0.08);
  k.box('body', 1.8, 0.46, 1.05, 0, 0.39);
  for (let i = 0; i < 6; i++) k.box(i % 3 === 2 ? 'light' : 'accent', 0.17, 0.15, 0.05, -0.68 + i * 0.27, 0.39, 0.54);
  // Crossed arrows: the switch symbol.
  for (const [z, s] of [[-0.2, 1], [0.15, -1]] as const) {
    k.box('accent', 0.95, 0.05, 0.08, 0, 0.66, z);
    k.add('accent', new THREE.ConeGeometry(0.13, 0.2, 3), s * 0.55, 0.66, z, 0, 0, -s * Math.PI / 2);
  }
  return k.done(color);
}

function desk(color: number, seats = 2) {
  const k = new Kit();
  k.box('dark', 2, 0.12, 1.5, 0, 0.06);
  k.box('light', 1.75, 0.1, 0.8, 0, 0.72, 0);
  for (const x of [-0.75, 0.75]) k.box('body', 0.1, 0.6, 0.7, x, 0.4, 0);
  for (let i = 0; i < seats; i++) {
    const x = (i - (seats - 1) / 2) * 0.85;
    k.add('dark', new THREE.BoxGeometry(0.66, 0.46, 0.06), x, 1.08, -0.15, -0.15);
    k.add('accent', new THREE.BoxGeometry(0.56, 0.36, 0.02), x, 1.085, -0.11, -0.15);
    k.box('body', 0.55, 0.04, 0.25, x, 0.79, 0.2);
  }
  return k.done(color);
}

function accessPoint(color: number) {
  const k = new Kit();
  k.cyl('dark', 0.8, 0.9, 0.2, 6, 0, 0.1);
  k.cyl('body', 0.12, 0.2, 1.4, 6, 0, 0.85);
  k.cyl('light', 0.55, 0.42, 0.2, 10, 0, 1.6);
  const g = k.done(color);
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.32, 0.05, 4, 14, Math.PI * 0.6), g.userData.accent);
    arc.rotation.z = Math.PI * 0.2;
    arc.position.y = 1.65;
    g.add(arc);
  }
  return g;
}

function phone(color: number) {
  const k = new Kit();
  k.cyl('dark', 0.8, 0.9, 0.2, 6, 0, 0.1);
  k.add('light', new THREE.BoxGeometry(0.82, 1.5, 0.14), 0, 0.98, 0, -0.2);
  k.add('accent', new THREE.BoxGeometry(0.68, 1.2, 0.03), 0, 0.99, 0.085, -0.2);
  return k.done(color);
}

function laptops(color: number) {
  const k = new Kit();
  k.cyl('dark', 1.2, 1.3, 0.16, 8, 0, 0.08);
  for (const [x, z, r] of [[-0.5, 0.1, 0.4], [0.5, 0.2, -0.3]] as const) {
    k.box('light', 0.75, 0.06, 0.5, x, 0.24, z, r);
    k.add('body', new THREE.BoxGeometry(0.75, 0.5, 0.05), x - Math.sin(r) * 0.27, 0.5, z - Math.cos(r) * 0.27, 0, r);
    k.add('accent', new THREE.BoxGeometry(0.64, 0.4, 0.02), x - Math.sin(r) * 0.24, 0.5, z - Math.cos(r) * 0.24, 0, r);
  }
  return k.done(color);
}

/** Cloud of untrusted hosts. */
function cloud(color: number) {
  const k = new Kit();
  k.cyl('dark', 1.1, 1.2, 0.18, 7, 0, 0.09);
  k.add('body', new THREE.IcosahedronGeometry(0.72), 0, 0.98);
  k.add('body', new THREE.IcosahedronGeometry(0.5), -0.68, 0.76);
  k.add('body', new THREE.IcosahedronGeometry(0.46), 0.68, 0.74);
  k.add('accent', new THREE.TorusGeometry(0.98, 0.045, 4, 20), 0, 0.5, 0, Math.PI / 2);
  return k.done(color);
}

function power(color: number) {
  const k = new Kit();
  k.box('dark', 1.9, 0.14, 1.3, 0, 0.07);
  k.box('body', 1, 0.95, 0.85, -0.3, 0.6);
  for (let i = 0; i < 4; i++) k.box('light', 0.06, 0.75, 0.98, -0.64 + i * 0.22, 0.6);
  for (const x of [-0.5, -0.1]) k.cyl('light', 0.07, 0.1, 0.34, 6, x, 1.24);
  // Lightning bolt
  k.add('accent', new THREE.BoxGeometry(0.16, 0.5, 0.1), 0.66, 0.98, 0.1, 0, 0, -0.4);
  k.add('accent', new THREE.BoxGeometry(0.16, 0.5, 0.1), 0.58, 0.56, 0.1, 0, 0, -0.4);
  k.box('accent', 0.36, 0.1, 0.1, 0.62, 0.77, 0.1);
  return k.done(color);
}

/** Lattice pylon for the second feed. */
function pylon(color: number) {
  const k = new Kit();
  k.box('dark', 1, 0.14, 1, 0, 0.07);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    k.add('light', new THREE.CylinderGeometry(0.04, 0.06, 2.3, 4), x * 0.2, 1.2, z * 0.2, z * -0.13, 0, x * 0.13);
  }
  k.box('light', 1.3, 0.07, 0.07, 0, 1.75).box('light', 0.9, 0.07, 0.07, 0, 2.15);
  for (const x of [-0.6, 0.6]) k.box('accent', 0.1, 0.24, 0.1, x, 1.6);
  return k.done(color);
}

function battery(color: number) {
  const k = new Kit();
  k.box('body', 0.8, 0.95, 0.6, 0, 0.48).box('light', 0.3, 0.1, 0.3, 0, 1);
  for (let i = 0; i < 3; i++) k.box('accent', 0.5, 0.13, 0.05, 0, 0.25 + i * 0.23, 0.31);
  return k.done(color);
}

/** Honeycomb of fake servers. */
function honeypot(color: number) {
  const k = new Kit();
  k.cyl('dark', 1.25, 1.35, 0.16, 6, 0, 0.08);
  const cells: [number, number, number][] = [[0, 0, 1.5], [0.74, 0, 0.9], [-0.74, 0, 1.1], [0.37, 0.64, 0.7], [-0.37, 0.64, 0.95], [0.37, -0.64, 1.15], [-0.37, -0.64, 0.8]];
  for (const [x, z, h] of cells) {
    k.add('body', new THREE.CylinderGeometry(0.38, 0.38, h, 6), x, 0.16 + h / 2, z);
    k.add('accent', new THREE.CylinderGeometry(0.27, 0.27, 0.06, 6), x, 0.2 + h, z);
  }
  return k.done(color);
}

/** Sniffer drone: four rotors and a lens. */
function drone(color: number) {
  const k = new Kit();
  k.add('dark', new THREE.SphereGeometry(0.36, 8, 6), 0, 0, 0);
  k.add('accent', new THREE.SphereGeometry(0.2, 8, 6), 0, -0.22, 0);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    k.add('light', new THREE.BoxGeometry(0.62, 0.06, 0.08), x * 0.3, 0.06, z * 0.3, 0, -x * z * Math.PI / 4);
    k.add('accent', new THREE.TorusGeometry(0.24, 0.03, 4, 12), x * 0.55, 0.12, z * 0.55, Math.PI / 2);
  }
  return k.done(color);
}

function slotPad() {
  const k = new Kit();
  k.cyl('dark', 1.15, 1.25, 0.12, 6, 0, 0.06);
  k.add('accent', new THREE.TorusGeometry(1.05, 0.045, 4, 6), 0, 0.14, 0, Math.PI / 2, 0, 0);
  return k.done(C.idle);
}

export const Assets = {
  vault, rack, netSwitch, desk, accessPoint, phone, laptops, cloud, power, pylon, battery, honeypot, drone, slotPad,
  coreRouter: () => router(C.lan),
  tower: (t: 'router' | 'firewall' | 'ips') => (t === 'router' ? router(C.strong, true) : t === 'firewall' ? firewall(0xff8a3d) : ips(0x7dff9e)),
};
