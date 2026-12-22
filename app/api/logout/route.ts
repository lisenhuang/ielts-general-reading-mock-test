import { NextRequest, NextResponse } from 'next/server';
import { secureCookie, SESSION_COOKIE } from '@/lib/auth';

export async function POST(request: NextRequest) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return NextResponse.json({ error: 'Request not allowed.' }, { status: 403 });
  }
  const response = new NextResponse(null, { status: 303, headers: { Location: '/login', 'Cache-Control': 'no-store' } });
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true, secure: secureCookie(request), sameSite: 'lax', path: '/', maxAge: 0, expires: new Date(0),
  });
  return response;
}
