import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { createSession, passwordMatches, verifySession, safeDestination, secureCookie, SESSION_COOKIE, SESSION_SECONDS } from '../lib/auth';
import { reserveLoginAttempt } from '../lib/login-limit';
import { proxy } from '../proxy';
import { POST as login } from '../app/api/login/route';
import { POST as logout } from '../app/api/logout/route';

beforeEach(() => {
  process.env.SITE_PASSWORD = 'dummy-test-password';
  process.env.SESSION_SECRET = 'dummy-test-session-secret-for-checks-only';
});
after(() => { delete process.env.SITE_PASSWORD; delete process.env.SESSION_SECRET; });

test('password comparison accepts only the exact password', async () => {
  assert.equal(await passwordMatches('dummy-test-password'), true);
  for (const value of ['', 'wrong', ' dummy-test-password', 'DUMMY-TEST-PASSWORD']) assert.equal(await passwordMatches(value), false);
});

test('session signature and expiry are verified', async () => {
  const now = 1700000000000;
  const token = (await createSession(now))!;
  assert.equal(await verifySession(token, now), true);
  assert.equal(await verifySession(token, now + SESSION_SECONDS * 1000 - 1), true);
  assert.equal(await verifySession(token, now + SESSION_SECONDS * 1000), false);
  assert.equal(await verifySession(token.replace(/\d+/, '9999999999'), now), false);
  const last = token.at(-1) === 'a' ? 'b' : 'a';
  assert.equal(await verifySession(token.slice(0, -1) + last, now), false);
  for (const value of [undefined, '', 'invalid', token + '.extra']) assert.equal(await verifySession(value, now), false);
  process.env.SESSION_SECRET = 'different-dummy-secret';
  assert.equal(await verifySession(token, now), false);
});

test('missing configuration fails closed', async () => {
  const token = (await createSession())!;
  for (const name of ['SITE_PASSWORD', 'SESSION_SECRET']) {
    const dummy = process.env[name];
    delete process.env[name];
    assert.equal(await passwordMatches('dummy-test-password'), false);
    assert.equal(await createSession(), null);
    assert.equal(await verifySession(token), false);
    process.env[name] = dummy;
  }
});

test('destinations remain local', () => {
  assert.equal(safeDestination('/practice?test=1'), '/practice?test=1');
  for (const value of ['https://example.com', '//example.com', '/\\example.com', '/\n/example.com', '/login', '/api/logout', null]) assert.equal(safeDestination(value), '/');
});

test('proxy protects pages, APIs and nonpublic assets', async () => {
  for (const path of ['/', '/deep/link?test=1', '/icon.svg', '/private.json']) {
    const response = await proxy(new NextRequest(`http://localhost${path}`));
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get('location')!).pathname, '/login');
  }
  assert.equal((await proxy(new NextRequest('http://localhost/api/private'))).status, 401);
  assert.equal((await proxy(new NextRequest('http://localhost/api'))).status, 401);
  const { privateTestIds } = await import('../lib/private-tests');
  for (const id of privateTestIds) {
    assert.equal((await proxy(new NextRequest(`http://localhost/${id}`))).status, 307);
    assert.equal((await proxy(new NextRequest(`http://localhost/${id.replace('-', '%2D')}`))).status, 307);
    for (const endpoint of ['content', 'score', 'reveal']) assert.equal((await proxy(new NextRequest(`http://localhost/api/${id}/${endpoint}`))).status, 401);
  }
  for (const path of ['/unknown', '/api/unknown/content', '/api/records/content', '/api/c19-5/score', '/api/c18-5/reveal']) {
    assert.equal((await proxy(new NextRequest(`http://localhost${path}`))).headers.get('x-middleware-next'), '1');
  }
  for (const path of ['/login', '/api/login', '/_next/static/file.js', '/_next/image', '/favicon.ico']) {
    assert.equal((await proxy(new NextRequest(`http://localhost${path}`))).headers.get('x-middleware-next'), '1');
  }
  const token = await createSession();
  const response = await proxy(new NextRequest('http://localhost/', { headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
  assert.equal(response.headers.get('x-middleware-next'), '1');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
});

test('login issues a secure session and logout clears it', async () => {
  const request = (password: string) => new NextRequest('http://localhost/api/login', {
    method: 'POST', headers: { 'x-forwarded-proto': 'https', 'x-forwarded-for': 'test-login' },
    body: new URLSearchParams({ password, next: '/?practice=1' }),
  });
  const rejected = await login(request('wrong'));
  assert.equal(rejected.cookies.get(SESSION_COOKIE), undefined);
  assert.equal(new URL(rejected.headers.get('location')!, 'http://localhost').searchParams.get('error'), '1');
  const response = await login(request('dummy-test-password'));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/?practice=1');
  const cookie = response.cookies.get(SESSION_COOKIE)!;
  assert.equal(await verifySession(cookie.value), true);
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.secure, true);
  assert.equal(cookie.sameSite, 'lax');
  assert.equal(cookie.path, '/');
  assert.equal(cookie.maxAge, SESSION_SECONDS);
  const cleared = await logout(new NextRequest('http://localhost/api/logout', { method: 'POST' }));
  assert.equal(cleared.cookies.get(SESSION_COOKIE)?.maxAge, 0);
  assert.equal(cleared.headers.get('location'), '/login');
  assert.equal(secureCookie(new Request('https://localhost')), true);
});

test('rate limiting bounds attempts and expires', () => {
  for (let i = 0; i < 5; i++) assert.equal(reserveLoginAttempt('test-limit', 1000), true);
  assert.equal(reserveLoginAttempt('test-limit', 1001), false);
  assert.equal(reserveLoginAttempt('other-ip', 1001), true);
  assert.equal(reserveLoginAttempt('test-limit', 901000), true);
});

test('records pages require a session while unknown paths still pass through', async () => {
  assert.equal(SESSION_COOKIE, 'ielts-mock-session');
  for (const path of ['/records', '/records/', '/records/unknown']) {
    const response = await proxy(new NextRequest(`http://localhost${path}`));
    assert.equal(response.status, 307);
    const location = new URL(response.headers.get('location')!);
    assert.equal(location.pathname, '/login');
    assert.equal(location.searchParams.get('next'), path);
    const token = await createSession();
    assert.equal((await proxy(new NextRequest(`http://localhost${path}`, {headers:{cookie:`${SESSION_COOKIE}=${token}`}}))).headers.get('x-middleware-next'),'1');
  }
  assert.equal((await proxy(new NextRequest('http://localhost/unknown-records'))).headers.get('x-middleware-next'),'1');
});
