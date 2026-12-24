import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { normalizeAnswer, compareAnswer } from '../lib/c19-scoring';
import { privateScore, privateReveal } from '../lib/private-handlers';
const score = (request: NextRequest) => privateScore(request, 'c19-1');
const reveal = (request: NextRequest) => privateReveal(request, 'c19-1');
import { createSession, SESSION_COOKIE } from '../lib/auth';

test('dummy normalization and final-word plural comparison', () => {
  assert.equal(normalizeAnswer(' “The  ALPHA–bravo!” '), 'alpha bravo');
  for (const [answer, expected] of [[' ALPHA ', 'alpha'], ['“alpha!”', 'alpha'], ['alpha’s', "alpha's"], ['an alpha-bravo', 'the alpha bravo'], ['alpha tokens', 'alpha token'], ['alpha boxes', 'alpha box'], ['alpha brush', 'alpha brushes'], ['alpha', 'alphas']]) assert.equal(compareAnswer(answer, [expected]), true);
  assert.equal(compareAnswer('bravo', ['alpha', 'bravo']), true);
  for (const [answer, expected] of [['', 'alpha'], ['!!!', 'alpha'], ['alph', 'alpha'], ['alphas token', 'alpha token'], ['alpha token', 'bravo token'], ['A', 'B'], ['alpha bravo', 'alphabravo'], ['42', '42s']]) assert.equal(compareAnswer(answer, [expected]), false);
});

test('authenticated routes validate runtime dummy files and disclose only requested fields', async () => {
  await mkdir('.checks', { recursive: true });
  const dir = await mkdtemp(join(process.cwd(), '.checks/scoring-'));
  const names = ['SITE_PASSWORD', 'SESSION_SECRET', 'C19_SCORING_FILE', 'PRIVATE_CONTENT_DIR'] as const;
  const previous = Object.fromEntries(names.map(n => [n, process.env[n]]));
  process.env.SITE_PASSWORD = 'dummy-password'; process.env.SESSION_SECRET = 'dummy-session-secret';
  process.env.PRIVATE_CONTENT_DIR = dir; delete process.env.C19_SCORING_FILE;
  const path = join(dir, 'c19-test1', 'scoring.json');
  const fixture = { answers: Array.from({ length: 40 }, () => ({ accepted: ['alpha', 'bravo'], explanation: 'Dummy explanation only.' })) };
  try {
    const token = await createSession();
    const request = (body: unknown = { answers: Array(40).fill('') }, cookie = token!, raw = false) => new NextRequest('http://localhost/api/c19-1/score', { method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${cookie}` }, body: raw ? String(body) : JSON.stringify(body) });
    for (const route of [score, reveal]) for (const cookie of ['', 'invalid', (await createSession(0))!]) {
      const response = await route(request(undefined, cookie));
      assert.equal(response.status, 401); assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.deepEqual(await response.json(), { error: 'Please log in.' });
    }
    for (const body of [null, {}, { answers: [] }, { answers: Array(39).fill('') }, { answers: Array(41).fill('') }, { answers: Array(40).fill(1) }, { answers: Array(40).fill('x'.repeat(501)) }]) assert.equal((await score(request(body))).status, 400);
    assert.equal((await score(request('{', token!, true))).status, 400);
    assert.equal((await score(request(' '.repeat(130001), token!, true))).status, 400);
    for (const route of [score, reveal]) assert.equal((await route(request())).status, 503);
    await mkdir(join(dir, 'c19-test1'));
    await writeFile(path, JSON.stringify(fixture));
    const response = await score(request({ answers: [' ALPHA! ', 'bravo', ...Array(38).fill('charlie')] }));
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), { score: 2, correct: [true, true, ...Array(38).fill(false)] });
    const revealed = await reveal(request());
    assert.equal(revealed.status, 200); assert.equal(revealed.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await revealed.json(), { answers: fixture.answers.map(e => ({ answer: e.accepted[0], explanation: e.explanation })) });
    for (const bad of ['{', 'null', JSON.stringify({ answers: [] }), JSON.stringify({ answers: fixture.answers.map((e, i) => i ? e : { accepted: [], explanation: 'Dummy' }) }), JSON.stringify({ answers: fixture.answers.map(e => ({ ...e, explanation: 1 })) }), JSON.stringify({ answers: fixture.answers.map(e => ({ ...e, accepted: ['!!!'] })) })]) {
      await writeFile(path, bad);
      for (const route of [score, reveal]) {
        const failed = await route(request()); assert.equal(failed.status, 503);
        assert.equal(failed.headers.get('cache-control'), 'private, no-store');
        const payload = await failed.json(); assert.deepEqual(Object.keys(payload), ['error']);
        assert.doesNotMatch(JSON.stringify(payload), /alpha|Dummy|scoring\.json/);
      }
    }
    process.env.C19_SCORING_FILE = join(dir, 'override.json');
    await writeFile(process.env.C19_SCORING_FILE, JSON.stringify(fixture));
    assert.equal((await score(request())).status, 200);
  } finally {
    for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
    await rm(dir, { recursive: true, force: true });
  }
});
