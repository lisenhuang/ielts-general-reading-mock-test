import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { createSession, SESSION_COOKIE } from '../lib/auth';
import { syntheticContent } from './structured-fixture';
import { GET as content } from '../app/api/[testId]/content/route';
import { POST as score } from '../app/api/[testId]/score/route';
import { POST as reveal } from '../app/api/[testId]/reveal/route';
import { privateKey, privateTests, privateTestIds, isPrivateTestId } from '../lib/private-tests';

test('eight private tests have ordered IDs, directories, unique env prefixes and stable keys', () => {
 assert.deepEqual(privateTestIds, ['c19-1','c19-2','c19-3','c19-4','c18-1','c18-2','c18-3','c18-4']);
 assert.equal(Object.keys(privateTests).length, 8);
 assert.equal(new Set(privateTestIds.map(id => privateTests[id].env)).size, 8);
 assert.equal(new Set(privateTestIds.map(id => privateKey(id, 'history'))).size, 8);
 assert.equal(privateTests['c19-1'].env, 'C19'); assert.equal(privateTests['c18-1'].env, 'C18');
 assert.equal(privateKey('c19-1','history'), 'ielts-mock:c19-1:history');
 assert.equal(privateKey('c18-1','history'), 'ielts-mock:c18-1:history');
 for (const id of privateTestIds) {
  assert.ok(isPrivateTestId(id)); const meta = privateTests[id];
  assert.equal(id, `c${meta.book}-${meta.testNumber}`);
  assert.equal(meta.directory, `c${meta.book}-test${meta.testNumber}`);
  assert.equal(meta.title, `Cambridge IELTS ${meta.book} — General Training Reading — Test ${meta.testNumber} (${id.toUpperCase()})`);
 }
 for (const id of ['', 'c19-0', 'c19-5', 'c18-5', 'C19-1', '../c19-1', 'constructor', '__proto__', 'toString']) assert.equal(isPrivateTestId(id), false);
});

test('all dynamic routes fail closed, isolate scoring, project content and validate answers', async () => {
 const names = ['PRIVATE_CONTENT_DIR','SITE_PASSWORD','SESSION_SECRET', ...privateTestIds.flatMap(id => [`${privateTests[id].env}_CONTENT_FILE`, `${privateTests[id].env}_SCORING_FILE`])];
 const old = Object.fromEntries(names.map(n => [n, process.env[n]]));
 await mkdir('.checks', { recursive: true });
 const dir = await mkdtemp(join(process.cwd(), '.checks/private-'));
 try {
  for (const n of names) delete process.env[n];
  Object.assign(process.env, { PRIVATE_CONTENT_DIR: dir, SITE_PASSWORD: 'dummy-test-password', SESSION_SECRET: 'dummy-test-secret' });
  const token = await createSession();
  const req = (cookie = token!, answer = 'dummy-0', body: unknown = { answers: Array(40).fill(answer) }) => new NextRequest('http://localhost/api/dummy/score', { method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${cookie}` }, body: JSON.stringify(body) });
  for (const [index, id] of privateTestIds.entries()) {
   const folder = join(dir, privateTests[id].directory), answer = `dummy-${index}`;
   await mkdir(folder);
   await writeFile(join(folder, 'scoring.json'), JSON.stringify({ answers: Array.from({ length: 40 }, () => ({ accepted: [answer], explanation: 'Invented explanation.' })) }));
   const fixture = syntheticContent();
   Object.assign(fixture, { answers: ['must not leak'] });
   Object.assign(fixture.sections[0].groups[0].questions[0], { answer: 'must not leak', explanation: 'must not leak' });
   await writeFile(join(folder, 'content.json'), JSON.stringify(fixture));
   const context = { params: Promise.resolve({ testId: id }) };
   for (const route of [content, score, reveal]) {
    const guest = await route(req(''), context); assert.equal(guest.status, 401); assert.equal(guest.headers.get('cache-control'), 'private, no-store');
   }
   const c = await content(req(), context); assert.equal(c.status, 200); assert.equal(c.headers.get('cache-control'), 'private, no-store');
   const text = await c.text(); assert.ok(!text.includes('must not leak')); assert.deepEqual(Object.keys(JSON.parse(text)), ['sections']);
   const s = await score(req(token!, answer), context); assert.equal(s.headers.get('cache-control'), 'private, no-store');
   assert.deepEqual(await s.json(), { score: 40, correct: Array(40).fill(true) });
   assert.equal((await (await score(req(token!, 'different-dummy'), context)).json()).score, 0);
   const r = await reveal(req(), context); assert.equal(r.headers.get('cache-control'), 'private, no-store');
   assert.deepEqual((await r.json()).answers, Array(40).fill({ answer, explanation: 'Invented explanation.' }));
   assert.equal((await score(req(token!, answer, { answers: Array(39).fill(answer) }), context)).status, 400);
  }
  for (const id of ['c19-5', 'constructor', '../c18-1']) for (const cookie of ['', token!]) for (const route of [content, score, reveal]) {
   const response = await route(req(cookie), { params: Promise.resolve({ testId: id }) });
   assert.equal(response.status, 404); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
 } finally {
  for (const n of names) if (old[n] === undefined) delete process.env[n]; else process.env[n] = old[n];
  await rm(dir, { recursive: true, force: true });
 }
});
