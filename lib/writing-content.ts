import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SESSION_COOKIE, verifySession } from './auth';
import { isWritingId, writingTests, validateWriting } from './writing';
export async function writingContent(request:NextRequest, id:string) {
  const headers = {'Cache-Control':'private, no-store'};
  if (!isWritingId(id)) return NextResponse.json({error:'Not found.'},{status:404,headers});
  if (!await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.json({error:'Please log in.'},{status:401,headers});
  try {
    if (!writingTests[id].available) throw new Error();
    const file = process.env[`${id.toUpperCase().replaceAll('-','_')}_FILE`] || join(process.env.PRIVATE_CONTENT_DIR || '/private',writingTests[id].directory,'writing.json');
    const data:unknown = JSON.parse(await readFile(/* turbopackIgnore: true */ file,'utf8'));
    validateWriting(data);
    if (data.id !== id) throw new Error();
    return NextResponse.json({id:data.id,title:writingTests[id].title,tasks:data.tasks.map(t=>({task:t.task,minutes:t.minutes,minWords:t.minWords,instructions:t.instructions,prompt:t.prompt,bullets:t.bullets,question:t.question,closing:t.closing}))},{headers});
  } catch { return NextResponse.json({error:'Private writing content is unavailable.'},{status:503,headers}); }
}
