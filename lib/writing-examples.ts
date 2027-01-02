import 'server-only';
import {NextRequest,NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {SESSION_COOKIE,verifySession} from './auth';
import {isWritingId,writingTests} from './writing';
import {validateExamples,projectExamples} from './examples';
export async function writingExamples(request:NextRequest,id:string,readText=(file:string)=>readFile(/* turbopackIgnore: true */ file,'utf8'),scoringFetch:typeof fetch=fetch) {
 const headers={'Cache-Control':'private, no-store'};
 const error=(error:string,status:number)=>NextResponse.json({error},{status,headers});
 if(!isWritingId(id))return error('Not found.',404);
 if(!await verifySession(request.cookies.get(SESSION_COOKIE)?.value))return error('Please log in.',401);
 const body=await request.json().catch(()=>null);
 if(body?.submitted!==true)return error('Submit your writing first.',403);
 try {
  const file=process.env[`${id.toUpperCase().replaceAll('-','_')}_EXAMPLES_FILE`]||join(process.env.PRIVATE_CONTENT_DIR||'/private',writingTests[id].directory,'examples.json');
  let raw:string;
  try{raw=await readText(file);}catch(error){
   // Root-owned mode-600 source files stay private and unchanged. The existing
   // authenticated host scorer can read them without elevating the web container.
   if((error as NodeJS.ErrnoException).code!=='EACCES'||!process.env.SCORING_SECRET)throw error;
   const response=await scoringFetch(`${process.env.SCORING_URL||'http://host.docker.internal:18894'}/examples/${id}`,{headers:{'X-Scoring-Secret':process.env.SCORING_SECRET},cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error();raw=await response.text();
  }
  const data:unknown=JSON.parse(raw);
  validateExamples(data);if(data.id!==id)throw new Error();
  return NextResponse.json(projectExamples(data),{headers});
 }catch{return error('Band 7.0 examples are unavailable. Please retry.',503);}
}
