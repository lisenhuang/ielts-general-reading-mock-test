import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from './lib/auth';

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === '/login' || path === '/api/login' || path === '/favicon.ico' ||
      path.startsWith('/_next/static/') || path === '/_next/image') return NextResponse.next();
  if (await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) {
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
  if (path === '/api' || path.startsWith('/api/')) {
    return NextResponse.json({ error: 'Please log in.' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
  }
  const login = new URL('/login', request.url);
  login.searchParams.set('next', path + request.nextUrl.search);
  const response = NextResponse.redirect(login);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export const config = { matcher: '/:path*' };
