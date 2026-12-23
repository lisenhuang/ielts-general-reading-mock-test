export const C19_TITLE = 'Cambridge IELTS 19 — General Training Reading — Test 1 (C19-1)';
export const c19Key = (kind: string) => `ielts-mock:c19-1:${kind}`;
export const sections = [{ start: 1, end: 14, page: 1 }, { start: 15, end: 27, page: 5 }, { start: 28, end: 40, page: 9 }];
export function parseAnswerKey(text: string): string[] {
  const answers = text.trim().split(/\r?\n|,/).map(a => a.trim());
  if (answers.length !== 40 || answers.some(a => !a || a.split('/').some(v => !v.trim()))) throw new Error('Enter exactly 40 non-empty answers, one per line or separated by commas.');
  return answers;
}
export const normalizeAnswer = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
export const compareAnswer = (answer: string, key: string) => Boolean(normalizeAnswer(answer)) && key.split('/').some(a => normalizeAnswer(a) === normalizeAnswer(answer));
export interface C19Draft { id: string; deadline: number; answers: string[]; review: number[]; current: number; page: number }
export interface C19Attempt { id: string; date: string; score: number; answers: string[]; wrong: number[]; mode: 'auto' | 'self' }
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
  return !!d && typeof d.id === 'string' && Number.isFinite(d.deadline) && Array.isArray(d.answers) && d.answers.length === 40 && d.answers.every(a => typeof a === 'string') && Array.isArray(d.review) && d.review.every(n => Number.isInteger(n) && n >= 1 && n <= 40) && Number.isInteger(d.current) && d.current >= 1 && d.current <= 40 && Number.isInteger(d.page) && d.page >= 1 && d.page <= 13;
}
