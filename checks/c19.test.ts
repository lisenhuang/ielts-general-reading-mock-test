import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { historyStats, addAttempt, validDraft, type C19Attempt } from '../lib/c19';
import { GET as content } from '../app/api/[testId]/content/route';
const GET = (request: NextRequest) => content(request, { params: Promise.resolve({ testId: 'c19-1' }) });
import { createSession, SESSION_COOKIE } from '../lib/auth';
test('history preserves all retakes and avoids duplicate attempt IDs', () => {
  const a: C19Attempt = { id: 'a', date: '2026-01-01', answers: Array(40).fill('dummy'), wrong: [], score: 20, mode: 'auto' };
  assert.deepEqual(historyStats([]), { attempts: 0, best: null, latest: null, improvement: null });
  const history = addAttempt([a], { ...a, id: 'b', score: 25 });
  assert.deepEqual(historyStats(history), { attempts: 2, best: 25, latest: 25, improvement: 5 });
  assert.equal(addAttempt(history, { ...a, id: 'b', score: 23 }).length, 2);
  assert.equal(historyStats(addAttempt(history, { ...a, id: 'c', score: 21 })).improvement, -4);
  const corrected = addAttempt(history, { ...a, score: 22 });
  assert.deepEqual(corrected.map(item => item.id), ['a', 'b']);
  assert.equal(historyStats(corrected).latest, 25);
});
test('draft validation rejects unsafe page and question state', () => {
  const d = { id: 'dummy', deadline: 1000, answers: Array(40).fill(''), review: [1, 40], current: 1, page: 1 };
  assert.equal(validDraft(d), true);
  for (const patch of [{ page: 14 }, { current: 0 }, { review: [41] }, { answers: [] }, { deadline: null }]) assert.equal(validDraft({ ...d, ...patch }), false);
});
test('content handler requires authentication independently of proxy', async () => {
  process.env.SITE_PASSWORD = 'dummy-check-password';
  process.env.SESSION_SECRET = 'dummy-check-session-secret';
  for (const cookie of ['', `${SESSION_COOKIE}=invalid`]) {
    const response = await GET(new NextRequest('http://localhost/api/c19-1/content', { headers: { cookie } }));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  delete process.env.SITE_PASSWORD; delete process.env.SESSION_SECRET;
});
