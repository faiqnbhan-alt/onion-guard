import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import type { GameEvent } from '../src/game/types';
import { UPGRADES } from '../src/data/upgrades';
import { CABLES, SLOTS, type CableId, type SlotId } from '../src/data/arena';
import { WAVES } from '../src/data/waves';
import { CONCEPTS } from '../src/data/concepts';
import { STR } from '../src/i18n/strings';

const DT = 1 / 30;
type Plan = (g: Game) => void;

function runWave(g: Game, each?: () => void) {
  g.launch();
  let n = 0;
  while (g.phase === 'defend') {
    g.step(DT);
    each?.();
    if (++n > 30 * 200) throw new Error(`wave ${g.s.wave} never ends`);
  }
}
const log = (g: Game, tag: string) => {
  if (process.env.VERBOSE) {
    console.log(tag.padEnd(14), `w${g.s.wave} ${g.phase} t=${g.time.toFixed(0)} C${g.s.c.toFixed(0)} I${g.s.i.toFixed(0)} A${g.s.a.toFixed(0)} cr${g.s.credits} down${g.s.downtime.toFixed(2)} x${g.s.peakCombo} score${g.s.score} br${g.s.breaches}`);
  }
};

/** A sensible first-time player: buys what the threat preview suggests, in order, while credits last. */
const smart: Record<number, Plan> = {
  1: (g) => { g.harden('telnet'); g.build('n2', 'firewall'); g.harden('http'); },
  2: (g) => { g.buy('web_dmz'); g.harden('ftp'); g.build('e1', 'firewall'); g.buy('vlan'); },
  3: (g) => { g.buy('stp'); g.buy('router_standby'); g.build('n1', 'router'); g.buy('power_feed'); g.build('w1', 'router'); g.build('w2', 'firewall'); },
  4: (g) => {
    g.remove('file_login'); g.remove('file_rules'); g.harden('wifi'); g.buy('zerotrust'); g.buy('honeypot');
    for (const id of ['file_ports', 'file_banner', 'web_ports', 'web_banner']) g.buy(id);
  },
  5: (g) => { g.buy('sinkhole'); g.buy('zerotrust'); g.build('e2', 'ips'); g.buy('file_standby'); g.build('w1', 'router'); g.build('w2', 'ips'); },
};
function campaign(plans: Record<number, Plan>, seed: number, tag: string, retries = 0) {
  const g = new Game(seed);
  const events: GameEvent[] = [];
  g.on((e) => events.push(e));
  g.start();
  let lost = 0;
  while (g.phase !== 'debrief') {
    plans[g.s.wave]?.(g);
    log(g, `${tag} plan`);
    runWave(g);
    log(g, `${tag} end`);
    if (g.phase === 'lost') { if (lost++ >= retries) break; g.retry(); } else if (g.phase === 'won') g.chooseCard(g.cardChoices[0]?.id ?? null);
  }
  return { g, events };
}
/** Jump to a wave with the given defences and unlimited credits. */
function at(wave: number, setup: Plan) {
  const g = new Game(7);
  g.start();
  while (g.s.wave < wave) { g.phase = 'won'; g.chooseCard(null); }
  g.s.credits = 9999;
  setup(g);
  const toasts: string[] = [];
  g.on((e) => { if (e.type === 'toast') toasts.push(e.key); });
  return { g, toasts };
}

test('a player who follows the preview wins all five waves and lights all badges', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const { g } = campaign(smart, seed, `smart${seed}`);
    assert.equal(g.phase, 'debrief');
    assert.deepEqual(g.s.badges, { layering: true, limiting: true, diversity: true, obscurity: true, simplicity: true });
    assert.ok(g.s.downtime < 5.26, `downtime ${g.s.downtime}`);
  }
});

test('doing nothing loses before the end', () => {
  assert.equal(campaign({}, 1, 'idle').g.phase, 'lost');
});

test('every toast, popup and concept used in play has text', () => {
  for (const [p, s] of [[smart, 5], [{}, 6]] as [Record<number, Plan>, number][]) {
    const { g, events } = campaign(p, s, 'keys', 4);
    for (const e of events) {
      if (e.type === 'toast') { assert.ok(STR[e.key], e.key); assert.ok(CONCEPTS[e.concept], e.concept); }
      if (e.type === 'score' && e.label) assert.ok(STR[e.label], e.label);
    }
    for (const m of g.s.met) assert.ok(CONCEPTS[m], m);
  }
});

test('hardened cables stop sniffers completely (Slides 64, 69, 70)', () => {
  const safe = at(1, (g) => { g.harden('telnet'); g.harden('http'); g.build('n2', 'firewall'); });
  runWave(safe.g);
  assert.equal(safe.g.s.breaches, 0);
  const open = at(1, (g) => { g.build('n2', 'firewall'); });
  runWave(open.g);
  assert.ok(open.toasts.includes('toast.sniff.telnet'));
  assert.ok(open.g.s.breaches > 0);
});

test('identical towers fall to one technique; different ones do not (Slide 16)', () => {
  const same = at(3, (g) => { g.build('w1', 'firewall'); g.build('w2', 'firewall'); g.build('w3', 'firewall'); });
  runWave(same.g);
  assert.ok(same.toasts.includes('toast.same') && same.toasts.includes('toast.vault'));
  const mix = at(3, (g) => { g.build('w1', 'firewall'); g.build('w2', 'ips'); });
  runWave(mix.g);
  assert.ok(!mix.toasts.includes('toast.same') && !mix.toasts.includes('toast.vault'));
  assert.ok(mix.g.s.badges.diversity && mix.g.s.badges.layering);
});

test('worms spread through a flat LAN but not past a DMZ, VLAN or Zero Trust (Slides 73–76)', () => {
  const spread = (wave: number, setup: Plan) => {
    const x = at(wave, setup);
    let m = 0;
    runWave(x.g, () => { m = Math.max(m, x.g.infected.size); });
    return m;
  };
  assert.ok(spread(2, () => {}) >= 4);
  assert.equal(spread(2, (g) => { g.buy('web_dmz'); }), 1);
  assert.equal(spread(2, (g) => { g.buy('vlan'); }), 1);
  assert.equal(spread(5, (g) => { g.buy('zerotrust'); }), 1);
});

test('STP keeps the backup blocked until the trunk fails, then blocks it again (Slides 103–104)', () => {
  const { g } = at(3, (x) => { x.buy('stp'); });
  assert.equal(g.edgeUsable('backup'), false);
  let used = false;
  runWave(g, () => {
    assert.ok(!(g.edgeUsable('backup') && g.edgeUsable('trunk')), 'both links active would loop');
    if (g.packets.some((p) => p.edge === 'backup')) used = true;
  });
  assert.ok(used, 'packets reroute over the backup link');
  assert.equal(g.backupActive, false);
});

test('redundancy saves uptime; a UPS only covers a graceful shutdown (Slides 99–106, 115)', () => {
  const down = (f: Plan) => { const x = at(3, f); x.g.s.c = x.g.s.i = x.g.s.a = 100; runWave(x.g); return x.g.s.downtime; };
  const none = down(() => {});
  const ups = down((g) => { g.buy('ups'); });
  const feed = down((g) => { g.buy('power_feed'); });
  const all = down((g) => { g.buy('power_feed'); g.buy('stp'); g.buy('router_standby'); g.build('n1', 'router'); });
  if (process.env.VERBOSE) console.log({ none, ups, feed, all });
  assert.ok(feed < ups && ups < none && all < 1);
  assert.ok(none > 5.26, 'ignoring resilience blows the Five Nines budget');
});

test('BYOD attackers skip the outer rings; WPA3 and Zero Trust stop them (Slides 15, 76, 79)', () => {
  const edge = at(4, (g) => { for (const s of SLOTS) g.build(s, 'firewall'); });
  runWave(edge.g);
  assert.ok(edge.toasts.includes('toast.leaf'), 'edge towers do not help');
  const zt = at(4, (g) => { g.buy('zerotrust'); });
  runWave(zt.g);
  assert.ok(!zt.toasts.includes('toast.leaf'));
  const wpa = at(4, (g) => { g.harden('wifi'); });
  runWave(wpa.g);
  assert.ok(wpa.toasts.includes('toast.wpa3'));
});

test('recon feeds the next wave unless services are secured (Slides 17, 58–59)', () => {
  const open = at(4, (g) => { g.buy('zerotrust'); });
  runWave(open.g);
  assert.equal(open.g.phase, 'won');
  open.g.chooseCard(null);
  assert.ok(open.g.entries().some((e) => e.id.startsWith('x')));
  const shut = at(4, (g) => {
    g.remove('file_login');
    for (const id of ['web_ports', 'web_banner', 'file_ports', 'file_banner', 'zerotrust']) g.buy(id);
  });
  runWave(shut.g);
  assert.equal(shut.g.s.exposed.length, 0);
  assert.ok(shut.g.s.badges.obscurity);
});

test('honeypot logs attackers and reveals hidden threats (Slide 134)', () => {
  const { g } = at(4, (x) => { x.buy('honeypot'); x.buy('zerotrust'); });
  assert.ok(g.preview().some((p) => p.hidden));
  runWave(g);
  assert.ok(g.s.intel > 0);
  g.chooseCard(null);
  assert.ok(g.preview().every((p) => !p.hidden));
});

test('a fourth configuration risks a misconfiguration that rises each wave (Slide 17)', () => {
  const { g } = at(4, (x) => { x.buy('file_ports'); });
  assert.equal(g.misconfigChance('file'), 0);
  g.buy('file_banner');
  const p = g.misconfigChance('file');
  assert.ok(p > 0);
  g.launch();
  assert.ok(g.misconfigChance('file') > p);
  g.remove('file_login');
  assert.equal(g.misconfigChance('file'), 0);
  assert.ok(g.s.badges.simplicity);
});

test('locked tools cannot be bought early and credits never go negative', () => {
  const g = new Game(1);
  g.start();
  assert.equal(g.buy('zerotrust'), false);
  assert.equal(g.harden('wifi'), false);
  for (const id of Object.keys(UPGRADES)) g.buy(id);
  for (const c of Object.keys(CABLES) as CableId[]) g.harden(c);
  for (const s of ['n1', 'n2', 'n3'] as SlotId[]) g.build(s, 'ips');
  assert.ok(g.s.credits >= 0);
});

test('five waves stay short enough for a solo judge', () => {
  let total = 0;
  for (const w of WAVES) {
    const x = at(w.n, (g) => { for (const s of SLOTS) g.build(s, (['router', 'firewall', 'ips'] as const)[Number(s[1]) - 1]); });
    runWave(x.g);
    total += x.g.time;
  }
  assert.ok(total < 330, `${total}s`);
});
