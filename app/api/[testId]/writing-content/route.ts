import { NextRequest } from 'next/server';
import { writingContent } from '@/lib/writing-content';
export const dynamic = 'force-dynamic';
export async function GET(request:NextRequest, {params}:{params:Promise<{testId:string}>}) {
  return writingContent(request,(await params).testId);
}
