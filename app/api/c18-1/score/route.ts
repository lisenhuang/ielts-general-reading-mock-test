import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { compareAnswer, readScoring, scoringHeaders as headers, validAnswers } from '@/lib/c19-scoring';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: NextRequest) {
  if (!await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.json({ error: 'Please log in.' }, { status: 401, headers });
  let answers: unknown;
  try {
    const body = await request.text();
    if (body.length > 130000) throw new Error();
    answers = JSON.parse(body)?.answers;
  } catch { return NextResponse.json({ error: 'Invalid answers.' }, { status: 400, headers }); }
  if (!validAnswers(answers)) return NextResponse.json({ error: 'Invalid answers.' }, { status: 400, headers });
  try {
    const entries = await readScoring('c18-1');
    const correct = answers.map((answer, i) => compareAnswer(answer, entries[i].accepted));
    return NextResponse.json({ score: correct.filter(Boolean).length, correct }, { headers });
  } catch { return NextResponse.json({ error: 'Scoring is temporarily unavailable. Please try again.' }, { status: 503, headers }); }
}
