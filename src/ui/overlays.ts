/** Full-screen views: title, quiz, wave result and debrief. */
import { CONCEPT_LIST, CONCEPTS, STRATEGIES } from '../data/concepts';
import { QUIZ } from '../data/quiz';
import { WAVES } from '../data/waves';
import { DOWNTIME_BUDGET, type Game } from '../game/Game';
import { cName, cTag, cTake, getLang, t } from '../i18n';
import { badgeLine } from './views';
import type { Run } from './results';

const langSwitch = () => `<div class="inline-flex rounded border border-line overflow-hidden" role="group">
  <button class="px-4 py-2 font-semibold ${getLang() === 'en' ? 'bg-text text-ink' : 'bg-panel2'}" data-act="lang:en" aria-pressed="${getLang() === 'en'}">English</button>
  <button class="px-4 py-2 font-semibold ${getLang() === 'bm' ? 'bg-text text-ink' : 'bg-panel2'}" data-act="lang:bm" aria-pressed="${getLang() === 'bm'}">Bahasa Melayu</button></div>`;

export function titleHtml() {
  return `<div class="absolute inset-0 pointer-events-auto flex items-end sm:items-center" style="background:linear-gradient(90deg, rgba(8,12,17,.94) 0%, rgba(8,12,17,.78) 34%, rgba(8,12,17,0) 68%)">
    <div class="p-6 sm:pl-16 max-w-[560px]">
      <h1 class="cond font-bold leading-[0.86] text-[clamp(64px,11vw,124px)]">ONION<br>GUARD</h1>
      <p class="cond text-[25px] mt-3 text-dmz">${t('title.tag')}</p>
      <p class="text-[19px] mt-4 max-w-[430px]">${t('title.pitch')}</p>
      <div class="flex flex-wrap gap-3 mt-7 items-center"><button class="btn btn-go text-[18px] !px-7 !min-h-[50px]" data-act="start">${t('title.start')}</button>${langSwitch()}</div>
      <p class="text-mute mt-5">${t('title.meta')}</p>
      <p class="text-mute text-[13.5px] mt-1">${t('title.source')}</p>
    </div></div>`;
}

export interface QuizState { phase: 'pre' | 'post'; q: number; order: number[][]; answers: number[]; locked: boolean }
export function newQuiz(phase: 'pre' | 'post'): QuizState {
  // Options move between the two quizzes, so positions cannot be memorised.
  const order = QUIZ.map(() => [0, 1, 2].map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
  return { phase, q: 0, order, answers: [], locked: false };
}
export const quizScore = (q: QuizState) => q.answers.filter((a) => a === 0).length;

export function quizHtml(q: QuizState) {
  const item = QUIZ[q.q];
  const bm = getLang() === 'bm';
  const opts = bm ? item.optsBM : item.optsEN;
  const picked = q.locked ? q.answers[q.q] : -1;
  const show = q.locked && q.phase === 'post'; // before playing, answers are not revealed
  return `<div class="veil"><section class="panel p-6 w-full max-w-[560px]" role="dialog" aria-label="${t(q.phase === 'pre' ? 'quiz.pre' : 'quiz.post')}">
    <div class="flex justify-between items-baseline gap-3"><h2 class="cond text-[25px] leading-tight">${t(q.phase === 'pre' ? 'quiz.pre' : 'quiz.post')}</h2><span class="tag">${t('quiz.n', { n: q.q + 1 })}</span></div>
    ${q.phase === 'pre' ? `<p class="text-mute mt-1">${t('quiz.why')}</p>` : ''}
    <div class="flex gap-1.5 mt-3">${QUIZ.map((_, i) => `<i class="h-1.5 flex-1 rounded-sm ${i < q.q ? 'bg-text' : i === q.q ? 'bg-strong' : 'bg-line'}"></i>`).join('')}</div>
    <p class="text-[21px] font-semibold mt-5 mb-4 leading-snug">${bm ? item.qBM : item.qEN}</p>
    <div class="flex flex-col gap-2.5">${q.order[q.q].map((k) => `<button class="btn opt ${show && k === 0 ? 'right' : ''} ${show && picked === k && k !== 0 ? 'wrong' : ''} ${!show && picked === k ? '!border-strong' : ''}" data-act="answer:${k}" ${q.locked ? 'disabled style="opacity:1"' : ''}>${opts[k]}</button>`).join('')}</div>
    <div class="min-h-[44px] mt-3 text-[14.5px]">${show ? `<span class="tag !text-strong">${cTag(item.concept)}</span><br>${cTake(item.concept)}` : ''}</div>
    ${q.phase === 'pre' ? `<button class="btn mt-1" data-act="skipquiz">${t('quiz.skip')}</button>` : ''}
  </section></div>`;
}

export interface WaveReport { blocked: number; breaches: number; problems: { key: string; concept: string }[] }

export function wonHtml(g: Game, r: WaveReport) {
  const n = g.s.wave;
  const fact = (label: string, v: string | number) => `<div><div class="text-mute text-[14px]">${label}</div><div class="cond num text-[30px] leading-tight">${v}</div></div>`;
  const cards = g.cardChoices.map((c) => `<button class="card ${c.rarity}" data-act="card:${c.id}">
      <span class="tag">${t(`rar.${c.rarity}`)}</span><span class="cond text-[23px] leading-none">${t(`card.${c.id}`)}</span>
      <span class="text-[16px] leading-snug">${t(`card.${c.id}.e`)}</span>
      <span class="mt-auto border-t border-line pt-2.5 text-[14px] text-mute leading-snug"><b class="block text-strong font-semibold text-[12.5px]">${cTag(c.concept)}</b>${t(`card.${c.id}.t`)}</span></button>`).join('');
  return `<div class="veil"><section class="w-full max-w-[880px]" role="dialog" aria-label="${t('end.won', { n })}">
    <div class="panel px-6 py-4 flex flex-wrap gap-x-10 gap-y-2 items-center"><h2 class="cond text-[36px] leading-none mr-auto">${t('end.won', { n })}</h2>
      ${fact(t('end.blocked'), r.blocked)}${fact(t('end.breaches'), r.breaches)}${fact(t('end.income'), `+${WAVES[n - 1].income}`)}</div>
    ${cards ? `<h3 class="cond text-[23px] mt-5 mb-2.5">${t('end.pick')}</h3><div class="grid sm:grid-cols-3 gap-3">${cards}</div>`
      : `<button class="btn btn-go mt-5" data-act="card:none">${t('end.next', { n: n + 1 })}</button>`}
  </section></div>`;
}

export function lostHtml(g: Game, r: WaveReport) {
  const list = r.problems.length ? r.problems : [{ key: '', concept: g.lossConcept }];
  return `<div class="veil"><section class="panel p-6 w-full max-w-[580px]" role="dialog" aria-label="${t('end.lost', { n: g.s.wave })}">
    <h2 class="cond text-[36px] leading-none text-net">${t('end.lost', { n: g.s.wave })}</h2>
    <p class="mt-2 text-mute">${t('end.lost.why')}</p>
    <ul class="mt-4 flex flex-col gap-3">${list.slice(-3).map((p) => `<li class="border-l-4 border-net pl-3"><div class="font-semibold">${p.key ? t(p.key) : cTake(p.concept)}</div><div class="tag">${cTag(p.concept)}</div></li>`).join('')}</ul>
    <button class="btn btn-go mt-6 text-[17px]" data-act="retry">${t('end.retry', { n: g.s.wave })}</button></section></div>`;
}

export function debriefHtml(g: Game, before: number | null, after: number, runs: Run[]) {
  const s = g.s;
  const kept = s.downtime < DOWNTIME_BUDGET;
  const fact = (label: string, v: string, sub = '') => `<div class="panel px-4 py-3"><div class="text-mute text-[14px]">${label}</div><div class="cond num text-[33px] leading-tight">${v}</div>${sub}</div>`;
  const met = CONCEPT_LIST.filter((c) => s.met.includes(c.id));
  return `<div class="veil !block"><section class="w-full max-w-[1040px] mx-auto py-3" role="dialog" aria-label="${t('deb.title')}">
    <div class="flex flex-wrap items-end justify-between gap-4"><h2 class="cond text-[46px] leading-none">${t('deb.title')}</h2>${langSwitch()}</div>
    <div class="panel mt-4 px-5 py-4 !border-strong"><div class="cond text-[clamp(28px,5vw,46px)] leading-tight text-strong num">${before === null ? t('deb.quizskip', { b: after }) : t('deb.quiz', { a: before, b: after })}</div></div>
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
      ${fact(t('deb.score'), s.score.toLocaleString('en'))}${fact(t('deb.avail'), `${s.peakA.toFixed(s.peakA === 100 ? 0 : 1)}%`)}${fact(t('deb.combo'), `×${s.peakCombo.toFixed(2)}`)}
      ${fact(t('deb.down'), `${s.downtime.toFixed(2)} min`, `<div class="tag ${kept ? '!text-user' : '!text-net'}">${t(kept ? 'deb.nines' : 'deb.ninesno')} · ${t('slide')} ${CONCEPTS.fivenines.slide}</div>`)}
    </div>
    <div class="grid lg:grid-cols-[320px_1fr] gap-3 mt-3">
      <div class="panel p-4"><h3 class="cond text-[22px] mb-2">${t('deb.mastery')}</h3>
        <ul class="flex flex-col gap-2">${STRATEGIES.map((k) => `<li class="strat ${s.badges[k] ? 'lit' : ''}"><b></b><span class="flex-1">${cName(k)} · ${t('slide')} ${CONCEPTS[k].slide}</span><span>${t(s.badges[k] ? 'deb.yes' : 'deb.no')}</span></li>`).join('')}</ul></div>
      <div class="panel p-4"><h3 class="cond text-[22px] mb-2">${t('deb.concepts')} <span class="num text-mute">${met.length}/${CONCEPT_LIST.length}</span></h3>
        <ul class="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">${met.map((c) => `<li><div class="tag !text-strong">${cTag(c.id)}</div><div class="text-[14px] leading-snug">${cTake(c.id)}</div></li>`).join('')}</ul></div>
    </div>
    <div class="flex flex-wrap items-center gap-3 mt-4 pb-4"><button class="btn btn-go" data-act="again">${t('deb.again')}</button><button class="btn" data-act="csv">${t('deb.csv', { n: runs.length })}</button><span class="text-mute text-[14px]">${t('deb.private')}</span></div>
  </section></div>`;
}

/** Shown in both languages because the toggle may not be visible yet. */
export function noWebglHtml(en: [string, string], bm: [string, string]) {
  return `<div class="veil"><section class="panel p-7 max-w-[520px]">${[en, bm].map(([a, b], i) => `<div class="${i ? 'mt-5 pt-5 border-t border-line' : ''}" lang="${i ? 'ms' : 'en'}"><h1 class="cond text-[27px]">${badgeLine(a)}</h1><p class="mt-1">${b}</p></div>`).join('')}</section></div>`;
}
