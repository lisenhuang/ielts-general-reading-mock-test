import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { readScoring, scoringHeaders as headers } from '@/lib/c19-scoring';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: NextRequest) {
  if (!await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.json({ error: 'Please log in.' }, { status: 401, headers });
  try {
    const entries = await readScoring('c19-1');
    return NextResponse.json({ answers: entries.map(entry => ({ answer: entry.accepted[0], explanation: entry.explanation })) }, { headers });
  } catch { return NextResponse.json({ error: 'Answers are temporarily unavailable. Please try again.' }, { status: 503, headers }); }
}
