import { CONCEPTS } from '../data/concepts';
import { STR } from './strings';

export type Lang = 'en' | 'bm';
let lang: Lang = 'en';
const subs = new Set<() => void>();

export const getLang = () => lang;
export function setLang(l: Lang) {
  lang = l;
  document.documentElement.lang = l === 'bm' ? 'ms' : 'en';
  try { localStorage.setItem('og.lang', l); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function onLang(f: () => void) { subs.add(f); }

export function t(key: string, vars?: Record<string, string | number>): string {
  const pair = STR[key];
  if (!pair) { console.warn('missing string', key); return key; }
  let s = pair[lang === 'bm' ? 1 : 0];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
export const has = (key: string) => key in STR;
export const cName = (id: string) => (lang === 'bm' ? CONCEPTS[id].nameBM : CONCEPTS[id].nameEN);
export const cTake = (id: string) => (lang === 'bm' ? CONCEPTS[id].takeawayBM : CONCEPTS[id].takeawayEN);
/** e.g. `Slide 16 · Diversity` */
export const cTag = (id: string) => `${t('slide')} ${CONCEPTS[id].slide} · ${cName(id)}`;
