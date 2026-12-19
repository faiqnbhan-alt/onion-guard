import type { Game } from '../game/Game';
import type { Pick, World } from '../engine/World';
import { t } from '../i18n';

interface Step {
  key: string;
  /** DOM id to highlight, or a 3D anchor. */
  el?: string;
  at?: string;
  /** Tutorial step number shown to the player. */
  n?: number;
  done: (g: Game, sel: Pick | null) => boolean;
  /** Action prefixes allowed while this step is showing. */
  allow?: string[];
}

const isSel = (s: Pick | null, test: (id: string) => boolean) => !!s && test(s.id);
const TUTORIAL: Step[] = [
  { key: 'tut.cable', el: 'pill-telnet', n: 1, allow: ['select:cable:wA'], done: (g, s) => g.hard('telnet') || isSel(s, (id) => /^w[0ABC]$/.test(id)) },
  { key: 'tut.harden', el: 'buy-harden', n: 1, allow: ['harden:telnet'], done: (g) => g.hard('telnet') },
  { key: 'tut.slot', at: 'n2', n: 2, allow: ['select:slot:n2'], done: (g, s) => !!g.s.towers.n2 || isSel(s, (id) => id === 'n2') },
  { key: 'tut.tower', el: 'tower-firewall', n: 2, allow: ['tower:n2:firewall'], done: (g) => !!g.s.towers.n2 },
  { key: 'tut.launch', el: 'launchbtn', n: 3, allow: ['launch', 'select', 'harden', 'tower', 'close', 'focus'], done: (g) => g.phase !== 'plan' },
];
/** One short spotlight per new tool, the first time it unlocks. */
const NEW: Record<number, Step[]> = {
  2: [spot('web_dmz', 'webLan', ['webLan']), spot('vlan', 's1', ['s1'])],
  3: [spot('stp', 'backup', ['backup', 'trunk']), spot('router_standby', 'router', ['router']), spot('power_feed', 'power', ['power'])],
  4: [{ key: 'sp.wifi', el: 'pill-wifi', done: (g, s) => g.hard('wifi') || isSel(s, (id) => id === 'ap' || id === 'wifi0') },
    spot('zerotrust', 's1', ['s1']), spot('file_ports', 'file', ['file']), spot('honeypot', 'honeypot', ['honeypot'])],
  5: [spot('sinkhole', 'dns', ['dns'])],
};
function spot(id: string, at: string, ids: string[]): Step {
  return { key: `sp.${id}`, at, done: (g, s) => g.has(id) || isSel(s, (x) => ids.includes(x)) };
}

export class Tutorial {
  private steps: Step[] = [];
  private i = 0;
  private hole: HTMLElement;
  private coach: HTMLElement;
  private shown = -1;

  constructor(private root: HTMLElement, private game: Game, private world: World, private canSkip: () => boolean) {
    this.hole = document.createElement('div');
    this.hole.className = 'hole';
    this.coach = document.createElement('div');
    this.coach.className = 'coach';
    this.coach.setAttribute('role', 'status');
    root.append(this.hole, this.coach);
    this.stop();
  }
  get active() { return this.i < this.steps.length; }
  private get forced() { return this.active && !!this.steps[this.i].n; }

  startTutorial() { this.begin(TUTORIAL); }
  startWave(n: number) { this.begin((NEW[n] ?? []).filter((s) => !s.done(this.game, null))); }
  private begin(s: Step[]) { this.steps = s; this.i = 0; this.shown = -1; }
  next() { this.i++; this.shown = -1; }
  stop() { this.steps = []; this.i = 0; this.shown = -1; this.root.hidden = true; }
  relabel() { this.shown = -1; }

  /** During the required tutorial only the highlighted action works. */
  allows(act: string) {
    if (!this.forced) return true;
    if (/^(lang|mute|low|got|skiptut)/.test(act)) return true;
    return (this.steps[this.i].allow ?? []).some((a) => act.startsWith(a));
  }

  update(sel: Pick | null) {
    while (this.active && this.steps[this.i].done(this.game, sel)) this.next();
    this.root.hidden = !this.active || (this.game.phase !== 'plan');
    if (this.root.hidden) return;
    const s = this.steps[this.i];
    if (this.shown !== this.i) {
      this.shown = this.i;
      this.hole.className = `hole ${s.n ? '' : 'soft'}`;
      this.coach.innerHTML = `${s.n ? `<div class="text-[13px] font-semibold opacity-70">${t('tut.step', { n: s.n })}</div>` : ''}<div class="text-[17px] font-semibold leading-snug">${t(s.key)}</div>
        ${s.n ? (this.canSkip() ? `<button class="mt-2 underline text-[14px]" data-act="skiptut">${t('tut.skip')}</button>` : '') : `<button class="mt-2 rounded bg-ink text-text px-3 py-1.5 font-semibold" data-act="got">${t('tut.got')}</button>`}`;
    }
    let x = innerWidth / 2, y = innerHeight / 2, w = 70, h = 70;
    const target = s.el ? document.getElementById(s.el) : null;
    if (target) {
      const r = target.getBoundingClientRect();
      x = r.left + r.width / 2; y = r.top + r.height / 2; w = r.width + 16; h = r.height + 16;
    } else if (s.at) {
      const p = this.world.project(this.world.anchor(s.at, 0.6));
      x = p.x; y = p.y; w = h = 84;
    }
    Object.assign(this.hole.style, { left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: `${w}px`, height: `${h}px` });
    const cw = this.coach.offsetWidth, ch = this.coach.offsetHeight;
    // Beside tall or edge-hugging targets, otherwise below or above.
    let cx = x - cw / 2;
    let cy = y + h / 2 + 18;
    if (cy + ch > innerHeight - 10) cy = y - h / 2 - ch - 18;
    if (w > 230 && x > innerWidth * 0.6 && x - w / 2 - cw - 18 > 10) { cx = x - w / 2 - cw - 18; cy = y - ch / 2; }
    this.coach.style.left = `${Math.max(12, Math.min(innerWidth - cw - 12, cx))}px`;
    this.coach.style.top = `${Math.max(12, Math.min(innerHeight - ch - 12, cy))}px`;
  }
}
