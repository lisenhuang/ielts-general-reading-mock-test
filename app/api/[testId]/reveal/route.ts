import { NextRequest, NextResponse } from 'next/server';
import { privateReveal } from '@/lib/private-handlers';
import { isPrivateTestId } from '@/lib/private-tests';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: NextRequest, context: { params: Promise<{ testId: string }> }) {
  const { testId } = await context.params;
  if (!isPrivateTestId(testId)) return NextResponse.json({ error: 'Test not found.' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  return privateReveal(request, testId);
}
