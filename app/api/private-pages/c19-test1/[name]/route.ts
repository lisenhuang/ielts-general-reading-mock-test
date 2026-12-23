import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { isPrivatePage } from '@/lib/private-pages';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
export async function GET(request: NextRequest, context: { params: Promise<{ name: string }> }) {
  if (!await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.json({ error: 'Please log in.' }, { status: 401, headers });
  const { name } = await context.params;
  if (!isPrivatePage(name)) return NextResponse.json({ error: 'Page not found.' }, { status: 404, headers });
  try {
    const bytes = await readFile(join(process.env.PRIVATE_CONTENT_DIR || '/private', 'c19-test1', 'pages', name));
    return new Response(bytes, { headers: { ...headers, 'Content-Type': 'image/jpeg' } });
  } catch { return NextResponse.json({ error: 'Page unavailable.' }, { status: 404, headers }); }
}
