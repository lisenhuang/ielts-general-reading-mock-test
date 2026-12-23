import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { isPrivatePage } from '../lib/private-pages';
import { parseAnswerKey, compareAnswer, historyStats, addAttempt, validDraft, type C19Attempt } from '../lib/c19';
import { GET } from '../app/api/private-pages/c19-test1/[name]/route';
import { createSession, SESSION_COOKIE } from '../lib/auth';
test('private page whitelist accepts only the fourteen exact filenames', () => {
  for (let n = 1; n <= 13; n++) assert.equal(isPrivatePage(`reading-${String(n).padStart(2, '0')}.jpg`), true);
  assert.equal(isPrivatePage('answer-key.jpg'), true);
  for (const name of ['reading-00.jpg', 'reading-14.jpg', 'reading-1.jpg', '../answer-key.jpg', '%2e%2e%2fanswer-key.jpg', 'answer-key.jpg/extra', 'answer-key.jpg\n', 'answer-key.JPG', '/etc/passwd', 'reading-01.jpg\0']) assert.equal(isPrivatePage(name), false);
});
test('answer parsing requires forty entries and preserves slash alternatives', () => {
  const answers = Array.from({ length: 40 }, (_, i) => `dummy ${i}/sample ${i}`);
  assert.deepEqual(parseAnswerKey(answers.join('\r\n')), answers);
  assert.deepEqual(parseAnswerKey(answers.join(', ')), answers);
  for (const value of ['', answers.slice(1).join('\n'), answers.concat('extra').join(','), answers.map((a, i) => i === 5 ? '' : a).join('\n'), answers.map((a, i) => i === 5 ? 'value/' : a).join(',')]) assert.throws(() => parseAnswerKey(value));
});
test('comparison normalizes case, surrounding and repeated spaces without fuzzy matching', () => {
  assert.equal(compareAnswer('  SAMPLE   WORD ', 'different/sample word'), true);
  assert.equal(compareAnswer('', ' / '), false);
  assert.equal(compareAnswer('words', 'word'), false);
  assert.equal(compareAnswer('word!', 'word'), false);
});
test('history preserves all retakes and avoids duplicate attempt IDs', () => {
  const a: C19Attempt = { id: 'a', date: '2026-01-01', answers: Array(40).fill('dummy'), wrong: [], score: 20, mode: 'self' };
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
test('page handler itself requires a valid session, independently of proxy', async () => {
  process.env.SITE_PASSWORD = 'dummy-check-password';
  process.env.SESSION_SECRET = 'dummy-check-session-secret';
  try {
    for (const cookie of ['', `${SESSION_COOKIE}=invalid`]) {
      const response = await GET(new NextRequest('http://localhost/api/private-pages/c19-test1/reading-01.jpg', { headers: { cookie } }), { params: Promise.resolve({ name: 'reading-01.jpg' }) });
      assert.equal(response.status, 401);
      assert.match(response.headers.get('content-type')!, /application\/json/);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
    }
    const token = await createSession();
    const request = new NextRequest('http://localhost/api/private-pages/c19-test1/invalid', { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
    assert.equal((await GET(request, { params: Promise.resolve({ name: '../answer-key.jpg' }) })).status, 404);
  } finally { delete process.env.SITE_PASSWORD; delete process.env.SESSION_SECRET; }
});
