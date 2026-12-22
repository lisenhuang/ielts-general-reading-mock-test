import { NextRequest, NextResponse } from 'next/server';
import { createSession, passwordMatches, safeDestination, secureCookie, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/auth';
import { clearLoginAttempts, reserveLoginAttempt } from '@/lib/login-limit';

export async function POST(request: NextRequest) {
  let destination = '/';
  function failure() {
    const url = new URL('/login', request.url);
    url.searchParams.set('error', '1');
    url.searchParams.set('next', destination);
    return new NextResponse(null, { status: 303, headers: { Location: url.pathname + url.search, 'Cache-Control': 'no-store' } });
  }
  if (request.headers.get('sec-fetch-site') === 'cross-site') return failure();
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
  if (!reserveLoginAttempt(ip)) return failure();
  try {
    // Bound the body before parsing, including chunked requests.
    const reader = request.body?.getReader();
    if (!reader) return failure();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8192) { await reader.cancel(); return failure(); }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
    const form = new URLSearchParams(new TextDecoder().decode(body));
    destination = safeDestination(form.get('next'));
    if (!await passwordMatches(form.get('password') ?? '')) return failure();
    const token = await createSession();
    if (!token) return failure();
    clearLoginAttempts(ip);
    const response = new NextResponse(null, { status: 303, headers: { Location: destination, 'Cache-Control': 'no-store' } });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true, secure: secureCookie(request), sameSite: 'lax', path: '/',
      maxAge: SESSION_SECONDS, expires: new Date(Date.now() + SESSION_SECONDS * 1000),
    });
    return response;
  } catch { return failure(); }
}
