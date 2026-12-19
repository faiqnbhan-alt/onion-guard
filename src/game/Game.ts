import { ADJ, CABLES, EDGE, EDGE_LEN, LANES, NODE, SLOTS, type CableId, type LaneId, type SlotId } from '../data/arena';
import { CARDS, CONFIG_LIMIT, HARDEN_COST, TOWERS, UPGRADES, type CardDef, type TowerType } from '../data/upgrades';
import { THREAT_CONCEPT, WAVES, type ThreatKind, type WaveEntry } from '../data/waves';
import type { Strategy } from '../data/concepts';
import type { Drone, GameEvent, Packet, PacketKind, Persist, Phase, PreviewItem, Tone } from './types';

export const START_CREDITS = 150;
/** Minutes per year, Slide 96. */
export const DOWNTIME_BUDGET = 5.26;
/** Scaled: minutes of yearly downtime spent per fully halted game second. */
const DOWNTIME_PER_SEC = 0.25;
const AVAIL_PER_SEC = 2.3;
const FLOOD_LIMIT = 6;

const FLOWS: { from: string; to: string; unlock: number; every: number }[] = [
  { from: 'inetN', to: 'web', unlock: 1, every: 1.3 },
  { from: 'inetW', to: 'router', unlock: 1, every: 2.4 },
  { from: 'inetE', to: 'file', unlock: 1, every: 2.1 },
  { from: 'hr', to: 'vault', unlock: 1, every: 2.8 },
  { from: 'finance', to: 'file', unlock: 1, every: 2.8 },
  { from: 'byod', to: 'file', unlock: 4, every: 2.8 },
];
const POWERED = new Set(['router', 's1', 's2', 's3', 'webLan', 'webDmz', 'file', 'dns', 'hr', 'finance', 'ap', 'vault']);
/** Traffic never transits these. */
const ENDPOINTS = new Set(['vault', 'file', 'dns', 'hr', 'finance', 'webDmz', 'webLan', 'honeypot', 'power']);
const WORM_ORDER = ['file', 'hr', 'finance', 'dns', 'vault'];
const SPEED: Record<PacketKind, number> = { user: 5, intruder: 3.6, worm: 3.3, probe: 4.2, icmp: 7, rogue: 3.6, insider: 3.2, lookup: 4.2 };
const clamp = (v: number) => Math.max(0, Math.min(100, v));

export function freshPersist(): Persist {
  return {
    wave: 1, credits: START_CREDITS, c: 100, i: 100, a: 100, peakA: 100, downtime: 0, score: 0, streak: 0, peakCombo: 1,
    blocked: 0, breaches: 0, intel: 0, towers: {}, hardened: [], owned: ['file_login', 'file_rules'], cards: [],
    freeHarden: 0, exposed: [], over: {},
    badges: { layering: false, limiting: false, diversity: false, obscurity: false, simplicity: false }, met: [],
  };
}

interface Spawn { at: number; entry: WaveEntry; left: number }

export class Game {
  s: Persist = freshPersist();
  phase: Phase = 'title';
  time = 0;
  packets: Packet[] = [];
  drones: Drone[] = [];
  infected = new Set<string>();
  misconfig = new Set<string>();
  cutUntil = 0;
  backupActive = false;
  down: Record<string, { until: number; backAt: number }> = {};
  standbyActive = new Set<string>();
  power: 'on' | 'feed' | 'ups' | 'off' = 'on';
  flood = 0;
  haltedFrac = 0;
  observing = 0;
  lossConcept = 'asset';
  cardChoices: CardDef[] = [];

  private snapshot: Persist | null = null;
  private listeners = new Set<(e: GameEvent) => void>();
  private spawns: Spawn[] = [];
  private flowT: number[] = [];
  private backupAt = Infinity;
  private blackoutUntil = 0;
  private upsUntil = 0;
  private spreadT: Record<string, number> = {};
  private containedOnce = new Set<string>();
  private honeyBusyUntil = 0;
  private icmpCount = 0;
  private nextId = 1;
  private checkT = 0;
  private toastAt: Record<string, number> = {};
  private seed: number;

  constructor(seed = Math.floor(Math.random() * 1e9)) { this.seed = seed; }

  on(fn: (e: GameEvent) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit(e: GameEvent) { for (const l of this.listeners) l(e); }
  /** mulberry32: seeded, so tests are repeatable. */
  private rnd() {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private toast(tone: Tone, key: string, concept: string, extra: { at?: string; cable?: CableId } = {}) {
    this.meet(concept);
    if (this.time - (this.toastAt[key] ?? -99) < 4) return;
    this.toastAt[key] = this.time;
    this.emit({ type: 'toast', tone, key, concept, ...extra });
  }
  meet(concept: string) { if (!this.s.met.includes(concept)) this.s.met.push(concept); }

  // ───────────────────────── queries
  has(id: string) { return this.s.owned.includes(id); }
  /** Owned and not disabled by a misconfiguration this wave. */
  works(id: string) { return this.has(id) && !this.misconfig.has(UPGRADES[id].node); }
  hard(c: CableId) { return this.s.hardened.includes(c); }
  webNode() { return this.has('web_dmz') ? 'webDmz' : 'webLan'; }
  resolve(t: string) { return t === 'web' ? this.webNode() : t; }
  configs(node: string) { return this.s.owned.filter((id) => UPGRADES[id].config && UPGRADES[id].node === node); }
  laneOf(slot: string): LaneId { return slot[0] as LaneId; }
  laneTypes(l: LaneId) { return new Set(LANES[l].slots.map((x) => this.s.towers[x]).filter((x) => !!x) as TowerType[]); }
  nodeVisible(id: string) {
    if (id === 'webDmz') return this.has('web_dmz');
    if (id === 'webLan') return !this.has('web_dmz');
    if (id === 'byod' || id === 'mobile' || id === 'ap' || id === 'honeypot') return this.s.wave >= 4;
    return true;
  }
  nodeUp(id: string) {
    if (this.power === 'off' && POWERED.has(id)) return false;
    return !(this.down[id] && !this.standbyActive.has(id));
  }
  edgeUsable(id: string) {
    switch (id) {
      case 'trunk': return this.time >= this.cutUntil;
      case 'backup': return this.backupActive;
      case 'webDmzL': return this.has('web_dmz');
      case 'webLanL': return !this.has('web_dmz');
      case 'honeyL': return this.has('honeypot');
      default: return true;
    }
  }
  /** Shortest working path as edge ids, or null when traffic is cut off. */
  route(from: string, to: string): string[] | null {
    if (from === to) return [];
    const prev: Record<string, { node: string; edge: string }> = {};
    const q = [from];
    const seen = new Set(q);
    while (q.length) {
      const cur = q.shift()!;
      for (const { edge, to: nx } of ADJ[cur]) {
        if (seen.has(nx) || !this.edgeUsable(edge) || !this.nodeUp(nx)) continue;
        seen.add(nx);
        prev[nx] = { node: cur, edge };
        if (nx === to) {
          const path: string[] = [];
          for (let k = to; k !== from; k = prev[k].node) path.unshift(prev[k].edge);
          return path;
        }
        if (NODE[nx].kind !== 'spawn' && !ENDPOINTS.has(nx)) q.push(nx);
      }
    }
    return null;
  }
  combo() {
    let m = 1;
    const best = Math.max(...(['w', 'n', 'e'] as LaneId[]).map((l) => this.laneTypes(l).size));
    if (best >= 2) m += 0.5 * best;
    m += 0.25 * this.s.hardened.length;
    if (this.s.intel > 0) m += 0.5;
    m += Math.min(1, this.s.streak * 0.05);
    return Math.round(m * 100) / 100;
  }
  towersBuilt() { return SLOTS.filter((x) => this.s.towers[x]).length; }

  // ───────────────────────── costs and actions
  canAct() { return this.phase === 'plan' || this.phase === 'defend'; }
  hardenCost(c: CableId) { return this.s.freeHarden > 0 ? 0 : HARDEN_COST[c]; }
  towerCost(slot: SlotId, t: TowerType) {
    const types = this.laneTypes(this.laneOf(slot));
    const mixed = this.s.cards.includes('mixed') && types.size > 0 && !types.has(t);
    return Math.round(TOWERS[t].cost * (mixed ? 0.6 : 1));
  }
  upgradeCost(id: string) {
    let k = UPGRADES[id].cost;
    if (id === 'zerotrust' && this.s.cards.includes('ztmesh')) k *= 0.5;
    if (id.endsWith('_standby') && this.s.cards.includes('spares')) k *= 0.5;
    return Math.round(k);
  }
  available(id: string) { const u = UPGRADES[id]; return !u.legacy && u.unlock <= this.s.wave && !this.has(id); }

  private pay(cost: number) {
    if (!this.canAct() || this.s.credits < cost) return false;
    this.s.credits -= cost;
    return true;
  }
  harden(c: CableId) {
    if (this.hard(c) || CABLES[c].unlock > this.s.wave) return false;
    const free = this.s.freeHarden > 0;
    if (!this.pay(this.hardenCost(c))) return false;
    if (free) this.s.freeHarden--;
    this.s.hardened.push(c);
    this.meet(CABLES[c].concept);
    this.emit({ type: 'build', id: c, at: CABLES[c].hover });
    this.trackCombo();
    this.emit({ type: 'change' });
    return true;
  }
  build(slot: SlotId, t: TowerType) {
    if (this.s.towers[slot] || !this.pay(this.towerCost(slot, t))) return false;
    const before = this.laneTypes(this.laneOf(slot)).size;
    this.s.towers[slot] = t;
    const after = this.laneTypes(this.laneOf(slot)).size;
    this.meet(TOWERS[t].concept);
    this.emit({ type: 'build', id: t, at: slot });
    if (after >= 2 && after > before) {
      this.meet('layering');
      this.emit({ type: 'score', at: slot, value: 0, label: 'pop.layered' });
    }
    this.trackCombo();
    this.emit({ type: 'change' });
    return true;
  }
  /** Towers can be removed during planning for half their price. */
  sell(slot: SlotId) {
    const t = this.s.towers[slot];
    if (!t || this.phase !== 'plan') return false;
    delete this.s.towers[slot];
    this.s.credits += Math.round(TOWERS[t].cost / 2);
    this.emit({ type: 'change' });
    return true;
  }
  buy(id: string) {
    if (!this.available(id) || !this.pay(this.upgradeCost(id))) return false;
    this.grant(id);
    return true;
  }
  private grant(id: string) {
    if (this.has(id)) return;
    this.s.owned.push(id);
    const u = UPGRADES[id];
    this.meet(u.concept);
    // Anything on the way to the old web server position goes with it.
    if (id === 'web_dmz') this.packets = this.packets.filter((p) => p.edge !== 'webLanL' && p.node !== 'webLan' && p.target !== 'webLan');
    if (id === 'stp' && this.time < this.cutUntil) this.backupAt = this.time + 1.2;
    const at = u.node === 'web' ? this.webNode() : u.node === 'backup' ? 's2' : u.node;
    this.emit({ type: 'build', id, at });
    if (u.config && this.configs(u.node).length > CONFIG_LIMIT) this.toast('warn', 'toast.toomany', 'simplicity', { at });
    this.emit({ type: 'change' });
  }
  remove(id: string) {
    const u = UPGRADES[id];
    if (!u?.config || !this.has(id) || !this.canAct()) return false;
    this.s.owned = this.s.owned.filter((x) => x !== id);
    if (this.configs(u.node).length <= CONFIG_LIMIT) {
      this.misconfig.delete(u.node);
      if (u.legacy) this.badge('simplicity');
    }
    this.emit({ type: 'change' });
    return true;
  }
  misconfigChance(node: string) {
    const extra = this.configs(node).length - CONFIG_LIMIT;
    return extra <= 0 ? 0 : Math.min(0.9, 0.35 * extra + 0.2 * (this.s.over[node] ?? 0));
  }
  private badge(b: Strategy) {
    this.meet(b);
    if (this.s.badges[b]) return;
    this.s.badges[b] = true;
    this.emit({ type: 'badge', id: b });
  }
  private trackCombo() { this.s.peakCombo = Math.max(this.s.peakCombo, this.combo()); }

  // ───────────────────────── waves
  start() { this.s = freshPersist(); this.enterPlan(); }
  private enterPlan() {
    this.snapshot = structuredClone(this.s);
    this.resetRuntime();
    this.meet(WAVES[this.s.wave - 1].concept);
    if (this.s.wave < 4) this.meet('onion');
    this.phase = 'plan';
    this.emit({ type: 'phase', phase: 'plan' });
  }
  private resetRuntime() {
    this.time = 0; this.packets = []; this.drones = []; this.infected.clear(); this.misconfig.clear();
    this.cutUntil = 0; this.backupAt = Infinity; this.backupActive = false; this.down = {}; this.standbyActive.clear();
    this.power = 'on'; this.flood = 0; this.haltedFrac = 0; this.observing = 0; this.spawns = [];
    this.flowT = FLOWS.map((f, i) => (i * f.every) / FLOWS.length);
    this.blackoutUntil = 0; this.upsUntil = 0; this.spreadT = {}; this.containedOnce.clear(); this.honeyBusyUntil = 0;
    this.icmpCount = 0; this.toastAt = {}; this.checkT = 0;
  }
  /** This wave's script, plus attacks aimed at whatever recon exposed last wave. */
  entries(): WaveEntry[] {
    const list = [...WAVES[this.s.wave - 1].entries];
    this.s.exposed.forEach((x, k) => list.push(this.targeted(x, 10 + k * 4, k)));
    return list;
  }
  private targeted(x: { node: 'web' | 'file'; banner: boolean }, at: number, k: number): WaveEntry {
    return {
      id: `x${k}`, at, kind: 'intruder', from: x.node === 'web' ? 'inetN' : 'inetE', target: x.node,
      count: 2, gap: 3, strength: x.banner ? 3 : 2,
    };
  }
  preview(): PreviewItem[] {
    return this.entries().map((entry) => ({ entry, hidden: !!entry.hidden && this.s.intel === 0, covered: this.covered(entry) }));
  }
  /** Would the current build handle this entry? Drives the ticks in the preview. */
  covered(e: WaveEntry): boolean {
    const lane = e.from === 'inetN' ? 'n' : e.from === 'inetW' ? 'w' : e.from === 'inetE' ? 'e' : null;
    const layers = lane ? this.laneTypes(lane).size : 0;
    const inner = this.has('vlan') || this.has('zerotrust');
    switch (e.kind) {
      case 'sniffer': return this.hard(e.cable!);
      case 'intruder': return layers >= (e.strength ?? 1);
      case 'worm': return layers >= 3 || this.has('web_dmz') || inner;
      case 'probe': return this.has(`${e.target}_ports`) && this.has(`${e.target}_banner`) && this.misconfigChance(e.target!) === 0;
      case 'icmp': return this.laneTypes('n').has('router');
      case 'rogue': return this.has('zerotrust') || (e.from === 'byod' && this.hard('wifi'));
      case 'insider': return this.has('zerotrust');
      case 'lookup': return this.has('sinkhole');
      case 'cut': return this.has('stp');
      case 'blackout': return this.has('power_feed');
      case 'routerfail': return this.has('router_standby');
      case 'switchfail': return this.has('switch_standby');
      case 'serverfail': return this.has('file_standby') && this.misconfigChance('file') === 0;
    }
  }
  launch() {
    if (this.phase !== 'plan') return;
    const entries = this.entries();
    this.resetRuntime();
    this.spawns = entries.map((entry) => ({ at: entry.at, entry, left: entry.count ?? 1 }));
    this.phase = 'defend';
    for (const node of new Set(Object.values(UPGRADES).map((u) => u.node))) {
      const p = this.misconfigChance(node);
      if (p <= 0) continue;
      this.s.over[node] = (this.s.over[node] ?? 0) + 1;
      if (this.rnd() < p) {
        this.misconfig.add(node);
        this.toast('breach', 'toast.misconfig', 'simplicity', { at: node });
      }
    }
    this.s.exposed = [];
    if (this.s.wave === 4) this.toast('warn', 'toast.artichoke', 'artichoke', { at: 'ap' });
    this.emit({ type: 'phase', phase: 'defend' });
  }
  /** Replan the same wave. A second attempt starts with a little help. */
  retry() {
    if (this.phase !== 'lost' || !this.snapshot) return;
    const met = this.s.met;
    this.s = structuredClone(this.snapshot);
    this.s.met = met;
    this.s.credits += 60;
    this.s.c = Math.max(this.s.c, 60); this.s.i = Math.max(this.s.i, 60); this.s.a = Math.max(this.s.a, 60);
    this.enterPlan();
  }
  chooseCard(id: string | null) {
    if (this.phase !== 'won') return;
    const card = this.cardChoices.find((x) => x.id === id);
    this.s.wave++;
    if (card) {
      this.s.cards.push(card.id);
      this.meet(card.concept);
      if (card.id === 'tlskit') this.s.freeHarden++;
      if (card.grants) this.grant(card.grants);
    }
    this.cardChoices = [];
    this.enterPlan();
  }
  private dealCards() {
    const next = this.s.wave + 1;
    const pool = CARDS.filter((k) => k.from <= this.s.wave && !this.s.cards.includes(k.id)
      && !(k.grants && (this.has(k.grants) || UPGRADES[k.grants].unlock > next))
      && !(k.id === 'ztmesh' && this.has('zerotrust'))
      && !(k.id === 'tlskit' && this.s.hardened.length >= (next >= 4 ? 4 : 3)));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.cardChoices = pool.slice(0, 3);
  }
  private finish() {
    const w = WAVES[this.s.wave - 1];
    this.s.score += Math.round((this.s.c + this.s.i + this.s.a) * 5);
    this.s.credits += w.income;
    this.packets = []; this.drones = [];
    if (this.s.wave >= WAVES.length) {
      this.phase = 'debrief';
    } else {
      // Game balance, logged in CONCEPT_AUDIT: the team repairs between waves.
      this.s.c = clamp(this.s.c + 12); this.s.i = clamp(this.s.i + 12); this.s.a = clamp(this.s.a + 12);
      this.dealCards();
      this.phase = 'won';
    }
    this.emit({ type: 'phase', phase: this.phase });
  }

  // ───────────────────────── damage and rewards
  private hit(stat: 'c' | 'i' | 'a', v: number, concept: string) {
    this.s[stat] = clamp(this.s[stat] - v);
    if (this.s[stat] <= 0 && this.phase === 'defend') {
      this.lossConcept = concept;
      this.phase = 'lost';
      this.emit({ type: 'phase', phase: 'lost' });
    }
  }
  private breach(stat: 'c' | 'i', v: number, key: string, concept: string, at: string, cable?: CableId) {
    this.s.breaches++; this.s.streak = 0;
    this.emit({ type: 'breach', at, cable });
    this.toast('breach', key, concept, { at, cable });
    this.hit(stat, v, concept);
  }
  private block(kind: ThreatKind, at: string, key: string | null, concept: string, label?: string) {
    this.s.blocked++; this.s.streak++;
    this.trackCombo();
    const value = Math.round(100 * this.combo());
    this.s.score += value;
    this.s.credits += 5;
    this.meet(concept);
    this.emit({ type: 'block', at, kind });
    this.emit({ type: 'score', at, value, label });
    if (key) this.toast('good', key, concept, { at });
  }

  // ───────────────────────── simulation
  private spawnPacket(kind: PacketKind, from: string, target: string, o: Partial<Packet> = {}) {
    this.packets.push({
      id: this.nextId++, kind, node: from, edge: null, rev: false, d: 0, speed: SPEED[kind], target, strength: 1, seen: [], wait: 0,
      internal: false, stage: 'leaf', tamper: false, decoy: false, wobble: this.rnd() * 6.28, ...o,
    });
  }
  private fire(e: WaveEntry, idx: number) {
    const dur = e.duration ?? 0;
    switch (e.kind) {
      case 'sniffer':
        this.drones.push({ id: this.nextId++, cable: e.cable!, t: 0, u: 0.3 + 0.4 * this.rnd(), state: 'in', seenStrong: false });
        break;
      case 'cut':
        this.cutUntil = this.time + dur;
        this.packets = this.packets.filter((p) => p.edge !== 'trunk');
        this.emit({ type: 'hazard', kind: 'cut', on: true });
        if (this.has('stp')) this.backupAt = this.time + 1.2;
        else { this.s.streak = 0; this.toast('breach', 'toast.cut', 'stp', { at: 's2' }); }
        break;
      case 'routerfail': this.fail('router', dur, 'routerfail', this.works('router_standby') ? 1.6 : 0); break;
      case 'switchfail': this.fail('s1', dur, 'switchfail', this.works('switch_standby') ? 1.2 : 0); break;
      case 'serverfail': this.fail('file', dur, 'serverfail', this.works('file_standby') ? 1.2 : 0); break;
      case 'blackout':
        this.emit({ type: 'hazard', kind: 'blackout', on: true });
        this.blackoutUntil = this.time + dur;
        if (this.has('power_feed')) {
          this.power = 'feed';
          this.block('blackout', 'power', 'toast.feed', 'power');
        } else if (this.has('ups')) {
          this.power = 'ups'; this.upsUntil = this.time + 4;
          this.toast('warn', 'toast.ups', 'ups', { at: 'power' });
        } else {
          // Simplification, logged: without a graceful shutdown the restart takes longer.
          this.power = 'off'; this.blackoutUntil += 4; this.s.streak = 0;
          this.toast('breach', 'toast.blackout', 'power', { at: 'power' });
        }
        break;
      case 'insider': this.spawnPacket('insider', e.from!, e.target!, { internal: true }); break;
      case 'lookup': this.spawnPacket('lookup', idx % 2 ? 'hr' : 'finance', 'dns', { internal: true }); break;
      default:
        this.spawnPacket(e.kind, e.from!, e.target!, { strength: e.strength ?? 1, tamper: idx % 2 === 1, internal: e.kind === 'rogue' });
    }
  }
  private fail(node: string, dur: number, kind: ThreatKind, backAfter: number) {
    this.down[node] = { until: this.time + dur, backAt: backAfter ? this.time + backAfter : Infinity };
    this.emit({ type: 'hazard', kind, on: true });
    if (!backAfter) {
      this.s.streak = 0;
      this.meet('spof');
      this.toast('breach', `toast.${kind}`, THREAT_CONCEPT[kind], { at: node });
    }
  }

  step(dt: number) {
    if (this.phase !== 'defend') return;
    this.time += dt;
    this.stepSpawns();
    this.stepHazards(dt);
    this.stepUsers(dt);
    this.stepDrones(dt);
    this.stepInfection(dt);
    for (const p of [...this.packets]) {
      if (this.phase !== 'defend') return;
      if (this.packets.includes(p)) this.stepPacket(p, dt);
    }
    this.stepAvailability(dt);
    if (this.phase === 'defend' && this.time >= WAVES[this.s.wave - 1].minTime && this.quiet()) this.finish();
  }
  private quiet() {
    return this.spawns.length === 0 && this.drones.length === 0 && this.power === 'on' && this.time >= this.cutUntil
      && Object.keys(this.down).length === 0 && this.flood < 0.5 && !this.packets.some((p) => p.kind !== 'user');
  }
  private stepSpawns() {
    for (const s of [...this.spawns]) {
      if (this.time < s.at) continue;
      this.fire(s.entry, (s.entry.count ?? 1) - s.left);
      s.left--;
      s.at += s.entry.gap ?? 1;
    }
    this.spawns = this.spawns.filter((s) => s.left > 0);
  }
  private stepHazards(dt: number) {
    if (this.cutUntil) {
      if (!this.backupActive && this.time >= this.backupAt && this.time < this.cutUntil) {
        this.backupActive = true;
        this.emit({ type: 'reroute' });
        this.block('cut', 's2', 'toast.stp', 'stp');
      }
      if (this.time >= this.cutUntil) {
        this.cutUntil = 0; this.backupAt = Infinity;
        if (this.backupActive) this.toast('info', 'toast.stpback', 'stp', { at: 's2' });
        this.backupActive = false; // Slide 104, step 4: STP blocks the spare link again
        this.packets = this.packets.filter((p) => p.edge !== 'backup');
        this.emit({ type: 'hazard', kind: 'cut', on: false });
      }
    }
    for (const [node, f] of Object.entries(this.down)) {
      const kind: ThreatKind = node === 'router' ? 'routerfail' : node === 's1' ? 'switchfail' : 'serverfail';
      if (this.time >= f.backAt && !this.standbyActive.has(node)) {
        this.standbyActive.add(node);
        this.block(kind, node, `toast.${kind}ok`, THREAT_CONCEPT[kind]);
      }
      if (this.time >= f.until) {
        delete this.down[node];
        this.standbyActive.delete(node);
        this.emit({ type: 'hazard', kind, on: false });
      }
    }
    if (this.power === 'ups' && this.time >= this.upsUntil) {
      this.power = 'off';
      this.toast('info', 'toast.upsoff', 'ups', { at: 'power' });
    }
    if (this.power !== 'on' && this.time >= this.blackoutUntil) {
      this.power = 'on';
      this.emit({ type: 'hazard', kind: 'blackout', on: false });
    }
    this.flood = Math.max(0, this.flood - dt * 2.5);
    this.observing = Math.max(0, this.observing - dt);
  }
  private stepUsers(dt: number) {
    FLOWS.forEach((f, k) => {
      if (f.unlock > this.s.wave) return;
      this.flowT[k] -= dt;
      if (this.flowT[k] > 0) return;
      this.flowT[k] = f.every;
      const to = this.resolve(f.to);
      if (this.nodeUp(f.from) && this.route(f.from, to)) this.spawnPacket('user', f.from, to);
    });
  }
  private stepDrones(dt: number) {
    for (const d of this.drones) {
      const before = d.t;
      d.t += dt;
      const def = CABLES[d.cable];
      if (d.state === 'in' && d.t > 2) { d.state = 'sniff'; d.t = 0; continue; }
      if (d.state !== 'sniff') continue;
      if (this.hard(d.cable)) {
        d.seenStrong = true;
        if (d.t > 1.2) {
          d.state = 'out'; d.t = 0;
          this.block('sniffer', def.hover, 'toast.cipher', def.concept, 'pop.encrypted');
        }
        continue;
      }
      if (before === 0 || Math.floor(d.t / 3) !== Math.floor(before / 3)) {
        if (before === 0) this.s.breaches++; // one drone is one breach, however long it listens
        this.s.streak = 0;
        this.emit({ type: 'breach', at: def.hover, cable: d.cable });
        this.toast('breach', `toast.sniff.${d.cable}`, def.concept, { at: def.hover, cable: d.cable });
      }
      this.hit('c', 1.6 * dt, def.concept);
      if (d.t > 7) { d.state = 'out'; d.t = 0; }
    }
    this.drones = this.drones.filter((d) => !(d.state === 'out' && d.t > 1.6));
  }
  private infect(node: string) {
    if (this.infected.has(node)) return;
    this.infected.add(node);
    this.spreadT[node] = this.time + 2.6;
    const web = node === 'webDmz' || node === 'webLan';
    this.breach('i', node === 'vault' ? 12 : 5, web ? 'toast.worm' : 'toast.spread', web ? 'dmz' : 'vlan', node);
  }
  private stepInfection(dt: number) {
    for (const node of [...this.infected]) {
      this.hit('i', 0.22 * dt, 'vlan');
      if (this.time < (this.spreadT[node] ?? Infinity)) continue;
      if (node === 'webDmz' || this.has('vlan') || this.has('zerotrust')) {
        this.spreadT[node] = Infinity;
        if (this.containedOnce.has(node)) continue;
        this.containedOnce.add(node);
        const how = node === 'webDmz' ? 'dmz' : this.has('zerotrust') ? 'zerotrust' : 'vlan';
        this.badge('limiting');
        this.block('worm', node, how === 'dmz' ? 'toast.dmz' : how === 'zerotrust' ? 'toast.zt' : 'toast.vlan', how);
        continue;
      }
      this.spreadT[node] = this.time + 5;
      const moving = new Set(this.packets.filter((p) => p.kind === 'worm').map((p) => p.target));
      const next = WORM_ORDER.find((x) => !this.infected.has(x) && !moving.has(x));
      if (next) this.spawnPacket('worm', node, next, { internal: true, strength: 99 });
    }
  }
  private stepAvailability(dt: number) {
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.2;
      const flows = FLOWS.filter((f) => f.unlock <= this.s.wave);
      const dead = flows.filter((f) => {
        const to = this.resolve(f.to);
        return !this.nodeUp(f.from) || !this.route(f.from, to);
      }).length;
      this.haltedFrac = dead / flows.length;
      if (this.flood > FLOOD_LIMIT) this.haltedFrac = Math.max(this.haltedFrac, 0.5);
      if (this.haltedFrac > 0) this.meet('fivenines');
    }
    if (this.haltedFrac > 0) {
      this.s.downtime += this.haltedFrac * DOWNTIME_PER_SEC * dt;
      this.hit('a', this.haltedFrac * AVAIL_PER_SEC * dt, this.flood > FLOOD_LIMIT ? 'icmp' : 'spof');
    }
    this.s.peakA = Math.max(this.s.peakA, this.s.a);
  }

  private kill(p: Packet) { const k = this.packets.indexOf(p); if (k >= 0) this.packets.splice(k, 1); }

  private stepPacket(p: Packet, dt: number) {
    if (!p.edge) {
      const path = this.route(p.node, this.resolve(p.target));
      if (!path?.length) {
        p.wait += dt;
        if (p.wait > (p.kind === 'user' ? 5 : 14)) this.kill(p);
        return;
      }
      p.wait = 0;
      p.edge = path[0];
      p.rev = EDGE[p.edge].b === p.node;
      p.d = 0;
    }
    // A flood slows legitimate traffic down.
    p.d += p.speed * dt * (p.kind === 'user' && this.flood > FLOOD_LIMIT ? 0.35 : 1);
    if (p.d < EDGE_LEN[p.edge]) return;
    p.node = p.rev ? EDGE[p.edge].a : EDGE[p.edge].b;
    p.edge = null;
    p.d = 0;
    this.arrive(p);
  }

  private arrive(p: Packet) {
    const at = p.node;
    if (p.kind === 'user') {
      if (at !== this.resolve(p.target)) return;
      this.kill(p);
      this.s.credits += 1; this.s.score += 5; this.s.a = clamp(this.s.a + 0.06);
      this.emit({ type: 'deliver', at });
      return;
    }
    if (NODE[at].kind === 'slot') { this.inspect(p, at as SlotId); return; }

    if (at === 'nj' && !p.decoy && (p.kind === 'probe' || p.kind === 'worm') && this.has('honeypot')) {
      // One decoy observes one attacker at a time; a honeynet (card) takes them all.
      if (this.s.cards.includes('honeynet') || this.time >= this.honeyBusyUntil) {
        this.honeyBusyUntil = this.time + 8;
        p.decoy = true;
        p.target = 'honeypot';
        return;
      }
    }
    if (p.decoy && at === 'honeypot') { this.observe(p); return; }
    if (p.kind === 'rogue' && at === 'ap' && this.hard('wifi')) {
      this.kill(p);
      this.block('rogue', at, 'toast.wpa3', 'wpa3', 'pop.encrypted');
      return;
    }
    const inSwitch = at === 's1' || at === 's2' || at === 's3';
    if (p.internal && inSwitch && p.kind !== 'lookup' && this.has('zerotrust')) {
      this.kill(p);
      this.badge('limiting');
      this.block(p.kind as ThreatKind, at, p.kind === 'insider' ? 'toast.insiderok' : 'toast.zt', 'zerotrust');
      return;
    }
    if (p.kind === 'insider' && inSwitch && this.has('vlan')) {
      this.kill(p);
      this.badge('limiting');
      this.hit('c', 2, 'zerotrust');
      this.block('insider', at, 'toast.insidervlan', 'vlan');
      return;
    }
    if (at !== this.resolve(p.target)) return;

    switch (p.kind) {
      case 'icmp':
        this.kill(p);
        this.flood += 1;
        if (this.flood > FLOOD_LIMIT) { this.s.streak = 0; this.toast('breach', 'toast.flood', 'icmp', { at }); }
        break;
      case 'worm': this.kill(p); this.infect(at); break;
      case 'probe': this.kill(p); this.scan(at === 'file' ? 'file' : 'web', at); break;
      case 'lookup':
        this.kill(p);
        if (this.works('sinkhole')) this.block('lookup', at, 'toast.sinkhole', 'sinkhole');
        else this.breach('i', 4, 'toast.lookup', 'sinkhole', at);
        break;
      default: this.infiltrate(p, at);
    }
  }
  private observe(p: Packet) {
    this.kill(p);
    this.observing = 5;
    this.emit({ type: 'observe', at: 'honeypot' });
    this.s.credits += 10;
    const first = this.s.intel === 0;
    this.s.intel++;
    this.block(p.kind as ThreatKind, 'honeypot', 'toast.honey', 'honeypot', 'pop.intel');
    if (first) this.emit({ type: 'intel' });
  }

  /** A leaf is reached. Unless access is limited, the attacker then goes for the heart. */
  private infiltrate(p: Packet, at: string) {
    const stat = p.tamper ? 'i' : 'c';
    if (at === 'vault') {
      this.kill(p);
      const [key, concept] = p.kind === 'insider' ? ['toast.insider', 'zerotrust'] : p.kind === 'rogue' ? ['toast.heart', 'artichoke'] : ['toast.vault', 'asset'];
      this.breach(stat, 9, key, concept, at);
      return;
    }
    if (at === 'webDmz') {
      this.kill(p);
      this.badge('limiting');
      this.breach(stat, 3, 'toast.webhit', 'layering', at);
      return;
    }
    const [key, concept] = p.kind === 'rogue' ? ['toast.leaf', 'artichoke'] : p.kind === 'insider' ? ['toast.insider', 'zerotrust']
      : at === 'webLan' ? ['toast.weblan', 'pivot'] : ['toast.filehit', 'layering'];
    this.breach(stat, 4, key, concept, at);
    if (this.phase !== 'defend') return;
    if (this.has('vlan') || this.has('zerotrust')) {
      this.kill(p);
      this.badge('limiting');
      this.toast('good', 'toast.vlan', this.has('vlan') ? 'vlan' : 'zerotrust', { at });
      return;
    }
    p.stage = 'heart'; p.target = 'vault'; p.internal = true;
  }

  private inspect(p: Packet, slot: SlotId) {
    const t = this.s.towers[slot];
    if (!t || p.kind === 'probe') return;
    if (p.kind === 'icmp') {
      if (t !== 'router' || this.icmpCount++ % 6 === 5) return;
      this.kill(p);
      if (this.icmpCount === 12) this.block('icmp', slot, 'toast.icmpok', 'icmp');
      else this.emit({ type: 'block', at: slot, kind: 'icmp' });
      return;
    }
    if (p.seen.includes(t)) {
      this.s.streak = 0;
      this.toast('warn', 'toast.same', 'diversity', { at: slot });
      return;
    }
    p.seen.push(t);
    p.strength--;
    if (p.strength > 0) { this.emit({ type: 'peel', at: slot }); return; }
    this.kill(p);
    const diverse = p.seen.length >= 2;
    if (this.laneTypes(this.laneOf(slot)).size >= 2) this.badge('layering');
    if (diverse) this.badge('diversity');
    this.block(p.kind as ThreatKind, slot, diverse ? 'toast.layered' : null, diverse ? 'diversity' : TOWERS[t].concept, diverse ? 'pop.layered' : undefined);
  }

  private scan(node: 'web' | 'file', at: string) {
    const ports = this.works(`${node}_ports`);
    const banner = this.works(`${node}_banner`);
    this.meet('portscan');
    if (ports && banner) {
      this.badge('obscurity');
      this.block('probe', at, 'toast.noscan', 'obscurity');
      return;
    }
    this.s.streak = 0;
    this.emit({ type: 'breach', at });
    this.toast('breach', ports ? 'toast.banner' : 'toast.ports', ports ? 'obscurity' : 'closeports', { at });
    if (this.s.exposed.some((x) => x.node === node)) return;
    const x = { node, banner: !banner };
    this.s.exposed.push(x);
    // The final wave has no "next wave", so attackers use the intel straight away.
    if (this.s.wave >= WAVES.length) {
      const entry = this.targeted(x, this.time + 8, 9);
      this.spawns.push({ at: entry.at, entry, left: entry.count! });
    }
  }
}
