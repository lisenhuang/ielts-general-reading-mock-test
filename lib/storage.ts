export const storageKey = (kind: 'content' | 'history' | 'progress' | 'settings', id: string) => `ielts-mock:${kind}:${id}`;
export function read<T>(kind: Parameters<typeof storageKey>[0], id: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  const raw = localStorage.getItem(storageKey(kind, id));
  return raw === null ? fallback : JSON.parse(raw) as T;
}
export function write(kind: Parameters<typeof storageKey>[0], id: string, data: unknown) {
  localStorage.setItem(storageKey(kind, id), JSON.stringify(data));
}
