import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CABLES, EDGE, EDGES, EDGE_LEN, LEVEL, NODE, NODES, RADII, SLOTS, type CableId, type SlotId, type Zone } from '../data/arena';
import type { Game } from '../game/Game';
import type { GameEvent, Packet, PacketKind, PreviewItem } from '../game/types';
import { Assets, disposeModel, type Model } from './AssetLoader';
import { C, THREAT_COLOR } from './palette';
import { CURVES, edgePoint, nodePos } from './layout';
import { weakGpu } from './Quality';

export type Pick = { type: 'node' | 'slot' | 'cable' | 'packet'; id: string };

const PACKETS: PacketKind[] = ['user', 'intruder', 'worm', 'probe', 'icmp', 'rogue', 'insider', 'lookup'];
const MAX_PACKETS = 96;
const MAX_ARROWS = 220;
const MAX_PARTICLES = 260;
/** Last hop to each internal victim, flashed red when it is breached. */
const BREACH_PATH: Record<string, string[]> = { vault: ['vaultL'], file: ['fileL'], dns: ['dnsL', 'mob0'], hr: ['hrL'], finance: ['finL', 'wifiL'] };
const UP = new THREE.Vector3(0, 1, 0);

interface Particle { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; size: number }
interface Pulse { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number; dur: number; size: number }

export class World {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 1, 220);
  readonly controls: OrbitControls;
  readonly renderer: THREE.WebGLRenderer;
  low = false;

  private composer: EffectComposer | null = null;
  private time = 0;
  private hemi = new THREE.HemisphereLight(0xcfe2f7, 0x2a3442, 2.3);
  private sun = new THREE.DirectionalLight(0xfff4e6, 3.1);
  private points: THREE.PointLight[] = [];
  private models: Record<string, Model> = {};
  private towers: Partial<Record<SlotId, { type: string; model: Model }>> = {};
  private standby: Record<string, Model> = {};
  private extras: Record<string, Model> = {};
  private drones: Model[] = [];
  private beams: THREE.Mesh[] = [];
  private cableMat = {} as Record<CableId, THREE.MeshBasicMaterial>;
  private shellMat = {} as Record<CableId, THREE.MeshBasicMaterial>;
  private linkMat = new THREE.MeshBasicMaterial({ color: C.link });
  private hotLinkMat = new THREE.MeshBasicMaterial({ color: 0xff3b47 });
  private cableMesh: Record<string, THREE.Mesh> = {};
  private trunkMid!: THREE.Mesh;
  private dashes!: THREE.InstancedMesh;
  private dashMat = new THREE.MeshBasicMaterial({ color: 0x7c8a9a, transparent: true, opacity: 0.25 });
  private packetMesh = {} as Record<PacketKind, THREE.InstancedMesh>;
  private arrows!: THREE.InstancedMesh;
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;
  private pulses: Pulse[] = [];
  private rims = {} as Record<Zone, THREE.MeshBasicMaterial>;
  private rimFlash: Record<Zone, number> = { internet: 0, dmz: 0, lan: 0, core: 0 };
  private linkFlash: Record<string, number> = {};
  private flashMat = new THREE.MeshBasicMaterial({ color: 0xff2f3e });
  private cableFlash: Partial<Record<CableId, number>> = {};
  private vlanWalls: THREE.Mesh[] = [];
  private scanner!: THREE.Mesh;
  private observe!: THREE.Mesh;
  private selectRing!: THREE.Mesh;
  private heartbeat!: THREE.Mesh;
  private proxies: THREE.Mesh[] = [];
  private cableProxies: THREE.Mesh[] = [];
  private ray = new THREE.Raycaster();
  private webPos = new THREE.Vector3();
  private dark = 0;
  private focus: PreviewItem | null = null;
  private selected: Pick | null = null;
  private w = 1;
  private h = 1;
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  private col = new THREE.Color();

  constructor(private canvas: HTMLCanvasElement, private game: Game) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // nothing that casts a shadow moves often

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.3, maxPolarAngle: 1.2, minDistance: 22, maxDistance: 95, rotateSpeed: 0.6,
    });
    this.controls.addEventListener('change', () => {
      // Keep the arena in view while panning.
      const t = this.controls.target;
      t.set(THREE.MathUtils.clamp(t.x, -12, 12), THREE.MathUtils.clamp(t.y, 0, 3), THREE.MathUtils.clamp(t.z, -12, 12));
    });
    this.build();
    this.setLow(weakGpu(this.renderer.getContext()));
  }

  // ───────────────────────── scene construction
  private build() {
    this.scene.background = new THREE.Color(C.bg);
    this.scene.fog = new THREE.Fog(C.bg, 70, 150);
    this.sun.position.set(18, 30, -10);
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.04;
    Object.assign(this.sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 5, far: 75 });
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.buildFloor();
    this.buildCables();
    this.buildNodes();
    this.buildEffects();
    this.sync(true);
  }

  private buildFloor() {
    const grid = gridTexture();
    const tier = (r: number, top: number, color: number, zone: Zone, rim: number) => {
      const geo = new THREE.CylinderGeometry(r, r + 0.25, 0.7, 72);
      const side = new THREE.MeshStandardMaterial({ color: C.dark, roughness: 0.9 });
      const face = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.1, map: grid.clone() });
      face.map!.repeat.set(r / 2, r / 2);
      const m = new THREE.Mesh(geo, [side, face, side]);
      m.position.y = top - 0.35;
      m.receiveShadow = true;
      this.scene.add(m);
      const mat = new THREE.MeshBasicMaterial({ color: rim });
      this.rims[zone] = mat;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 4, 96), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = top + 0.02;
      this.scene.add(ring);
    };
    tier(RADII.internet, LEVEL.internet, 0x3a2a33, 'internet', C.internet);
    tier(RADII.dmz, LEVEL.dmz, 0x403a30, 'dmz', C.dmz);
    tier(RADII.lan, LEVEL.lan, 0x25394b, 'lan', C.lan);
    tier(RADII.core, LEVEL.core, 0x3a5266, 'core', C.core);
    grid.dispose();

    const table = new THREE.GridHelper(150, 75, 0x1c2734, 0x151d27);
    table.position.y = -0.72;
    this.scene.add(table);

    const tag = (text: string, color: number, r: number, zone: Zone, angle: number) => {
      const mat = new THREE.MeshBasicMaterial({ map: textTexture(text, color), transparent: true, depthWrite: false, opacity: 0.85 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), mat);
      m.rotation.set(-Math.PI / 2, 0, angle);
      m.position.set(Math.sin(angle) * r, LEVEL[zone] + 0.03, Math.cos(angle) * r);
      this.scene.add(m);
    };
    tag('INTERNET', C.internet, 18.5, 'internet', Math.PI + 0.45);
    tag('DMZ', C.dmz, 13.8, 'dmz', Math.PI + 0.64);
    tag('LAN', C.lan, 9.9, 'lan', Math.PI + 1.02);
  }

  private buildCables() {
    for (const id of Object.keys(CABLES) as CableId[]) {
      this.cableMat[id] = new THREE.MeshBasicMaterial({ color: C.dmz });
      this.shellMat[id] = new THREE.MeshBasicMaterial({ color: C.strong, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    }
    for (const e of EDGES) {
      if (e.id === 'backup') continue;
      const curve = CURVES[e.id];
      const seg = Math.max(8, Math.round(EDGE_LEN[e.id] * 2.5));
      const mat = e.cable ? this.cableMat[e.cable] : this.linkMat;
      if (e.id === 'trunk') {
        // Split so the middle can vanish when the cable is cut.
        const part = (a: number, b: number) => new THREE.TubeGeometry(new SubCurve(curve, a, b), 8, 0.1, 5);
        const ends = [part(0, 0.36), part(0.64, 1)];
        const mesh = new THREE.Mesh(mergeGeometries(ends), mat);
        ends.forEach((g) => g.dispose());
        this.trunkMid = new THREE.Mesh(part(0.36, 0.64), mat);
        this.cableMesh[e.id] = mesh;
        this.scene.add(mesh, this.trunkMid);
      } else {
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, e.cable ? 0.1 : 0.07, 5), mat);
        this.cableMesh[e.id] = mesh;
        this.scene.add(mesh);
        if (e.cable) {
          const shell = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, 0.3, 8), this.shellMat[e.cable]);
          mesh.add(shell);
        }
      }
    }
    for (const e of EDGES) {
      const p = new THREE.Mesh(new THREE.TubeGeometry(CURVES[e.id], 12, 0.5, 5), undefined);
      p.userData = { pick: { type: 'cable', id: e.id } };
      this.cableProxies.push(p);
    }
    // Dashed backup link.
    const n = 26;
    this.dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.15, 0.1, 0.34), this.dashMat, n);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      edgePoint('backup', u, this.v1);
      edgePoint('backup', u + 0.01, this.v2);
      this.q.setFromUnitVectors(this.v3.set(0, 0, 1), this.v2.sub(this.v1).normalize());
      this.dashes.setMatrixAt(i, this.m4.compose(this.v1, this.q, this.v3.set(1, 1, 1)));
    }
    this.scene.add(this.dashes);
  }

  private place(id: string, m: Model, scale = 1) {
    m.position.copy(nodePos(id));
    m.rotation.y = Math.PI; // models face the viewer, who looks from the Internet side
    m.scale.setScalar(scale);
    this.scene.add(m);
    this.models[id] = m;
  }
  private buildNodes() {
    this.place('vault', Assets.vault(), 1.12);
    for (const id of ['inetN', 'inetW', 'inetE']) this.place(id, Assets.cloud(C.internet), 1.05);
    this.place('byod', Assets.laptops(C.internet));
    this.place('mobile', Assets.phone(C.internet), 1.1);
    this.place('router', Assets.coreRouter());
    for (const id of ['s1', 's2', 's3']) this.place(id, Assets.netSwitch(C.lan), 0.92);
    this.place('file', Assets.rack(C.lan));
    this.place('dns', Assets.rack(C.lan, 3));
    this.place('hr', Assets.desk(C.lan, 2));
    this.place('finance', Assets.desk(C.lan, 2));
    this.place('ap', Assets.accessPoint(C.dmz));
    this.place('power', Assets.power(0xffd75e));
    this.place('honeypot', Assets.honeypot(C.decoy));
    const web = Assets.rack(C.lan, 4);
    this.place('webLan', web);
    this.webPos.copy(web.position);
    for (const s of SLOTS) this.place(s, Assets.slotPad(), 0.95);

    const side = (key: string, m: Model, node: string, dx: number, dz: number, scale: number, store: Record<string, Model>) => {
      m.position.copy(nodePos(node)).add(this.v1.set(dx, 0, dz));
      m.rotation.y = Math.PI;
      m.scale.setScalar(scale);
      m.visible = false;
      this.scene.add(m);
      store[key] = m;
    };
    side('router', Assets.coreRouter(), 'router', 2.3, 0.5, 0.72, this.standby);
    side('s1', Assets.netSwitch(C.lan), 's1', -2.3, 0.4, 0.66, this.standby);
    side('file', Assets.rack(C.lan, 4), 'file', 0.5, 2.2, 0.72, this.standby);
    side('ups', Assets.battery(0x7dff9e), 'power', -1.9, 0.2, 1, this.extras);
    side('feed', Assets.pylon(0xffd75e), 'power', 2.1, 0, 1, this.extras);

    for (const n of NODES) {
      if (n.kind === 'joint') continue;
      const slot = n.kind === 'slot';
      const g = slot ? new THREE.CylinderGeometry(1.15, 1.15, 1.6, 8) : new THREE.CylinderGeometry(1.5, 1.5, n.id === 'vault' ? 4 : 2.4, 8);
      const m = new THREE.Mesh(g);
      m.position.copy(nodePos(n.id, slot ? 0.7 : 1.1));
      m.updateMatrixWorld();
      m.userData = { pick: { type: slot ? 'slot' : 'node', id: n.id } };
      this.proxies.push(m);
    }
  }

  private buildEffects() {
    const shape: Record<PacketKind, THREE.BufferGeometry> = {
      user: new THREE.IcosahedronGeometry(0.19),
      intruder: new THREE.TetrahedronGeometry(0.46),
      worm: wormGeometry(),
      probe: new THREE.OctahedronGeometry(0.4),
      icmp: new THREE.BoxGeometry(0.28, 0.28, 0.28),
      rogue: new THREE.ConeGeometry(0.32, 0.8, 4).rotateX(Math.PI / 2),
      insider: new THREE.DodecahedronGeometry(0.36),
      lookup: new THREE.TorusGeometry(0.26, 0.1, 5, 10),
    };
    for (const k of PACKETS) {
      const m = new THREE.InstancedMesh(shape[k], new THREE.MeshBasicMaterial({ color: THREAT_COLOR[k] }), MAX_PACKETS);
      m.frustumCulled = false;
      m.count = 0;
      this.packetMesh[k] = m;
      this.scene.add(m);
    }
    const chevron = new THREE.ConeGeometry(0.3, 0.62, 3).rotateX(Math.PI / 2);
    this.arrows = new THREE.InstancedMesh(chevron, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92 }), MAX_ARROWS);
    this.arrows.frustumCulled = false;
    this.arrows.count = 0;
    this.particleMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16), new THREE.MeshBasicMaterial(), MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 1 });
      this.particleMesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
      this.particleMesh.setColorAt(i, this.col.set(0xffffff));
      if (i < MAX_ARROWS) this.arrows.setColorAt(i, this.col);
    }
    this.scene.add(this.arrows, this.particleMesh);

    for (let i = 0; i < 6; i++) {
      const d = Assets.drone(THREAT_COLOR.sniffer);
      d.visible = false;
      d.scale.setScalar(1.25);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.7, 2, 16, 1, true).translate(0, -1, 0),
        new THREE.MeshBasicMaterial({ color: THREAT_COLOR.sniffer, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      d.add(beam);
      this.drones.push(d);
      this.beams.push(beam);
      this.scene.add(d);
    }
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.pulses.push({ mesh, t: 9, dur: 1, size: 1 });
      this.scene.add(mesh);
    }
    // VLAN boundaries: one transparent wall per group.
    for (const [id, color, r] of [['hr', 0x5aa9ff, 1.85], ['finance', 0xb07bff, 1.85], ['file', 0x3df0d0, 1.75]] as const) {
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.5, 6, 1, true),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
      wall.position.copy(nodePos(id, 0.75));
      wall.visible = false;
      this.vlanWalls.push(wall);
      this.scene.add(wall);
    }
    // Zero Trust: a sweep that never stops watching the LAN.
    const sweep = new THREE.CircleGeometry(RADII.lan - 0.2, 24, 0, 0.9);
    const n = sweep.attributes.position.count;
    const colors = new Float32Array(n * 3);
    const pos = sweep.attributes.position;
    for (let i = 0; i < n; i++) {
      const a = i === 0 ? 0.3 : Math.atan2(pos.getY(i), pos.getX(i)) / 0.9;
      colors.set([0.1 * a, 0.75 * a, a], i * 3);
    }
    sweep.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.scanner = new THREE.Mesh(sweep, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.scanner.rotation.x = -Math.PI / 2;
    this.scanner.position.y = LEVEL.lan + 0.06;
    this.scanner.visible = false;

    this.observe = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), new THREE.MeshBasicMaterial({ color: C.decoy, wireframe: true, transparent: true, opacity: 0.6 }));
    this.observe.position.copy(nodePos('honeypot', 0.9));
    this.observe.visible = false;

    this.selectRing = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.78, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.visible = false;
    this.heartbeat = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: C.strong }));
    this.heartbeat.visible = false;
    this.scene.add(this.scanner, this.observe, this.selectRing, this.heartbeat);

    for (const [id, color, power] of [['vault', 0xbfe6ff, 26], ['webLan', C.lan, 16], ['router', C.lan, 12], ['honeypot', C.decoy, 14]] as const) {
      const l = new THREE.PointLight(color, power, 9, 1.8);
      l.position.copy(nodePos(id, 3.2));
      l.userData = { id, power };
      this.points.push(l);
      this.scene.add(l);
    }
  }

  // ───────────────────────── quality, size, camera
  setLow(low: boolean) {
    this.low = low;
    this.renderer.shadowMap.enabled = !low;
    this.sun.castShadow = !low;
    this.renderer.setPixelRatio(low ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 2));
    for (const l of this.points) l.visible = !low;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true;
    });
    this.renderer.shadowMap.needsUpdate = true;
    this.composer?.dispose();
    this.composer = null;
    if (!low) {
      const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.45, 0.82));
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  resize() {
    this.w = this.canvas.clientWidth || innerWidth;
    this.h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    // Leave room for the threat list on wide screens.
    if (this.w > 1000) this.camera.setViewOffset(this.w, this.h, -this.w * 0.045, 0, this.w, this.h);
    else if (this.w < this.h) this.camera.setViewOffset(this.w, this.h, 0, this.h * 0.09, this.w, this.h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(this.w, this.h);
    }
  }
  /** Isometric-style framing that fits the whole arena at any aspect ratio. */
  frameArena() {
    const narrow = Math.min(1, this.camera.aspect / 1.55);
    const d = 61 / Math.max(0.34, narrow);
    this.controls.target.set(0, 0.6, -4.4);
    this.camera.position.set(d * -0.16, d * 0.72, d * -0.69).add(this.controls.target);
    this.controls.maxDistance = Math.max(95, d + 10);
    // Portrait screens put the camera far back, so the fog has to move with it.
    const fog = this.scene.fog as THREE.Fog;
    fog.near = d + 9; fog.far = d + 89;
    this.controls.update();
  }

  // ───────────────────────── picking and projection
  anchor(id: string, h = 2.3): THREE.Vector3 {
    if (EDGE[id]) { const v = edgePoint(id, 0.5, new THREE.Vector3()); v.y += 0.5; return v; }
    if (id === 'web' || id === 'webLan' || id === 'webDmz') return this.webPos.clone().setY(this.webPos.y + h);
    return nodePos(NODE[id] ? id : 'vault', h);
  }
  project(v: THREE.Vector3): { x: number; y: number; on: boolean } {
    const p = this.v3.copy(v).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h, on: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }
  packetPos(p: Packet, out: THREE.Vector3) {
    if (p.edge) edgePoint(p.edge, p.rev ? 1 - p.d / EDGE_LEN[p.edge] : p.d / EDGE_LEN[p.edge], out);
    else {
      out.copy(nodePos(p.node, 0.5));
      if (p.wait > 0) out.add(this.v3.set(Math.cos(p.wobble) * 1.4, 0.2, Math.sin(p.wobble) * 1.4)); // queued by an outage
    }
    return out;
  }
  pick(x: number, y: number, packets = true): Pick | null {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera);
    if (packets) {
      let best = 18;
      let hit: Pick | null = null;
      const test = (v: THREE.Vector3, id: string) => {
        const s = this.project(v);
        const d = Math.hypot(s.x - x, s.y - y);
        if (d < best) { best = d; hit = { type: 'packet', id }; }
      };
      for (const p of this.game.packets) test(this.packetPos(p, this.v1), `p${p.id}`);
      this.game.drones.forEach((d, i) => { if (this.drones[i]?.visible) test(this.drones[i].position, `d${d.id}`); });
      if (hit) return hit;
    }
    const onNode = this.ray.intersectObjects(this.proxies, false).find((h) => {
      const p = h.object.userData.pick as Pick;
      return p.type === 'slot' || this.game.nodeVisible(p.id);
    });
    if (onNode) return onNode.object.userData.pick as Pick;
    const onCable = this.ray.intersectObjects(this.cableProxies, false).find((h) => this.cableShown((h.object.userData.pick as Pick).id));
    return onCable ? (onCable.object.userData.pick as Pick) : null;
  }
  private cableShown(id: string) {
    if (id === 'webDmzL') return this.game.has('web_dmz');
    if (id === 'webLanL') return !this.game.has('web_dmz');
    if (id === 'honeyL') return this.game.has('honeypot');
    if (id === 'wifi0' || id === 'wifiL' || id === 'mob0') return this.game.s.wave >= 4;
    if (id === 'backup') return this.game.s.wave >= 3;
    return true;
  }
  setSelected(p: Pick | null) { this.selected = p; }
  setFocus(p: PreviewItem | null) { this.focus = p; }

  // ───────────────────────── state → scene
  /** Rebuild anything that only changes when the player acts. */
  sync(force = false) {
    const g = this.game;
    for (const s of SLOTS) {
      const want = g.s.towers[s];
      const cur = this.towers[s];
      if (cur && cur.type !== want) { disposeModel(cur.model); delete this.towers[s]; }
      if (want && this.towers[s]?.type !== want) {
        const model = Assets.tower(want);
        model.position.copy(nodePos(s, 0.12));
        model.rotation.y = Math.PI;
        model.scale.setScalar(0.01);
        this.scene.add(model);
        this.towers[s] = { type: want, model };
      }
    }
    for (const id of ['byod', 'mobile', 'ap']) this.models[id].visible = g.nodeVisible(id);
    this.models.honeypot.visible = g.has('honeypot');
    this.standby.router.visible = g.has('router_standby');
    this.standby.s1.visible = g.has('switch_standby');
    this.standby.file.visible = g.has('file_standby');
    this.extras.ups.visible = g.has('ups');
    this.extras.feed.visible = g.has('power_feed');
    for (const id of Object.keys(this.cableMesh)) this.cableMesh[id].visible = this.cableShown(id);
    this.vlanWalls.forEach((w) => { w.visible = g.has('vlan'); });
    this.scanner.visible = g.has('zerotrust');
    this.dashes.visible = g.s.wave >= 3;
    if (force) this.webPos.copy(nodePos(g.webNode()));
    this.renderer.shadowMap.needsUpdate = true;
  }

  onEvent(e: GameEvent) {
    switch (e.type) {
      case 'change': case 'phase': this.sync(e.type === 'phase' && e.phase === 'plan' && this.game.s.wave === 1); break;
      case 'block': {
        const at = this.eventPos(e.at);
        this.burst(at, e.kind === 'icmp' ? C.strong : 0x8ff5ff, e.kind === 'icmp' ? 3 : 14);
        if (e.kind !== 'icmp') this.pulse(at, C.strong, 1.8, 0.6);
        break;
      }
      case 'breach': {
        const at = this.eventPos(e.at);
        this.burst(at, 0xff3b47, 16);
        this.pulse(at, 0xff3b47, 3.4, 1);
        if (e.cable) { this.cableFlash[e.cable] = 1.4; break; }
        if (e.at.startsWith('web')) this.cableFlash.http = 1.4;
        for (const id of BREACH_PATH[e.at] ?? []) this.linkFlash[id] = 1.4;
        if (NODE[e.at]) this.rimFlash[NODE[e.at].zone] = 1;
        break;
      }
      case 'peel': {
        const at = this.eventPos(e.at);
        this.rimFlash[NODE[e.at].zone] = 1;
        this.burst(at, 0xffffff, 6);
        this.pulse(at, 0xffffff, 2, 0.5);
        break;
      }
      case 'observe': this.burst(this.eventPos('honeypot'), C.decoy, 18); this.pulse(this.eventPos('honeypot'), C.decoy, 3.2, 1.2); break;
      case 'build': this.pulse(this.eventPos(e.at), C.strong, 2.4, 0.6); this.burst(this.eventPos(e.at), C.strong, 8); break;
      case 'reroute': this.pulse(this.eventPos('s2'), C.strong, 3, 0.9); this.pulse(this.eventPos('s3'), C.strong, 3, 0.9); break;
      case 'hazard':
        if (e.on) {
          const at = this.eventPos({ cut: 'trunk', blackout: 'power', routerfail: 'router', switchfail: 's1', serverfail: 'file' }[e.kind as string] ?? 'vault');
          this.burst(at, 0xffc857, 22);
          this.pulse(at, 0xff3b47, 4, 1.1);
        }
        break;
      default:
    }
  }
  private eventPos(id: string) {
    if (EDGE[id]) return edgePoint(id, 0.5, new THREE.Vector3());
    return this.anchor(id, 0.6);
  }
  private burst(at: THREE.Vector3, color: number, n: number) {
    const k = this.low ? Math.ceil(n / 3) : n;
    for (let i = 0; i < k; i++) {
      const id = this.particleCursor++ % MAX_PARTICLES;
      const p = this.particles[id];
      const a = Math.random() * 6.28;
      const s = 1.5 + Math.random() * 3.5;
      p.p.copy(at);
      p.v.set(Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s);
      p.life = p.max = 0.5 + Math.random() * 0.5;
      p.size = 0.6 + Math.random();
      this.particleMesh.setColorAt(id, this.col.set(color));
    }
    this.particleMesh.instanceColor!.needsUpdate = true;
  }
  private pulse(at: THREE.Vector3, color: number, size: number, dur: number) {
    const p = this.pulses.find((x) => x.t >= x.dur) ?? this.pulses[0];
    p.t = 0; p.dur = dur; p.size = size;
    p.mesh.material.color.set(color);
    p.mesh.position.copy(at);
    p.mesh.position.y -= 0.35;
    p.mesh.visible = true;
  }

  // ───────────────────────── per-frame
  render(dt: number, simDt: number) {
    this.time += dt;
    const g = this.game;
    const blink = 0.5 + 0.5 * Math.sin(this.time * 5);

    const off = g.power === 'off';
    this.dark += ((off ? 1 : 0) - this.dark) * Math.min(1, dt * 5);
    this.hemi.intensity = 2.3 * (1 - this.dark * 0.62);
    this.sun.intensity = 3.1 * (1 - this.dark * 0.62);

    for (const id of Object.keys(CABLES) as CableId[]) {
      const strong = g.hard(id);
      const flash = (this.cableFlash[id] = Math.max(0, (this.cableFlash[id] ?? 0) - dt));
      this.col.set(strong ? C.strong : C.dmz).multiplyScalar(strong ? 0.95 : 0.42 + 0.58 * blink);
      if (flash > 0) this.col.lerp(new THREE.Color(0xff2f3e), Math.min(1, flash) * (0.6 + 0.4 * Math.sin(this.time * 24)));
      this.cableMat[id].color.copy(this.col);
      this.shellMat[id].opacity += ((strong ? 0.16 : 0) - this.shellMat[id].opacity) * Math.min(1, dt * 4);
    }
    this.flashMat.color.setRGB(0.6 + 0.4 * Math.sin(this.time * 24), 0.1, 0.14);
    for (const id of Object.keys(this.linkFlash)) {
      this.linkFlash[id] -= dt;
      this.cableMesh[id].material = this.linkFlash[id] > 0 ? this.flashMat : this.linkMat;
      if (this.linkFlash[id] <= 0) delete this.linkFlash[id];
    }
    const cut = g.cutUntil > 0 && g.phase === 'defend';
    this.trunkMid.visible = !cut;
    this.cableMesh.trunk.material = cut ? this.hotLinkMat : this.linkMat;
    this.hotLinkMat.color.setRGB(0.5 + 0.5 * blink, 0.12, 0.16);
    if (cut && Math.random() < dt * 9) this.burst(this.eventPos('trunk'), 0xffc857, 3);
    this.dashMat.color.set(g.backupActive ? C.strong : g.has('stp') ? 0xa9b6c6 : 0x7c8a9a);
    this.dashMat.opacity = g.backupActive ? 1 : g.has('stp') ? 0.75 : 0.16;

    for (const z of Object.keys(this.rims) as Zone[]) {
      this.rimFlash[z] = Math.max(0, this.rimFlash[z] - dt * 1.6);
      const base = { internet: C.internet, dmz: C.dmz, lan: C.lan, core: C.core }[z];
      const lit = z === 'lan' || z === 'core' ? 1 - this.dark * 0.8 : 1;
      this.rims[z].color.set(base).multiplyScalar((0.6 + this.rimFlash[z] * 1.6) * lit);
    }
    this.updateNodes(dt, blink);
    this.updatePackets();
    this.updateDrones(dt);
    this.updateArrows();
    this.updateEffects(dt, simDt);

    this.controls.update();
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  private updateNodes(dt: number, blink: number) {
    const g = this.game;
    // The web server physically slides into the DMZ.
    this.v1.copy(nodePos(g.webNode()));
    if (this.webPos.distanceTo(this.v1) > 0.02) {
      this.webPos.lerp(this.v1, Math.min(1, dt * 3.5));
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.models.webLan.position.copy(this.webPos);
    for (const [id, m] of Object.entries(this.models)) {
      const key = id === 'webLan' ? g.webNode() : id;
      const acc = m.userData.accent;
      if (NODE[id].kind === 'slot') {
        const built = !!g.s.towers[id as SlotId];
        acc.emissive.set(built ? C.lan : 0xb9cbe0);
        acc.emissiveIntensity = built ? 0.8 : g.phase === 'plan' ? 0.9 + blink * 0.7 : 0.5;
        continue;
      }
      const zone = NODE[key].zone;
      const up = g.nodeUp(key);
      const sick = g.infected.has(key) || g.misconfig.has(id === 'webLan' ? 'web' : id);
      const base = id === 'vault' ? C.core : id === 'power' ? 0xffd75e : id === 'honeypot' ? C.decoy
        : id === 'ap' ? (g.hard('wifi') ? C.strong : C.dmz) : zone === 'internet' ? C.internet : zone === 'dmz' ? C.dmz : C.lan;
      acc.emissive.set(sick ? (g.infected.has(key) ? THREAT_COLOR.worm : 0xffab2e) : base);
      acc.emissiveIntensity = !up || (id === 'power' && g.power !== 'on' && g.power !== 'feed') ? 0.06 + blink * 0.12 : sick ? 1 + blink * 1.6 : 1.4;
      if (m.userData.spin) m.userData.spin.rotation.z += dt * 0.6;
    }
    for (const [k, m] of Object.entries(this.standby)) {
      const on = g.standbyActive.has(k);
      m.userData.accent.emissiveIntensity = on ? 2.2 : 0.35;
      m.userData.accent.emissive.set(on ? C.strong : C.lan);
    }
    this.extras.ups.userData.accent.emissiveIntensity = g.power === 'ups' ? 1 + blink * 2 : 0.7;
    this.extras.feed.userData.accent.emissiveIntensity = g.power === 'feed' ? 2.4 : 0.9;
    for (const s of SLOTS) {
      const tw = this.towers[s];
      if (!tw) continue;
      const k = tw.model.scale.x;
      if (k < 0.999) {
        tw.model.scale.setScalar(Math.min(1, k + dt * 4.5));
        this.renderer.shadowMap.needsUpdate = true;
      }
      if (tw.model.userData.spin) tw.model.userData.spin.rotation.y += dt * 1.4;
    }
    for (const l of this.points) {
      const { id, power } = l.userData as { id: string; power: number };
      const key = id === 'webLan' ? g.webNode() : id;
      const on = id === 'honeypot' ? g.has('honeypot') : g.nodeUp(key);
      if (id === 'webLan') l.position.set(this.webPos.x, this.webPos.y + 3.2, this.webPos.z);
      l.intensity = on ? power : 0;
      l.color.set(g.infected.has(key) ? THREAT_COLOR.worm : id === 'webLan' && key === 'webDmz' ? C.dmz : id === 'honeypot' ? C.decoy : C.lan);
    }
    // Slide 106: both routers exchange periodic messages.
    const beat = g.has('router_standby') && !g.down.router && g.power !== 'off';
    this.heartbeat.visible = beat;
    if (beat) {
      const a = nodePos('router', 0.55);
      this.heartbeat.position.copy(a).lerp(this.v2.copy(this.standby.router.position).setY(a.y), 0.5 - 0.5 * Math.cos(this.time * 3.4));
    }
    const sel = this.selected;
    this.selectRing.visible = !!sel && (sel.type === 'node' || sel.type === 'slot');
    if (sel && this.selectRing.visible) {
      const p = sel.id.startsWith('web') ? this.webPos : nodePos(sel.id);
      this.selectRing.position.set(p.x, p.y + 0.09, p.z);
      this.selectRing.scale.setScalar(1 + 0.04 * Math.sin(this.time * 6));
    }
    if (this.scanner.visible) {
      this.scanner.rotation.z = -this.time * 1.1;
      this.scanner.position.y = LEVEL.lan + 0.06;
    }
    this.observe.visible = g.observing > 0;
    if (this.observe.visible) {
      this.observe.rotation.y += dt * 0.8;
      this.observe.scale.setScalar(1 + 0.12 * Math.sin(this.time * 4));
    }
  }

  private updatePackets() {
    const n = Object.fromEntries(PACKETS.map((k) => [k, 0])) as Record<PacketKind, number>;
    for (const p of this.game.packets) {
      const i = n[p.kind];
      if (i >= MAX_PACKETS) continue;
      n[p.kind]++;
      this.packetPos(p, this.v1);
      const hostile = p.kind !== 'user';
      if (hostile) this.v1.y += 0.28 + 0.1 * Math.sin(this.time * 7 + p.wobble);
      if (p.edge && (p.kind === 'worm' || p.kind === 'rogue')) {
        const u = p.d / EDGE_LEN[p.edge];
        edgePoint(p.edge, p.rev ? 1 - u - 0.04 : u + 0.04, this.v2);
        this.v2.y = this.v1.y;
        this.q.setFromUnitVectors(this.v3.set(0, 0, 1), this.v2.sub(this.v1).normalize());
      } else this.q.setFromAxisAngle(UP, this.time * 3 + p.wobble);
      const s = hostile && p.kind !== 'icmp' ? 1.35 : p.wait > 0 ? 1 : 1.3;
      this.packetMesh[p.kind].setMatrixAt(i, this.m4.compose(this.v1, this.q, this.v3.set(s, s, s)));
    }
    for (const k of PACKETS) {
      this.packetMesh[k].count = n[k];
      this.packetMesh[k].instanceMatrix.needsUpdate = true;
    }
  }

  private updateDrones(dt: number) {
    const g = this.game;
    this.drones.forEach((m, i) => {
      const d = g.drones[i];
      m.visible = !!d;
      if (!d) return;
      edgePoint(CABLES[d.cable].hover, d.u, this.v1);
      const away = d.state === 'in' ? 1 - d.t / 2 : d.state === 'out' ? d.t / 1.6 : 0;
      const e = away * away;
      const side = Math.sign(this.v1.x) || 1;
      m.position.set(this.v1.x + side * e * 9, this.v1.y + 2.15 + e * 7 + 0.12 * Math.sin(this.time * 5 + d.id), this.v1.z - e * 5);
      m.rotation.y += dt * 1.5;
      const beam = this.beams[i];
      beam.visible = d.state === 'sniff';
      (beam.material as THREE.MeshBasicMaterial).color.set(d.seenStrong ? C.strong : THREAT_COLOR.sniffer);
    });
  }

  /** Plan-phase arrows that travel from each threat's entry point to its target. */
  private updateArrows() {
    const g = this.game;
    let n = 0;
    if (g.phase === 'plan') {
      for (const item of g.preview()) {
        if (item.hidden) continue;
        const e = item.entry;
        const focused = this.focus?.entry.id === e.id;
        if (this.focus && !focused) continue;
        const edges = e.kind === 'sniffer' ? [CABLES[e.cable!].hover] : e.from && e.target ? g.route(e.from, g.resolve(e.target)) ?? [] : [];
        this.col.set(item.covered ? C.strong : THREAT_COLOR[e.kind]);
        if (item.covered && !focused) this.col.multiplyScalar(0.45);
        let node = e.kind === 'sniffer' ? EDGE[edges[0]].a : e.from!;
        let run = 0;
        for (const id of edges) {
          const rev = EDGE[id].b === node;
          const len = EDGE_LEN[id];
          for (let d = (((this.time * 2.2 - run) % 1.5) + 1.5) % 1.5; d < len && n < MAX_ARROWS; d += 1.5) {
            const u = d / len;
            edgePoint(id, rev ? 1 - u : u, this.v1);
            edgePoint(id, rev ? 0.98 - u : u + 0.02, this.v2);
            this.v2.sub(this.v1).normalize();
            this.q.setFromUnitVectors(this.v3.set(0, 0, 1), this.v2);
            this.v1.y += 0.55;
            const s = focused ? 1.15 : 0.8;
            this.arrows.setMatrixAt(n, this.m4.compose(this.v1, this.q, this.v3.set(s, s * 0.5, s)));
            this.arrows.setColorAt(n++, this.col);
          }
          run += len;
          node = rev ? EDGE[id].a : EDGE[id].b;
        }
      }
    }
    this.arrows.count = n;
    if (n) { this.arrows.instanceMatrix.needsUpdate = true; this.arrows.instanceColor!.needsUpdate = true; }
  }

  private updateEffects(dt: number, simDt: number) {
    const step = Math.max(dt, simDt * 0.5);
    let live = false;
    this.particles.forEach((p, i) => {
      if (p.life <= 0) return;
      live = true;
      p.life -= step;
      p.v.y -= 12 * step;
      p.p.addScaledVector(p.v, step);
      const s = p.life > 0 ? (p.life / p.max) * p.size : 0;
      this.particleMesh.setMatrixAt(i, this.m4.compose(p.p, this.q.setFromAxisAngle(UP, p.life * 9), this.v3.set(s, s, s)));
    });
    if (live) this.particleMesh.instanceMatrix.needsUpdate = true;
    for (const p of this.pulses) {
      if (p.t >= p.dur) { p.mesh.visible = false; continue; }
      p.t += dt;
      const k = Math.min(1, p.t / p.dur);
      p.mesh.scale.setScalar(0.4 + p.size * (1 - (1 - k) ** 3));
      p.mesh.material.opacity = 0.9 * (1 - k);
    }
  }

  /** Project a moving packet or drone for the X-ray badge. Null once it is gone. */
  track(id: string): { kind: string; pos: THREE.Vector3 } | null {
    const num = Number(id.slice(1));
    if (id[0] === 'd') {
      const i = this.game.drones.findIndex((d) => d.id === num);
      return i >= 0 && this.drones[i] ? { kind: 'sniffer', pos: this.drones[i].position } : null;
    }
    const p = this.game.packets.find((x) => x.id === num);
    return p ? { kind: p.kind, pos: this.packetPos(p, new THREE.Vector3()) } : null;
  }

  /** Free everything in the scene and rebuild it, e.g. for a new game. */
  reset() {
    this.disposeScene();
    this.build();
    this.setLow(this.low);
  }
  private disposeScene() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
        (x as THREE.MeshBasicMaterial).map?.dispose();
        x.dispose();
      }
    });
    for (const p of [...this.proxies, ...this.cableProxies]) { p.geometry.dispose(); (p.material as THREE.Material).dispose(); }
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.scene.clear();
    this.models = {}; this.towers = {}; this.standby = {}; this.extras = {}; this.cableMesh = {};
    this.drones = []; this.beams = []; this.pulses = []; this.vlanWalls = []; this.points = [];
    this.proxies = []; this.cableProxies = []; this.particles = []; this.particleCursor = 0;
    this.selected = null; this.focus = null; this.linkFlash = {};
  }
}

/** Part of another curve, between two fractions. */
class SubCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private c: THREE.Curve<THREE.Vector3>, private a: number, private b: number) { super(); }
  override getPoint(t: number, out = new THREE.Vector3()) { return this.c.getPoint(this.a + (this.b - this.a) * t, out); }
}

function wormGeometry() {
  const parts = [0.3, 0.27, 0.22, 0.17].map((r, i) => new THREE.IcosahedronGeometry(r).translate(0, i % 2 ? 0.07 : 0, 0.4 - i * 0.36));
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}
function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e6edf5'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = '#ffffff'; x.lineWidth = 2; x.strokeRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function textTexture(text: string, color: number) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d')!;
  x.font = '700 84px "Barlow Condensed", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  (x as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '14px';
  x.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  x.fillText(text, 263, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
