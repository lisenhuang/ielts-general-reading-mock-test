import { NextRequest } from 'next/server';
import { privateContent } from '@/lib/private-content';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export function GET(request: NextRequest) { return privateContent(request, 'c18-1'); }
