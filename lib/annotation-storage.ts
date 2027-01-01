import { copyAnnotations, validAnnotations, recoverAnnotations, type Annotation } from './structured';

type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
function read(storage: StorageAccess, key: string): unknown {
  try { return JSON.parse(storage.getItem(key) || 'null'); } catch { return null; }
}
export function annotationSourceKinds(writing: boolean) {
  return writing ? ['progress', 'progress-backup'] : ['draft', 'draft-backup', 'result'];
}
/** Preserve unrecognized history entries; write only when annotations were recovered. */
export function restoreAttemptAnnotations(storage: StorageAccess, key: (kind: string) => string, writing = false): unknown {
  const history: unknown = JSON.parse(storage.getItem(key('history')) || '[]');
  if (!Array.isArray(history)) return history;
  const sources = annotationSourceKinds(writing).map(kind => read(storage, key(kind)));
  const next = history.map(a => a && typeof a.id === 'string' ? recoverAnnotations(a, sources, writing) : a);
  if (next.some((a, i) => a !== history[i])) storage.setItem(key('history'), JSON.stringify(next));
  if (!writing) {
    const result = read(storage, key('result')) as {id: string; annotations?: Annotation[]} | null;
    if (result && typeof result.id === 'string') {
      const restored = recoverAnnotations(result, [...next, ...sources]);
      if (restored !== result) storage.setItem(key('result'), JSON.stringify(restored));
    }
  }
  return next;
}
/** Remove the history entry and its matching recovery copies together, with rollback on storage failure. */
export function deleteAttemptData(storage: StorageAccess, key: (kind: string) => string, ids: string[], writing = false) {
  const historyKey = key('history');
  const raw = storage.getItem(historyKey);
  const history: unknown = JSON.parse(raw || '[]');
  if (!Array.isArray(history)) throw new Error('Unreadable history');
  const removed = new Set(ids);
  const copies = annotationSourceKinds(writing).map(key).filter(k => {
    const value = read(storage, k) as {id?: string} | null;
    return value?.id !== undefined && removed.has(value.id);
  });
  const snapshots = [historyKey, ...copies].map(k => [k, storage.getItem(k)] as const);
  const next = history.filter(a => !a || !removed.has(a.id));
  try {
    storage.setItem(historyKey, JSON.stringify(next));
    copies.forEach(k => storage.removeItem(k));
  } catch (error) {
    for (const [k, value] of snapshots) {
      try { if (value === null) storage.removeItem(k); else storage.setItem(k, value); } catch { /* Retain the original error. */ }
    }
    throw error;
  }
  return next;
}

/** Update only annotations on the saved attempt and matching recovery copies.
 * Read current storage so unrelated attempts and answer metadata remain untouched.
 * Roll back earlier writes if any storage operation fails; callers must report failure.
 */
export function saveAttemptAnnotations<T extends {id: string; annotations?: Annotation[]}>(storage: StorageAccess, key: (kind: string) => string, id: string, annotations: Annotation[], writing = false): T[] {
  if (!validAnnotations(annotations, writing)) throw new Error('Invalid annotations');
  const historyKey = key('history');
  const history: unknown = JSON.parse(storage.getItem(historyKey) || '[]');
  if (!Array.isArray(history) || !history.some(a => a?.id === id)) throw new Error('Saved attempt not found');
  const next = history.map(a => a?.id === id ? {...a, annotations: copyAnnotations(annotations)} : a);
  const writes: [string, string][] = [[historyKey, JSON.stringify(next)]];
  for (const kind of annotationSourceKinds(writing)) {
    const k = key(kind), raw = storage.getItem(k);
    if (raw === null) continue;
    const copy = JSON.parse(raw);
    if (copy?.id === id) writes.push([k, JSON.stringify({...copy, annotations: copyAnnotations(annotations)})]);
  }
  const snapshots = writes.map(([k]) => [k, storage.getItem(k)] as const);
  try { for (const [k, value] of writes) storage.setItem(k, value); }
  catch (error) {
    for (const [k, value] of snapshots) {
      try { if (value === null) storage.removeItem(k); else storage.setItem(k, value); } catch { /* Report the original failure. */ }
    }
    throw error;
  }
  return next;
}
