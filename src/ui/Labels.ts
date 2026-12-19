import * as THREE from 'three';
import { CABLES, type CableId } from '../data/arena';
import type { Game } from '../game/Game';
import type { World } from '../engine/World';
import { edgePoint } from '../engine/layout';
import { t } from '../i18n';
import { badgeLine, entryTitle, logical, nodeLabelIds, threatXray } from './views';

const HEIGHT: Record<string, number> = { vault: 4.3, file: 3.1, webLan: 2.9, webDmz: 2.9, honeypot: 2.7, inetE: 3.2, inetW: 2.7 };
/** Cable labels sit beside their cable, clear of the tower slots. */
const OFFSET: Record<CableId, THREE.Vector3> = {
  telnet: new THREE.Vector3(0, 0.9, 0), http: new THREE.Vector3(-3, 0.2, 0), ftp: new THREE.Vector3(0, 0.9, 0), wifi: new THREE.Vector3(0, 0.6, 0),
};

/** DOM text pinned to 3D positions: node names, cable protocols, threat warnings, score popups and the packet X-ray. */
export class Labels {
  private items = new Map<string, { el: HTMLElement; pos: () => THREE.Vector3 }>();
  private xray: { el: HTMLElement; id: string; until: number } | null = null;
  private tmp = new THREE.Vector3();

  constructor(private root: HTMLElement, private game: Game, private world: World) {}

  private make(id: string, html: string, cls: string, pos: () => THREE.Vector3, act?: string) {
    const el = document.createElement(act ? 'button' : 'div');
    el.className = `lbl ${cls}`;
    el.innerHTML = html;
    if (act) el.dataset.act = act;
    this.root.append(el);
    this.items.set(id, { el, pos });
    return el;
  }

  rebuild() {
    for (const { el } of this.items.values()) el.remove();
    this.items.clear();
    const g = this.game;
    if (g.phase === 'title' || g.phase === 'debrief') return;

    const warns: Record<string, string[]> = {};
    if (g.phase === 'plan') {
      for (const p of g.preview()) {
        if (p.hidden) continue;
        const e = p.entry;
        const at = e.kind === 'cut' ? 'trunk' : e.kind === 'blackout' ? 'power' : e.kind === 'routerfail' ? 'router' : e.kind === 'switchfail' ? 's1'
          : e.kind === 'serverfail' ? 'file' : e.cable ? `c:${e.cable}` : e.from!;
        const name = e.cable || ['cut', 'blackout', 'routerfail', 'switchfail', 'serverfail'].includes(e.kind) ? t(`th.${e.kind}`) : entryTitle(e, g);
        (warns[at] ??= []).push(`<span class="warn ${p.covered ? 'ok' : ''}">${name}${e.count && e.kind !== 'icmp' ? ` ×${e.count}` : ''}</span>`);
      }
    }
    const w = (id: string) => (warns[id] ?? []).join('');

    for (const id of nodeLabelIds) {
      if (!g.nodeVisible(id)) continue;
      const status = g.infected.has(id) ? ['nd.infected', '#c22a8c'] : !g.nodeUp(id) && id !== 'power' ? ['nd.down', '#b3202c']
        : g.misconfig.has(logical(id)) ? ['nd.misconfig', '#9a5b00'] : g.standbyActive.has(id) ? ['nd.standby', '#0c6b7a'] : null;
      const name = id === 'inetW' || id === 'inetE' ? '' : t(`nd.${logical(id)}`);
      const html = `${id === 'byod' ? w(id) : ''}${name}${status ? `<em style="background:${status[1]}">${t(status[0])}</em>` : ''}${id === 'byod' ? '' : w(id)}`;
      if (html) this.make(id, html, 'lbl-node', () => {
        const v = this.world.anchor(id, HEIGHT[id] ?? 2.5);
        // Pull the side entrances' warnings inward, away from the panels.
        if (id === 'inetE') v.x -= 3.9; else if (id === 'inetW') v.x += 1.2;
        return v;
      });
    }
    for (const c of Object.keys(CABLES) as CableId[]) {
      const d = CABLES[c];
      if (d.unlock > g.s.wave) continue;
      const strong = g.hard(c);
      const pin = () => { edgePoint(d.tag, 0.5, this.tmp); return this.tmp.clone().add(OFFSET[c]); };
      const el = this.make(`c:${c}`, strong ? d.strong : d.weak, `pill ${strong ? 'strong' : 'weak'}`, pin, `select:cable:${d.hover}`);
      el.id = `pill-${c}`;
      if (warns[`c:${c}`]) this.make(`cw:${c}`, w(`c:${c}`), 'lbl-node', () => pin().setY(pin().y - 1.6));
    }
    if (warns.trunk) this.make('trunkw', w('trunk'), 'lbl-node', () => this.world.anchor('trunk'));
    if (g.s.wave >= 3) {
      this.make('stp', g.has('stp') ? `STP ${g.backupActive ? '▶' : '■'}` : '+ STP', `pill stp ${g.backupActive ? 'live' : ''}`, () => { edgePoint('backup', 0.3, this.tmp); return this.tmp.clone().setY(this.tmp.y + 0.5); }, 'select:cable:backup').id = 'pill-stp';
    }
  }

  popup(at: string, value: number, label?: string) {
    const el = document.createElement('div');
    el.className = 'lbl pop';
    el.innerHTML = `<span>${value ? `+${value}` : ''}${label ? `<small>${t(label)}</small>` : ''}</span>`;
    this.root.append(el);
    const pos = this.world.anchor(at, 2);
    const key = `pop${Math.random()}`;
    this.items.set(key, { el, pos: () => pos });
    setTimeout(() => { el.remove(); this.items.delete(key); }, 1300);
  }

  inspectPacket(id: string) {
    const hit = this.world.track(id);
    if (!hit) return;
    this.xray?.el.remove();
    const el = document.createElement('div');
    el.className = 'lbl xray';
    el.innerHTML = badgeLine(threatXray(hit.kind)).replace(/text-mute|text-line/g, 'opacity-70');
    this.root.append(el);
    this.xray = { el, id, until: performance.now() + 4500 };
  }

  update() {
    for (const { el, pos } of this.items.values()) this.put(el, pos());
    if (this.xray) {
      const hit = performance.now() < this.xray.until ? this.world.track(this.xray.id) : null;
      if (hit) this.put(this.xray.el, hit.pos.clone().setY(hit.pos.y + 0.9));
      else { this.xray.el.remove(); this.xray = null; }
    }
  }
  private put(el: HTMLElement, v: THREE.Vector3) {
    const s = this.world.project(v);
    el.style.visibility = s.on ? '' : 'hidden';
    el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}
