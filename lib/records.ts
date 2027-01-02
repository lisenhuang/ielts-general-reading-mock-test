import { validAnnotations } from './structured';
import { readingBand } from './band';
import type { C19Attempt } from './c19';
import { privateTestIds, privateTests, privateKey } from './private-tests';
import { writingIds, writingTests, writingKey, cleanWritingHistory, validWritingHistory, type WritingAttempt } from './writing';

export type RecordFilter = 'All' | 'Reading' | 'Writing';
export type RecordItem = { testId: string; title: string; historyKey: string; resultKey?: string } & (
  { skill: 'Reading'; attempt: C19Attempt } | { skill: 'Writing'; attempt: WritingAttempt }
);
export const recordSources = [
  ...privateTestIds.map(testId => ({ testId, skill: 'Reading' as const, title: `C${privateTests[testId].book} Test ${privateTests[testId].testNumber} · Reading`, historyKey: privateKey(testId,'history'), resultKey: privateKey(testId,'result') })),
  ...writingIds.map(testId => ({ testId, skill: 'Writing' as const, title: `C${writingTests[testId].book} Test ${writingTests[testId].testNumber} · Writing`, historyKey: writingKey(testId,'history') })),
];
export function validReadingAttempt(value: unknown): value is C19Attempt {
  const a = value as C19Attempt | null;
  return !!a && (a.annotations === undefined || validAnnotations(a.annotations)) && typeof a.id === 'string' && typeof a.date === 'string' && Number.isFinite(Date.parse(a.date)) && Number.isInteger(a.score) && a.score >= 0 && a.score <= 40 && Array.isArray(a.answers) && a.answers.length === 40 && a.answers.every(x => typeof x === 'string') && Array.isArray(a.wrong) && a.wrong.every(n => Number.isInteger(n) && n >= 1 && n <= 40) && (a.mode === 'auto' || a.mode === 'self') && (a.durationSeconds === undefined || (Number.isInteger(a.durationSeconds) && a.durationSeconds >= 0 && a.durationSeconds <= 3600));
}
/** Inputs are parsed history values, keyed by the existing localStorage keys. Never mutates them. */
export function buildRecords(histories: Record<string, unknown>): RecordItem[] {
  const items: RecordItem[] = [];
  for (const source of recordSources) {
    const saved = histories[source.historyKey];
    const entries = source.skill==='Writing' ? cleanWritingHistory(saved) : saved;
    if (!Array.isArray(entries)) continue;
    const seen = new Set<string>();
    for (const entry of entries) {
      if (source.skill === 'Reading' ? !validReadingAttempt(entry) : !validWritingHistory([entry])) continue;
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      items.push({ ...source, attempt: entry } as RecordItem);
    }
  }
  return items.sort((a,b) => Date.parse(b.attempt.date) - Date.parse(a.attempt.date));
}
export function filterRecords(items: RecordItem[], filter: RecordFilter) { return items.filter(item => filter === 'All' || item.skill === filter); }
const pad = (n: number) => String(n).padStart(2,'0');
export function localDate(date: string) { const d = new Date(date); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
export function formatTime(date: string) { const d = new Date(date); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
export function formatDuration(seconds?: number) { return seconds === undefined ? '—' : `${pad(Math.floor(seconds/3600))}:${pad(Math.floor(seconds%3600/60))}:${pad(seconds%60)}`; }
export function readingScore(score: number | null) { return score === null ? '—' : `${score}/40 · Band ${readingBand(score).toFixed(1)}`; }
export function recordChip(item: RecordItem) { return item.skill === 'Reading' ? `Reading Band ${readingBand(item.attempt.score).toFixed(1)} · ${item.attempt.score}/40` : `Writing · Task 1: ${item.attempt.task1Words} + Task 2: ${item.attempt.task2Words} words${item.attempt.estimate ? ` · Estimated Band ${item.attempt.estimate.overall.toFixed(1)}` : ''}`; }
export function recordCount(count: number) { return `${count} ${count === 1 ? 'record' : 'records'}`; }
export function groupRecords(items: RecordItem[], filter: RecordFilter = 'All') {
  const groups = new Map<string, RecordItem[]>();
  for (const item of filterRecords(items,filter).sort((a,b) => Date.parse(b.attempt.date)-Date.parse(a.attempt.date))) {
    const date = localDate(item.attempt.date);
    groups.set(date,[...(groups.get(date) || []),item]);
  }
  return [...groups].sort(([a],[b]) => b.localeCompare(a)).map(([date,records]) => ({date,records,heading:`${date} (${recordCount(records.length)})`}));
}
