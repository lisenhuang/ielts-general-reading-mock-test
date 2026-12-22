import { allQuestions, isCorrect, type TestContent, type TestId, type Question } from './tests';
export interface Annotation { id: string; section: number; start: number; end: number; note?: string }
export interface Progress { id: string; startedAt: number; deadline: number; answers: Record<number, string>; flags: number[]; current: number; annotations: Annotation[] }
export interface Attempt { id: string; number: number; date: string; score: number; timeUsed: number; revealed: boolean; questions: (Question & { userAnswer: string; correct: boolean })[] }
export const storageKey = (kind: 'content' | 'history' | 'progress' | 'settings', id: string) => `ielts-mock:${kind}:${id}`;
export function read<T>(kind: Parameters<typeof storageKey>[0], id: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  const raw = localStorage.getItem(storageKey(kind, id));
  return raw === null ? fallback : JSON.parse(raw) as T;
}
export function write(kind: Parameters<typeof storageKey>[0], id: string, data: unknown) {
  localStorage.setItem(storageKey(kind, id), JSON.stringify(data));
}
export function remove(kind: Parameters<typeof storageKey>[0], id: string) { localStorage.removeItem(storageKey(kind, id)); }
export function newProgress(): Progress { const now = Date.now(); return { id: crypto.randomUUID(), startedAt: now, deadline: now + 3600000, answers: {}, flags: [], current: 1, annotations: [] }; }
export function grade(content: TestContent, progress: Progress, number: number, now = Date.now()): Attempt {
  const questions = allQuestions(content).map(q => ({ ...q, userAnswer: progress.answers[q.number] ?? '', correct: isCorrect(q, progress.answers[q.number] ?? '') }));
  return { id: progress.id, number, date: new Date(Math.min(now, progress.deadline)).toISOString(), score: questions.filter(q => q.correct).length, timeUsed: Math.max(0, Math.min(3600, Math.floor((now - progress.startedAt) / 1000))), revealed: false, questions };
}
export function download(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
export type Library = Record<TestId, { content: TestContent | null; history: Attempt[]; progress: Progress | null }>;
