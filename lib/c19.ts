import type { Annotation } from './structured';
export const C19_TITLE = 'Cambridge IELTS 19 — General Training Reading — Test 1 (C19-1)';
export const c19Key = (kind: string) => `ielts-mock:c19-1:${kind}`;
export const sections = [{ start: 1, end: 14, page: 1 }, { start: 15, end: 27, page: 5 }, { start: 28, end: 40, page: 9 }];
export interface C19Draft { id: string; startedAt?: number; deadline: number; answers: string[]; review: number[]; current: number; page: number; annotations?: Annotation[] }
export interface C19Attempt { id: string; date: string; durationSeconds?: number; score: number; answers: string[]; wrong: number[]; revealed?: boolean; mode: 'auto' | 'self' }
export function historyStats(history: C19Attempt[]) {
  return { attempts: history.length, best: history.length ? Math.max(...history.map(a => a.score)) : null, latest: history.at(-1)?.score ?? null, improvement: history.length > 1 ? history.at(-1)!.score - history.at(-2)!.score : null };
}
export function addAttempt(history: C19Attempt[], attempt: C19Attempt): C19Attempt[] {
  return history.some(a => a.id === attempt.id)
    ? history.map(a => a.id === attempt.id ? attempt : a)
    : [...history, attempt];
}
export function validDraft(value: unknown): value is C19Draft {
  const d = value as C19Draft;
  return !!d && typeof d.id === 'string' && Number.isFinite(d.deadline) && (d.startedAt === undefined || (Number.isFinite(d.startedAt) && d.startedAt > 0 && d.startedAt <= d.deadline)) && Array.isArray(d.answers) && d.answers.length === 40 && d.answers.every(a => typeof a === 'string') && Array.isArray(d.review) && d.review.every(n => Number.isInteger(n) && n >= 1 && n <= 40) && (d.annotations === undefined || (Array.isArray(d.annotations) && d.annotations.every(a => a && typeof a.id === 'string' && typeof a.anchor === 'string' && Number.isInteger(a.start) && Number.isInteger(a.end) && a.start >= 0 && a.end > a.start && (a.note === undefined || typeof a.note === 'string')))) && Number.isInteger(d.current) && d.current >= 1 && d.current <= 40 && Number.isInteger(d.page) && d.page >= 1 && d.page <= 13;
}

export function readingTiming(d: C19Draft, now = Date.now()) {
  const end = Math.min(now, d.deadline);
  return { date: new Date(end).toISOString(), durationSeconds: Math.max(0, Math.min(3600, Math.floor((end - (d.startedAt ?? d.deadline - 3600000)) / 1000))) };
}
