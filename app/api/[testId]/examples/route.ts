import {NextRequest} from 'next/server';
import {writingExamples} from '@/lib/writing-examples';
export const dynamic='force-dynamic';
export async function POST(request:NextRequest,{params}:{params:Promise<{testId:string}>}) {return writingExamples(request,(await params).testId);}
