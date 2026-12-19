import './style.css';
import { EDGE, type CableId, type SlotId } from './data/arena';
import type { TowerType } from './data/upgrades';
import { QUIZ } from './data/quiz';
import { FpsProbe, webglAvailable } from './engine/Quality';
import { Sfx } from './engine/Sfx';
import { World, type Pick } from './engine/World';
import { Game } from './game/Game';
import type { GameEvent, PreviewItem } from './game/types';
import { cTag, getLang, onLang, setLang, t, type Lang } from './i18n';
import { STR } from './i18n/strings';
import { Labels } from './ui/Labels';
import { Tutorial } from './ui/Tutorial';
import { debriefHtml, lostHtml, newQuiz, noWebglHtml, quizHtml, quizScore, titleHtml, wonHtml, type QuizState, type WaveReport } from './ui/overlays';
import { downloadCsv, loadRuns, saveRun } from './ui/results';
import { hudHtml, inspectorHtml, masteryHtml, planHtml } from './ui/views';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

class App {
  game = new Game();
  world: World;
  sfx = new Sfx();
  labels: Labels;
  tutorial: Tutorial;
  private speed = 1;
  private sel: Pick | null = null;
  private focus: PreviewItem | null = null;
  private quiz: QuizState | null = null;
  private before: QuizState | null = null;
  private after: QuizState | null = null;
  private report: WaveReport = { blocked: 0, breaches: 0, problems: [] };
  private retries = 0;
  private acc = 0;
  private last = performance.now();
  private hudT = 0;
  private dirty = true;
  private shown = { c: 100, i: 100, a: 100 };
  private labelKey = '';
  private probe: FpsProbe;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    ui.innerHTML = `
      <div id="labels" class="absolute inset-0 overflow-hidden"></div>
      <div id="game" hidden>
        <header id="hud" class="absolute top-0 left-0 right-0 flex gap-2 p-3 items-stretch flex-wrap"></header>
        <aside id="side" class="panel absolute left-3 top-[96px] w-[306px] max-h-[calc(100vh-170px)] flex flex-col"></aside>
        <aside id="inspector" class="panel absolute right-3 top-[96px] w-[326px] max-h-[calc(100vh-182px)] flex flex-col" hidden></aside>
        <div id="mastery" class="absolute left-3 bottom-3 flex flex-wrap gap-2 items-center"></div>
        <div id="launch" class="absolute right-3 bottom-3"></div>
      </div>
      <div id="toasts" class="absolute flex flex-col gap-2" role="status" aria-live="polite"></div>
      <div id="coachroot" class="absolute inset-0 overflow-hidden" hidden></div>
      <div id="overlay"></div>`;
    this.world = new World(canvas, this.game);
    this.labels = new Labels($('labels'), this.game, this.world);
    this.tutorial = new Tutorial($('coachroot'), this.game, this.world, () => loadRuns().length > 0);
    const saved = store.get('og.low');
    if (saved) this.world.setLow(saved === '1');
    this.world.frameArena();
    this.probe = new FpsProbe((slow) => {
      if (slow && !this.world.low && store.get('og.low') === null) { this.world.setLow(true); this.note('hud.low.on'); this.dirty = true; }
    });

    this.game.on((e) => this.onEvent(e));
    onLang(() => { this.dirty = true; this.labelKey = ''; this.tutorial.relabel(); this.overlay(); });
    ui.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (b && !(b as HTMLButtonElement).disabled) this.act(b.dataset.act!);
    });
    this.bindCanvas(canvas);
    let width = innerWidth; // phone address bars change only the height: keep the player's camera then
    addEventListener('resize', () => { this.world.resize(); if (innerWidth !== width) { width = innerWidth; this.world.frameArena(); } });
    addEventListener('keydown', (e) => this.onKey(e));
    this.overlay();
    requestAnimationFrame((n) => this.frame(n));
  }

  // ───────────────────────── input
  private bindCanvas(cv: HTMLCanvasElement) {
    let down: { x: number; y: number } | null = null;
    cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; this.sfx.unlock(); });
    cv.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // that was a camera drag
      if (!this.game.canAct()) return;
      const p = this.world.pick(e.clientX, e.clientY, this.game.phase === 'defend');
      if (!p) { this.act('close'); return; }
      if (p.type === 'packet') { this.sfx.click(); this.labels.inspectPacket(p.id); return; }
      this.act(`select:${p.type}:${p.type === 'cable' && /^w[0BC]$/.test(p.id) ? 'wA' : p.id}`);
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.buttons || !this.game.canAct()) return;
      cv.style.cursor = this.world.pick(e.clientX, e.clientY, this.game.phase === 'defend') ? 'pointer' : 'grab';
    });
  }
  private onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const busy = (e.target as HTMLElement).tagName === 'BUTTON';
    if (e.key === ' ' && !busy && this.game.phase === 'defend') { e.preventDefault(); this.act(`speed:${this.speed ? 0 : 1}`); }
    else if (e.key === '1' || e.key === '2') this.act(`speed:${e.key}`);
    else if (e.key === 'Escape') this.act('close');
    else if (e.key === 'm') this.act('mute');
  }

  act(a: string) {
    this.sfx.unlock();
    if (!this.tutorial.allows(a)) return;
    const [cmd, x, y] = a.split(':');
    const g = this.game;
    switch (cmd) {
      case 'start': this.quiz = newQuiz('pre'); this.overlay(); break;
      case 'skipquiz': this.quiz = null; this.before = null; this.beginGame(); break;
      case 'answer': this.answer(Number(x)); break;
      case 'lang': setLang((x as Lang | undefined) ?? (getLang() === 'en' ? 'bm' : 'en')); break;
      case 'mute': this.sfx.setMuted(!this.sfx.muted); this.dirty = true; break;
      case 'low': this.probe.done = true; this.world.setLow(!this.world.low); store.set('og.low', this.world.low ? '1' : '0'); this.note(this.world.low ? 'hud.low.on' : 'hud.low.off'); this.dirty = true; break;
      case 'speed':
        this.speed = Number(x); this.dirty = true;
        if (this.speed === 0 && g.phase === 'defend') this.note('hud.paused');
        break;
      case 'select': this.select({ type: x as Pick['type'], id: y }); break;
      case 'close': this.select(null); this.setFocus(null); break;
      case 'focus': { const p = g.preview()[Number(x)]; this.setFocus(this.focus?.entry.id === p.entry.id ? null : p); break; }
      case 'harden': this.did(g.harden(x as CableId)); break;
      case 'tower': this.did(g.build(x as SlotId, y as TowerType)); break;
      case 'sell': this.did(g.sell(x as SlotId)); break;
      case 'buy': this.did(g.buy(x)); break;
      case 'remove': this.did(g.remove(x)); break;
      case 'launch': this.select(null); this.setFocus(null); if (this.speed === 0) this.speed = 1; g.launch(); break;
      case 'got': this.tutorial.next(); break;
      case 'skiptut': this.tutorial.stop(); break;
      case 'card': this.sfx.place(); g.chooseCard(x === 'none' ? null : x); break;
      case 'retry': this.retries++; g.retry(); break;
      case 'csv': downloadCsv(); break;
      case 'again': this.quiz = this.before = this.after = null; this.retries = 0; this.world.reset(); this.world.frameArena(); this.quiz = newQuiz('pre'); this.overlay(); break;
    }
  }
  private did(ok: boolean) { if (ok) this.sfx.place(); this.dirty = true; }
  private select(p: Pick | null) {
    if (p?.type === 'cable' && !EDGE[p.id]) return;
    if (p) this.sfx.click();
    this.sel = p;
    this.world.setSelected(p);
    this.dirty = true;
  }
  private setFocus(p: PreviewItem | null) { this.focus = p; this.world.setFocus(p); this.dirty = true; }

  // ───────────────────────── quiz and flow
  private answer(k: number) {
    const q = this.quiz;
    if (!q || q.locked) return;
    q.answers.push(k);
    q.locked = true;
    if (q.phase === 'post') { if (k === 0) this.sfx.chime(3); else this.sfx.alarm(); } else this.sfx.click();
    this.overlay();
    setTimeout(() => {
      q.locked = false;
      if (++q.q < QUIZ.length) { this.overlay(); return; }
      this.quiz = null;
      if (q.phase === 'pre') { this.before = q; this.beginGame(); } else this.finishRun(q);
    }, q.phase === 'pre' ? 320 : k === 0 ? 1300 : 2600);
  }
  private beginGame() {
    $('game').hidden = false;
    this.retries = 0;
    this.shown = { c: 100, i: 100, a: 100 };
    this.game.start();
    this.world.frameArena();
    this.tutorial.startTutorial();
  }
  private finishRun(q: QuizState) {
    this.after = q;
    const s = this.game.s;
    const marks = (z: QuizState | null) => (z ? z.answers.map((a) => (a === 0 ? '1' : '0')).join(' ') : '');
    saveRun({
      lang: getLang(), before: this.before ? quizScore(this.before) : null, after: quizScore(q), beforeAnswers: marks(this.before), afterAnswers: marks(q),
      score: s.score, peakAvailability: Math.round(s.peakA * 10) / 10, peakCombo: s.peakCombo, downtimeMin: Math.round(s.downtime * 100) / 100,
      mastery: Object.values(s.badges).filter(Boolean).length, retries: this.retries,
    });
    this.overlay();
  }

  private onEvent(e: GameEvent) {
    this.world.onEvent(e);
    switch (e.type) {
      case 'phase':
        this.dirty = true; this.labelKey = '';
        if (e.phase === 'defend') this.report = { blocked: this.game.s.blocked, breaches: this.game.s.breaches, problems: [] };
        if (e.phase === 'won' || e.phase === 'lost' || e.phase === 'debrief') {
          this.sfx.blackout(false);
          this.report.blocked = this.game.s.blocked - this.report.blocked;
          this.report.breaches = this.game.s.breaches - this.report.breaches;
          this.select(null);
          if (e.phase === 'lost') this.sfx.alarm(); else this.sfx.badge();
        }
        if (e.phase === 'debrief') this.quiz = newQuiz('post');
        if (e.phase === 'plan') { $('toasts').innerHTML = ''; if (this.game.s.wave > 1) this.tutorial.startWave(this.game.s.wave); }
        this.overlay();
        break;
      case 'change': this.dirty = true; this.labelKey = ''; break;
      case 'toast':
        if (e.tone === 'breach') {
          this.report.problems = [...this.report.problems.filter((p) => p.key !== e.key), { key: e.key, concept: e.concept }];
          this.sfx.alarm();
        }
        this.toast(e.key, e.tone, e.concept);
        break;
      case 'score': this.labels.popup(e.at, e.value, e.label); if (e.value) this.sfx.chime(this.game.combo()); break;
      case 'block': if (e.kind === 'icmp') this.sfx.zap(); else this.sfx.shield(); break;
      case 'peel': this.labels.popup(e.at, 0, 'pop.peel'); this.sfx.zap(); break;
      case 'badge': {
        this.sfx.badge(); this.toast('toast.badge', 'good', e.id); this.dirty = true;
        requestAnimationFrame(() => requestAnimationFrame(() => $(`badge-${e.id}`)?.classList.add('fresh')));
        break;
      }
      case 'intel': this.toast('toast.intel', 'info', 'honeypot'); this.dirty = true; break;
      case 'hazard': if (e.kind === 'blackout') this.sfx.blackout(e.on && this.game.power !== 'feed'); break;
      default:
    }
  }
  private note(key: string) { this.toast(key, 'info'); }
  private toast(key: string, tone: string, concept?: string) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = `panel toast ${tone === 'warn' ? 'warn-t' : tone}`;
    el.innerHTML = `<p>${t(key)}</p>${concept ? `<span class="tag">${cTag(concept)}</span>` : ''}`;
    box.append(el);
    while (box.children.length > 3) box.firstElementChild!.remove();
    setTimeout(() => el.remove(), tone === 'breach' || tone === 'warn' ? 5200 : 3600);
  }

  // ───────────────────────── drawing the DOM
  private overlay() {
    const g = this.game;
    const el = $('overlay');
    const html = this.quiz ? quizHtml(this.quiz)
      : g.phase === 'title' ? titleHtml()
        : g.phase === 'won' ? wonHtml(g, this.report)
          : g.phase === 'lost' ? lostHtml(g, this.report)
            : g.phase === 'debrief' && this.after ? debriefHtml(g, this.before ? quizScore(this.before) : null, quizScore(this.after), loadRuns()) : '';
    el.innerHTML = html;
    if (html) $('toasts').innerHTML = '';
    $('toasts').classList.toggle('mid', g.phase !== 'defend');
    $('game').hidden = g.phase === 'title' || g.phase === 'debrief';
  }
  private draw() {
    this.dirty = false;
    const g = this.game;
    if (!g.canAct() && g.phase !== 'won' && g.phase !== 'lost') return;
    $('hud').innerHTML = hudHtml({ speed: this.speed, muted: this.sfx.muted, low: this.world.low });
    $('mastery').innerHTML = masteryHtml(g);
    const side = $('side');
    const top = side.querySelector('.scroll')?.scrollTop ?? 0;
    side.hidden = g.phase !== 'plan';
    if (g.phase === 'plan') { side.innerHTML = planHtml(g, this.focus); side.querySelector('.scroll')!.scrollTop = top; }
    const ins = $('inspector');
    ins.hidden = !this.sel || !g.canAct();
    if (!ins.hidden) {
      const st = ins.querySelector('.scroll')?.scrollTop ?? 0;
      ins.innerHTML = inspectorHtml(g, this.sel!);
      ins.querySelector('.scroll')!.scrollTop = st;
    }
    $('launch').innerHTML = g.phase === 'plan' ? `<button class="btn btn-go cond !text-[21px] !px-8 !min-h-[50px] shadow-xl" id="launchbtn" data-act="launch">${t('plan.launch', { n: g.s.wave })}</button>` : '';
    this.hud();
  }
  private hud() {
    const s = this.game.s;
    const set = (id: string, v: string) => { const el = $(id); if (el && el.textContent !== v) el.textContent = v; };
    for (const k of ['c', 'i', 'a'] as const) {
      const v = s[k];
      set(`v-${k}`, `${k === 'a' && v < 100 && v > 99 ? v.toFixed(1) : Math.round(v)}%`);
      const b = $(`b-${k}`);
      if (b) b.style.transform = `scaleX(${v / 100})`;
      if (v < this.shown[k] - 0.4) {
        const st = $(`st-${k}`);
        if (st && !st.classList.contains('hurt')) { st.classList.add('hurt'); setTimeout(() => st.classList.remove('hurt'), 360); }
      }
      this.shown[k] = v;
    }
    const used = $('v-down');
    if (used) {
      used.textContent = `${s.downtime.toFixed(2)} / 5.26 min`;
      used.title = t('hud.budget');
      used.style.color = s.downtime >= 5.26 ? 'var(--color-net)' : '';
    }
    set('v-credits', String(s.credits));
    set('v-combo', `×${this.game.combo().toFixed(2)}`);
    set('v-wave', `${s.wave}/5`);
  }

  private frame(now: number) {
    requestAnimationFrame((n) => this.frame(n));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.probe.tick(dt);
    const g = this.game;
    let sim = 0;
    if (g.phase === 'defend' && this.speed) {
      const STEP = 1 / 60;
      this.acc += dt * this.speed;
      while (this.acc >= STEP && g.phase === 'defend') { g.step(STEP); this.acc -= STEP; sim += STEP; }
    } else this.acc = 0;
    if (g.phase === 'title') this.world.controls.autoRotate = true;
    else this.world.controls.autoRotate = false;
    this.world.controls.autoRotateSpeed = 0.5;

    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.12;
      // Rebuild labels and buttons only when something they show has changed.
      const key = [g.phase, g.s.wave, getLang(), [...g.infected], [...g.misconfig], [...g.standbyActive], Object.keys(g.down), g.power, g.backupActive, g.s.owned.length, g.s.hardened.length, g.s.towers, g.s.intel].map((x) => JSON.stringify(x)).join();
      if (key !== this.labelKey) { this.labelKey = key; this.labels.rebuild(); }
      if (g.phase === 'defend' && this.sel) this.refreshAffordable();
      if (g.phase !== 'title') this.hud();
    }
    if (this.dirty) this.draw();
    this.tutorial.update(this.sel);
    this.world.render(dt, sim);
    this.labels.update();
  }
  private lastCredits = 0;
  /** Credits rise during a wave, so buttons may become affordable. */
  private refreshAffordable() {
    const c = Math.floor(this.game.s.credits / 10);
    if (c !== this.lastCredits) { this.lastCredits = c; this.dirty = true; }
  }
}

async function boot() {
  const ui = $('ui');
  const saved = store.get('og.lang');
  setLang(saved === 'bm' || (!saved && /^ms\b/i.test(navigator.language)) ? 'bm' : 'en');
  if (!webglAvailable()) {
    ui.innerHTML = noWebglHtml([STR['nowebgl.title'][0], STR['nowebgl.body'][0]], [STR['nowebgl.title'][1], STR['nowebgl.body'][1]]);
    return;
  }
  await Promise.race([document.fonts.load('700 84px "Barlow Condensed"'), new Promise((r) => setTimeout(r, 1500))]);
  const app = new App($('stage'), ui);
  if (import.meta.env.DEV) (window as unknown as { og: App }).og = app;
}
void boot();
