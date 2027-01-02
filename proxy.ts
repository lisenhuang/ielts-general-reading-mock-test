import { isWritingId } from './lib/writing';
import { NextRequest, NextResponse } from 'next/server';
import { isPrivateTestId } from './lib/private-tests';
import { SESSION_COOKIE, verifySession } from './lib/auth';

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === '/login' || path === '/api/login' || path === '/favicon.ico' ||
      path.startsWith('/_next/static/') || path === '/_next/image') return NextResponse.next();
  // Let dynamic routes return 404 for unknown IDs, including for guests.
  const segment = path.match(/^\/api\/([^/]+)\/(?:content|score|reveal|writing-content|examples|estimate)\/?$/)?.[1] ?? path.match(/^\/([^/.]+)\/?$/)?.[1];
  let candidate = segment;
  try { if (segment) candidate = decodeURIComponent(segment); } catch { /* Malformed paths cannot identify a known test. */ }
  if (candidate && candidate !== 'api' && !(candidate === 'records' && !path.startsWith('/api/')) && !isPrivateTestId(candidate) && !isWritingId(candidate)) {
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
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
