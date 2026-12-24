import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateContent, partFor, annotationSegments } from '../lib/structured';
import { syntheticContent } from './structured-fixture';
test('structure requires complete sequential questions, inline gaps and choices', () => {
  validateContent(syntheticContent());
  for (const mutate of [(c: ReturnType<typeof syntheticContent>) => { c.sections[0].groups[0].questions[0].number = 40; }, (c: ReturnType<typeof syntheticContent>) => { c.sections[0].groups[1].options = []; }, (c: ReturnType<typeof syntheticContent>) => { c.sections[1].groups[0].questions[0].prompt = 'Missing gap'; }, (c: ReturnType<typeof syntheticContent>) => { c.sections.pop(); }]) {
    const c = syntheticContent(); mutate(c); assert.throws(() => validateContent(c));
  }
});
test('navigation crosses each part boundary', () => {
  assert.deepEqual([1,14,15,27,28,40].map(partFor), [0,0,1,1,2,2]);
});
test('annotation offsets survive repeated words and overlapping selections', () => {
  const text = 'one two one';
  const a = { id: 'a', anchor: 'dummy', start: 8, end: 11 };
  const segments = annotationSegments(text, [a, { ...a, id: 'b', start: 4, end: 10 }]);
  assert.equal(segments.map(s => s.text).join(''), text);
  assert.equal(segments.filter(s => s.marked).map(s => s.text).join(''), 'two one');
  assert.equal(annotationSegments(text, [a]).filter(s => s.marked)[0].start, 8);
});
test('authenticated content response projects public fields and never the key', async () => {
  const { mkdir, mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { NextRequest } = await import('next/server');
  const { createSession, SESSION_COOKIE } = await import('../lib/auth');
  const { GET } = await import('../app/api/[testId]/content/route');
  const context = { params: Promise.resolve({ testId: 'c19-1' }) };
  await mkdir('.checks', { recursive: true });
  const dir = await mkdtemp(join(process.cwd(), '.checks/content-unit-'));
  const path = join(dir, 'dummy.json');
  process.env.C19_CONTENT_FILE = path;
  process.env.SITE_PASSWORD = 'dummy-test-password'; process.env.SESSION_SECRET = 'dummy-test-secret';
  try {
    const data = syntheticContent();
    Object.assign(data, { answers: ['DO NOT DISCLOSE'] });
    Object.assign(data.sections[0].groups[0].questions[0], { answer: 'DO NOT DISCLOSE', explanation: 'DO NOT DISCLOSE' });
    await writeFile(path, JSON.stringify(data));
    const request = new NextRequest('http://localhost/api/c19-1/content', { headers: { cookie: `${SESSION_COOKIE}=${await createSession()}` } });
    const response = await GET(request, context);
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const body = await response.text(); assert.ok(!body.includes('DO NOT DISCLOSE')); validateContent(JSON.parse(body));
    await writeFile(path, '{}');
    assert.equal((await GET(request, context)).status, 503);
  } finally { delete process.env.C19_CONTENT_FILE; delete process.env.SITE_PASSWORD; delete process.env.SESSION_SECRET; await rm(dir, { recursive: true, force: true }); }
});

test('matching style and grouped multi-answer metadata retain numbered scoring slots', async () => {
  const { matchingStyle, questionUnits } = await import('../lib/structured');
  const content = syntheticContent();
  const group = content.sections[0].groups[1];
  assert.equal(matchingStyle(group), 'dropdown');
  group.options = ['A','B'].map(value=>({value,text:value}));
  assert.equal(matchingStyle(group), 'table');
  group.matchingStyle = 'dropdown'; assert.equal(matchingStyle(group), 'dropdown');
  const mcq = content.sections[2].groups.at(-1)!;
  mcq.choose = 3; mcq.options = mcq.questions[0].options;
  validateContent(content);
  assert.deepEqual(questionUnits([mcq]), [{numbers:[38,39,40],label:'38-40'}]);
  mcq.choose = 2; assert.throws(()=>validateContent(content));
});
