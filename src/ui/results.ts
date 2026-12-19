/** Results stay in localStorage on this device. No names, no network. */
export interface Run {
  run: number; date: string; lang: string;
  before: number | null; after: number;
  beforeAnswers: string; afterAnswers: string;
  score: number; peakAvailability: number; peakCombo: number; downtimeMin: number; mastery: number; retries: number;
}
const KEY = 'og.runs';
export function loadRuns(): Run[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveRun(r: Omit<Run, 'run' | 'date'>) {
  const all = loadRuns();
  all.push({ run: all.length + 1, date: new Date().toISOString().slice(0, 16), ...r });
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full or blocked */ }
  return all;
}
export function toCsv(runs: Run[]): string {
  const cols: (keyof Run)[] = ['run', 'date', 'lang', 'before', 'after', 'beforeAnswers', 'afterAnswers', 'score', 'peakAvailability', 'peakCombo', 'downtimeMin', 'mastery', 'retries'];
  const cell = (v: unknown) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...runs.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}
export function downloadCsv() {
  const url = URL.createObjectURL(new Blob(['\ufeff' + toCsv(loadRuns())], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'onion-guard-results.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
