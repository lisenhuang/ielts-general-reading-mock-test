import {NextRequest} from 'next/server';
import {writingEstimate} from '@/lib/writing-estimate';
export const dynamic='force-dynamic';
export async function POST(request:NextRequest,{params}:{params:Promise<{testId:string}>}) {return writingEstimate(request,(await params).testId);}
export const GET=POST;
