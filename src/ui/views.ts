/** HTML for the HUD, threat list and inspector. Pure functions of game state. */
import { CABLES, EDGE, NODE, type CableId, type SlotId } from '../data/arena';
import { STRATEGIES } from '../data/concepts';
import { CONFIG_LIMIT, TOWERS, UPGRADES, type TowerType } from '../data/upgrades';
import { THREAT_CONCEPT, type WaveEntry } from '../data/waves';
import type { Game } from '../game/Game';
import type { PreviewItem } from '../game/types';
import { hex, THREAT_COLOR } from '../engine/palette';
import type { Pick } from '../engine/World';
import { cName, cTag, cTake, has, t } from '../i18n';

const ICON: Record<string, string> = {
  pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9zM16 8a5 5 0 0 1 0 8M18.5 5.5a9 9 0 0 1 0 13" />',
  mute: '<path d="M4 9v6h4l5 4V5L8 9zM16 9l6 6M22 9l-6 6"/>',
  low: '<path d="M3 8h15v8H3zM18 10.5h3v3h-3M6 10.5v3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = (n: string, fill = false) =>
  `<svg width="19" height="19" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${fill ? 0 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

/** Sniffers are tied to the cable they attack, everything else to its own concept. */
export const entryConcept = (e: WaveEntry) =>
  e.kind === 'sniffer' ? CABLES[e.cable!].concept : e.kind === 'rogue' && e.from === 'mobile' ? 'byod' : THREAT_CONCEPT[e.kind];

export const entryPlace = (e: WaveEntry, g: Game): string => {
  if (e.cable) return g.hard(e.cable) ? CABLES[e.cable].strong : CABLES[e.cable].weak;
  if (e.kind === 'cut') return t('at.trunk');
  if (e.kind === 'lookup') return t('at.dns');
  return e.target ? t(`at.${e.target}`) : '';
};
export const entryTitle = (e: WaveEntry, g: Game) => {
  const name = t(e.id.startsWith('x') ? 'th.x' : `th.${e.kind}`);
  const place = entryPlace(e, g);
  return place ? `${name} ${e.cable || e.kind === 'cut' ? t('at.on') : '→'} ${place}` : name;
};

export function hudHtml(o: { speed: number; muted: boolean; low: boolean }) {
  const stat = (k: 'c' | 'i' | 'a', color: string) => `
    <div class="stat panel px-3 py-2 min-w-[158px]" id="st-${k}" title="${t(`hud.${k}.tip`)}" style="color:${color}">
      <div class="flex items-baseline justify-between gap-3"><span class="stat-name font-semibold text-text text-[14px]">${t(`hud.${k}`)}</span>
      <span class="cond num text-[21px] leading-none" id="v-${k}">100%</span></div>
      <div class="bar mt-1.5"><i id="b-${k}"></i></div>
      ${k === 'a' ? `<div class="extra text-[12px] text-mute mt-1 whitespace-nowrap">${t('hud.five')} · <span id="v-down" class="num"></span></div>` : ''}
    </div>`;
  const small = (id: string, label: string) => `<div class="panel px-3 py-2 text-center"><div class="text-[12.5px] font-semibold text-mute leading-tight">${label}</div><div class="cond num text-[21px] leading-tight" id="${id}"></div></div>`;
  const sp = (v: number, body: string, label: string) => `<button class="btn btn-icon ${o.speed === v ? 'on' : ''}" data-act="speed:${v}" aria-label="${label}" aria-pressed="${o.speed === v}">${body}</button>`;
  return `
    ${stat('c', 'var(--color-lan)')}${stat('i', 'var(--color-decoy)')}${stat('a', 'var(--color-user)')}
    ${small('v-credits', t('hud.credits'))}${small('v-combo', t('hud.combo'))}${small('v-wave', t('hud.wave'))}
    <div class="flex gap-1.5 ml-auto items-start flex-wrap justify-end">
      ${sp(0, icon('pause', true), t('hud.pause'))}${sp(1, '<span class="cond text-[17px]">1×</span>', '1×')}${sp(2, '<span class="cond text-[17px]">2×</span>', '2×')}
      <button class="btn cond text-[16px] !min-h-[38px] !px-3" data-act="lang" aria-label="${t('hud.lang')}" title="${t('hud.lang')}" id="langbtn">EN / BM</button>
      <button class="btn btn-icon" data-act="mute" aria-label="${t(o.muted ? 'hud.unmute' : 'hud.mute')}" title="${t(o.muted ? 'hud.unmute' : 'hud.mute')}">${icon(o.muted ? 'mute' : 'sound')}</button>
      <button class="btn btn-icon ${o.low ? 'on' : ''}" data-act="low" aria-label="${t('hud.low')}" title="${t('hud.low')}" aria-pressed="${o.low}">${icon('low')}</button>
    </div>`;
}

export function masteryHtml(g: Game) {
  return `<span class="title cond text-[15px] text-mute mr-1">${t('hud.mastery')}</span>` + STRATEGIES.map((s) =>
    `<span class="strat hit ${g.s.badges[s] ? 'lit' : ''}" id="badge-${s}" title="${cTag(s)}: ${cTake(s)}"><b></b>${cName(s)}</span>`).join('');
}

export function planHtml(g: Game, focus: PreviewItem | null) {
  const items = g.preview().map((p, i) => {
    const e = p.entry;
    if (p.hidden) {
      return `<li class="flex items-center gap-3 px-3 py-2.5 text-mute"><span class="sw sw-hidden"></span><span class="text-[14px]">${t('plan.hidden')}</span></li>`;
    }
    const n = e.strength ?? 0;
    const need = n > 1 ? t('plan.layers', { n }) : n === 1 && e.kind === 'intruder' ? t('plan.layer1') : '';
    const on = focus?.entry.id === e.id;
    return `<li><button class="hit w-full text-left flex gap-3 px-3 py-2 border-l-4 ${on ? 'bg-panel2 border-strong' : 'border-transparent hover:bg-panel2'}" data-act="focus:${i}" aria-pressed="${on}">
      <span class="sw sw-${e.id.startsWith('x') ? 'x' : e.kind} mt-1" style="color:${hex(THREAT_COLOR[e.kind])}"></span>
      <span class="flex-1 min-w-0"><span class="block font-semibold leading-snug">${entryTitle(e, g)}${e.count && e.kind !== 'icmp' ? ` <span class="num text-mute">×${e.count}</span>` : ''}</span>
      <span class="block tag">${cTag(entryConcept(e))}${need ? `<br>${need}` : ''}</span></span>
      <span class="text-[12.5px] font-semibold mt-0.5 ${p.covered ? 'text-strong' : 'text-net'}">${t(p.covered ? 'plan.covered' : 'plan.open')}</span></button></li>`;
  }).join('');
  return `<div class="px-3 pt-3 pb-2 border-b border-line">
      <div class="cond text-[22px] leading-tight">${t('hud.wave')} ${g.s.wave}: ${t(`wave.${g.s.wave}`)}</div>
      <div class="text-[14px] text-mute mt-0.5">${t(`wave.${g.s.wave}.goal`)}</div></div>
    <div class="px-3 pt-2 pb-1 font-semibold text-[14px]">${t('plan.incoming')}</div>
    <ul class="scroll pb-2 flex-1 min-h-0">${items}</ul>`;
}

// ───────────────────────── inspector
const money = (n: number) => (n === 0 ? t('cfg.free') : `${n}`);
/** `A | B | C` becomes a one-line X-ray badge. */
export const badgeLine = (s: string) => s.split('|').map((x, i) => `<span class="${i ? 'text-mute' : 'font-semibold'}">${x.trim()}</span>`).join('<span class="text-mute opacity-60 mx-1.5">|</span>');

function conceptBox(ids: string[]) {
  return ids.map((id) => `<div class="border-t border-line px-4 py-2.5"><div class="tag !text-strong">${cTag(id)}</div><div class="text-[14px] mt-0.5">${cTake(id)}</div></div>`).join('');
}
function buyButton(act: string, name: string, desc: string, cost: number, credits: number, concept: string, note = '', id = '') {
  const poor = credits < cost;
  return `<button class="hit btn w-full !justify-between !items-start text-left !py-2.5" data-act="${act}" ${poor ? 'disabled' : ''} ${id ? `id="${id}"` : ''}>
    <span class="min-w-0"><span class="block font-semibold">${name}</span><span class="block text-[13.5px] font-normal text-mute leading-snug">${desc}</span>
    ${note ? `<span class="block text-[13px] font-semibold leading-snug mt-0.5">${note}</span>` : ''}<span class="block tag mt-0.5">${cTag(concept)}${poor ? ` · ${t('cfg.poor')}` : ''}</span></span>
    <span class="cond num text-[20px] leading-none mt-0.5 ${poor ? 'text-net' : 'text-dmz'}">${money(cost)}</span></button>`;
}
function ownedRow(id: string, removable: boolean) {
  const u = UPGRADES[id];
  return `<div class="flex items-center justify-between gap-2 rounded border border-line px-3 py-2"><span class="min-w-0"><span class="block font-semibold ${u.legacy ? 'text-dmz' : 'text-strong'}">${t(`up.${id}`)}</span>
    <span class="block text-[13px] text-mute leading-snug">${t(`up.${id}.x`)}</span></span>
    ${removable ? `<button class="btn !min-h-[32px] !px-2.5 text-[13.5px]" data-act="remove:${id}">${t('cfg.remove')}</button>` : `<span class="tag">${t('cfg.owned')}</span>`}</div>`;
}
function hardenRow(g: Game, c: CableId) {
  const d = CABLES[c];
  if (g.hard(c)) return `<div class="rounded border border-line px-3 py-2"><span class="mono text-strong text-[14px]">${d.strong}</span> <span class="tag ml-1">${t('cb.done')}</span></div>`;
  return buyButton(`harden:${c}`, t('cb.harden', { x: d.strong }), t('cb.safe'), g.hardenCost(c), g.s.credits, d.concept, '', 'buy-harden');
}
function upgradeRows(g: Game, ids: string[]) {
  return ids.filter((id) => g.available(id)).map((id) => buyButton(`buy:${id}`, t(`up.${id}`), t(`up.${id}.x`), g.upgradeCost(id), g.s.credits, UPGRADES[id].concept, '', `buy-${id}`)).join('');
}

/** Upgrades offered at each node. Shared tools appear wherever a player might look for them. */
const OFFERS: Record<string, string[]> = {
  web: ['web_dmz', 'web_ports', 'web_banner'], file: ['file_ports', 'file_banner', 'file_standby'], router: ['router_standby'],
  s1: ['vlan', 'zerotrust', 'switch_standby'], s2: ['vlan', 'zerotrust'], s3: ['vlan', 'zerotrust'], hr: ['vlan', 'zerotrust'], finance: ['vlan', 'zerotrust'],
  mobile: ['zerotrust'], ap: ['zerotrust'], byod: ['zerotrust'], power: ['ups', 'power_feed'], honeypot: ['honeypot'], dns: ['sinkhole'], vault: ['vlan', 'zerotrust'],
};
export const logical = (id: string) => (id === 'webLan' || id === 'webDmz' ? 'web' : id.startsWith('inet') ? 'inetN' : id);

export function nodeXray(g: Game, id: string): string {
  const n = logical(id);
  switch (n) {
    case 'web': return t(g.has('web_dmz') ? 'nd.web.dmz' : 'nd.web.lan');
    case 'file': return t(g.has('file_login') || g.has('file_rules') ? 'nd.file.x' : 'nd.file.x2');
    case 'router': return t(g.has('router_standby') ? 'nd.router.ok' : 'nd.router.x');
    case 'power': return t(g.has('power_feed') ? 'nd.power.ok' : 'nd.power.x');
    case 'honeypot': return t(g.has('honeypot') ? 'nd.honeypot.ok' : 'nd.honeypot.x');
    case 'byod': return t('nd.ap.x');
    case 'inetN': return `${cName('zones')} | ${cTake('zones')}`;
    default: return t(`nd.${n}.x`);
  }
}
export function cableXray(g: Game, edge: string): string {
  if (edge === 'trunk') return t('cb.trunk.x');
  if (edge === 'backup') return t(!g.has('stp') ? 'cb.backup.none' : g.backupActive ? 'cb.backup.active' : 'cb.backup.blocked');
  const c = EDGE[edge].cable;
  if (!c) return t('cb.internal');
  const d = CABLES[c];
  return g.hard(c) ? `${d.strong} | ${t('cb.strong')} | ${t('cb.safe')}` : `${d.weak} | ${t(c === 'wifi' ? 'cb.weak' : 'cb.plain')} | ${t('cb.read')}`;
}

export function inspectorHtml(g: Game, sel: Pick): string {
  let title = '', line = '', body = '', concepts: string[] = [];
  if (sel.type === 'cable') {
    const c = EDGE[sel.id].cable;
    line = cableXray(g, sel.id);
    if (c) {
      title = g.hard(c) ? CABLES[c].strong : CABLES[c].weak;
      body = hardenRow(g, c);
      concepts = [CABLES[c].concept];
    } else if (sel.id === 'trunk' || sel.id === 'backup') {
      title = t(sel.id === 'trunk' ? 'cb.trunk' : 'cb.backup');
      body = g.has('stp') ? ownedRow('stp', false) : upgradeRows(g, ['stp']);
      concepts = ['spof', 'stp'];
    } else title = t('cb.internal');
  } else if (sel.type === 'slot') {
    const slot = sel.id as SlotId;
    const built = g.s.towers[slot];
    if (built) {
      title = t(`tw.${built}`);
      line = t(`tw.${built}.x`);
      concepts = [TOWERS[built].concept, 'diversity'];
      if (g.phase === 'plan') body = `<button class="btn w-full" data-act="sell:${slot}">${t('tw.sell', { n: Math.round(TOWERS[built].cost / 2) })}</button>`;
    } else {
      title = t('nd.slot');
      line = t('nd.slot.x');
      const types = g.laneTypes(g.laneOf(slot));
      body = (Object.keys(TOWERS) as TowerType[]).map((k) => buyButton(`tower:${slot}:${k}`, t(`tw.${k}`), t(`tw.${k}.x`), g.towerCost(slot, k), g.s.credits, TOWERS[k].concept,
        types.has(k) ? `<span class="text-net">${t('tw.dup')}</span>` : types.size ? `<span class="text-strong">${t('tw.mix')}</span>` : '', `tower-${k}`)).join('');
      concepts = ['diversity'];
    }
  } else {
    const n = logical(sel.id);
    title = t(`nd.${n}`);
    line = nodeXray(g, sel.id);
    const offers = OFFERS[n] ?? [];
    const cfg = g.configs(n);
    if (cfg.length) {
      const risk = Math.round(g.misconfigChance(n) * 100);
      body += `<div class="flex items-center justify-between text-[14px] font-semibold ${cfg.length > CONFIG_LIMIT ? 'text-net' : ''}" title="${cTag('simplicity')}"><span class="num">${t('cfg.count', { n: cfg.length })}</span><span class="flex gap-1">${[0, 1, 2, 3].map((i) => `<i class="w-5 h-2 rounded-sm" style="background:${i < cfg.length ? (i < CONFIG_LIMIT ? 'var(--color-lan)' : 'var(--color-net)') : 'var(--color-ink)'}"></i>`).join('')}</span></div>`;
      if (risk) body += `<div class="text-[13.5px] text-net font-semibold">${t('cfg.risk', { n: risk })}</div>`;
      body += cfg.map((id) => ownedRow(id, g.canAct())).join('');
    }
    if (n === 'ap' || n === 'byod') body += hardenRow(g, 'wifi');
    body += offers.filter((id) => g.has(id) && UPGRADES[id].node !== n).map((id) => ownedRow(id, false)).join('');
    body += offers.filter((id) => g.has(id) && !UPGRADES[id].config).map((id) => (UPGRADES[id].node === n ? ownedRow(id, false) : '')).join('');
    body += upgradeRows(g, offers);
    if (!body && n !== 'vault' && n !== 'inetN') body = `<div class="text-[14px] text-mute">${t('cfg.later')}</div>`;
    const extra: Record<string, string[]> = { vault: ['asset', g.s.wave >= 4 ? 'artichoke' : 'onion'], web: g.s.wave >= 2 ? ['dmz'] : [], file: ['simplicity'], router: ['spof'], s1: ['limiting'], hr: ['limiting'], finance: ['limiting'], power: ['ups'], ap: ['wireless'], mobile: ['byod'], byod: ['byod'], honeypot: ['honeypot'], dns: g.s.wave >= 5 ? ['sinkhole'] : [], s2: ['spof'], s3: ['spof'], inetN: ['zones'] };
    concepts = extra[n] ?? [];
    if (n === 'inetN') line = '';
  }
  return `<div class="flex items-start justify-between gap-2 px-4 pt-3"><h2 class="cond text-[22px] leading-tight">${title}</h2>
      <button class="btn btn-icon !w-[32px] !min-h-[32px]" data-act="close" aria-label="${t('close')}">${icon('x')}</button></div>
    ${line ? `<div class="px-4 pb-3 pt-1 text-[14px] leading-snug">${badgeLine(line)}</div>` : '<div class="h-2"></div>'}
    <div class="scroll flex-1 min-h-0">${body ? `<div class="flex flex-col gap-2 px-4 pb-3">${body}</div>` : ''}${conceptBox(concepts)}</div>`;
}

export const threatXray = (kind: string) => (has(`xr.${kind}`) ? t(`xr.${kind}`) : t(`th.${kind}`));
export const nodeLabelIds = Object.values(NODE).filter((n) => n.kind === 'device' || ['byod', 'mobile', 'inetN', 'inetW', 'inetE'].includes(n.id)).map((n) => n.id);
