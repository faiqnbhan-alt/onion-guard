/** Fails the build when any in-game string is too long, untranslated or cites a slide out of range. */
import { STR } from '../src/i18n/strings';
import { CONCEPT_LIST } from '../src/data/concepts';
import { QUIZ } from '../src/data/quiz';
import { CARDS, UPGRADES, TOWERS } from '../src/data/upgrades';

const LIMIT = 12;
const CARD_LIMIT = 10;
/** Symbols such as → · | are not words. */
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const errors: string[] = [];
let count = 0;
function check(where: string, s: string, limit = LIMIT) {
  count++;
  if (!s.trim()) errors.push(`${where}: empty`);
  const n = words(s);
  if (n > limit) errors.push(`${where}: ${n} words (max ${limit}) "${s}"`);
}

for (const [k, [en, bm]] of Object.entries(STR)) {
  const limit = /^card\..+\.[et]$/.test(k) ? CARD_LIMIT : LIMIT;
  check(`${k} EN`, en, limit);
  check(`${k} BM`, bm, limit);
  const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  if (vars(en) !== vars(bm)) errors.push(`${k}: placeholders differ between EN and BM`);
}
const ids = new Set<string>();
for (const c of CONCEPT_LIST) {
  ids.add(c.id);
  for (const f of ['nameEN', 'nameBM', 'takeawayEN', 'takeawayBM'] as const) check(`concept ${c.id}.${f}`, c[f]);
  if (c.slide < 1 || c.slide > 141) errors.push(`concept ${c.id}: slide ${c.slide} is out of range`);
}
for (const q of QUIZ) {
  check(`quiz ${q.concept} EN`, q.qEN); check(`quiz ${q.concept} BM`, q.qBM);
  [...q.optsEN, ...q.optsBM].forEach((o) => check(`quiz ${q.concept} option`, o));
}
for (const x of [...QUIZ, ...CARDS, ...Object.values(UPGRADES), ...Object.values(TOWERS)]) {
  if (!ids.has(x.concept)) errors.push(`unknown concept "${x.concept}"`);
}
for (const id of Object.keys(UPGRADES)) for (const k of [`up.${id}`, `up.${id}.x`]) if (!STR[k]) errors.push(`missing ${k}`);
for (const c of CARDS) for (const k of [`card.${c.id}`, `card.${c.id}.e`, `card.${c.id}.t`]) if (!STR[k]) errors.push(`missing ${k}`);

if (errors.length) { console.error(`✗ ${errors.length} text problems:\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(`✓ ${count} strings checked: all within ${LIMIT} words (cards ${CARD_LIMIT}).`);
