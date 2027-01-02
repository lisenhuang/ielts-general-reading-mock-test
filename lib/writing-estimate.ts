import 'server-only';
import {NextRequest,NextResponse} from 'next/server';
import {SESSION_COOKIE,verifySession} from './auth';
import {isWritingId} from './writing';
import {normalizedEstimate,validEstimateTexts} from './estimate';
const creates=new Map<string,{count:number;until:number}>();
type EstimateJob={id:string;session:string;until:number};
const jobs=new Map<string,EstimateJob>();
const jobLifetimeMs=60*60*1000;
const jobId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
export async function writingEstimate(request:NextRequest,id:string,scoringFetch:typeof fetch=fetch) {
 const headers={'Cache-Control':'private, no-store'};
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
 if(!isWritingId(id))return reply({error:'Not found.'},404);
 const session=request.cookies.get(SESSION_COOKIE)?.value;
 if(!await verifySession(session))return reply({error:'Please log in.'},401);
 const now=Date.now();
 for(const [key,v] of creates)if(v.until<=now)creates.delete(key);
 for(const [key,v] of jobs)if(v.until<=now)jobs.delete(key);
 let body:unknown, path='/jobs',known:EstimateJob|undefined;
 if(request.method==='POST') {
  const data=await request.json().catch(()=>null);
  if(data?.submitted!==true)return reply({error:'Submit your writing first.'},403);
  if(!validEstimateTexts(data.texts))return reply({error:'Provide both task texts (up to 30,000 characters each).'},400);
  const ip=request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'local';
  const rate=creates.get(ip)||{count:0,until:now+3600000};
  if(rate.count>=12)return reply({error:'You can request 12 estimates per hour. Please try again later.'},429);
  rate.count++;creates.set(ip,rate);body={testId:id,texts:data.texts};
 }else {
  const job=request.nextUrl.searchParams.get('job');
  if(!jobId(job))return reply({error:'Invalid job ID.'},400);
  known=jobs.get(job);
  if(!known||known.id!==id||known.session!==session)return reply({error:'Estimate job not found or expired.'},404);
  path+=`/${job}`;
 }
 try {
  if(!process.env.SCORING_SECRET)throw new Error();
  // Each call only enqueues a job or reads its status. The model runs asynchronously.
  const upstream=await scoringFetch(`${process.env.SCORING_URL||'http://host.docker.internal:18894'}${path}`,{method:request.method,headers:{'Content-Type':'application/json','X-Scoring-Secret':process.env.SCORING_SECRET},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!upstream.ok)throw new Error();
  const data=await upstream.json();
  if(request.method==='POST') {
   if(!jobId(data.jobId))throw new Error();jobs.set(data.jobId,{id,session:session!,until:now+jobLifetimeMs});return reply({jobId:data.jobId},202);
  }
  if(!['queued','running','done','error'].includes(data.status)||typeof data.elapsedSeconds!=='number'||!Number.isFinite(data.elapsedSeconds)||data.elapsedSeconds<0)throw new Error();
  if(known&&(data.status==='queued'||data.status==='running'))known.until=now+jobLifetimeMs;
  return reply({status:data.status,elapsedSeconds:data.elapsedSeconds,...(data.status==='done'?{result:normalizedEstimate(data.result)}:{}),...(data.status==='error'?{error:'Band estimation failed. Please try again.'}:{})});
 }catch{return reply({error:'Band estimation is unavailable. Please try again later.'},502);}
}
