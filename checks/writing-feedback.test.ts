import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {NextRequest} from 'next/server';
import {createSession,SESSION_COOKIE} from '../lib/auth';
import {roundBand,overallBand,validEstimate,normalizedEstimate,validEstimateTexts} from '../lib/estimate';
import {validateExamples,projectExamples} from '../lib/examples';
import {writingExamples} from '../lib/writing-examples';
import {writingEstimate} from '../lib/writing-estimate';
import {saveWritingEstimate} from '../lib/writing-estimate-storage';
import {validWritingHistory,writingKey} from '../lib/writing';
import {collectData,importData,parseDataFile} from '../lib/data-transfer';
import {buildRecords,recordChip} from '../lib/records';
import {proxy} from '../proxy';
import {syntheticExamples,syntheticEstimate,syntheticAttempt} from './writing-feedback-fixture';

test('estimate calibration, half-up rounding and strict nested validation',()=>{
 for(const [n,want] of [[6.24,6],[6.25,6.5],[6.74,6.5],[6.75,7],[-2,0],[12,9]])assert.equal(roundBand(n),want);
 assert.equal(overallBand(6,7),6.5);assert.equal(overallBand(5,7),6.5);
 assert.equal(validEstimate(syntheticEstimate()),true);
 for(const mutate of [(x:any)=>x.extra=true,(x:any)=>x.tasks.pop(),(x:any)=>x.tasks[0].criteria.grammar=6.1,(x:any)=>x.tasks[0].criteria.extra=6,(x:any)=>x.tasks[0].reasons.task='',(x:any)=>x.tasks[0].topFixes.pop(),(x:any)=>x.tasks[0].underlength=false,(x:any)=>x.tasks[0].band=8,(x:any)=>x.tasks[0].wordCount=-1,(x:any)=>x.estimatedAt='bad',(x:any)=>x.model='other',(x:any)=>x.overall=9]){const e=syntheticEstimate();mutate(e);assert.equal(validEstimate(e),false);}
 assert.equal(normalizedEstimate({...syntheticEstimate(),overall:9}).overall,6.5);
 for(const texts of [null,{}, {1:'a'}, {1:1,2:''},{1:'',2:'',extra:''},{1:'a'.repeat(30001),2:''}])assert.equal(validEstimateTexts(texts),false);
 assert.equal(validEstimateTexts({1:'a'.repeat(30000),2:''}),true);
});
test('examples require two ordered tasks, five notes/paragraphs, six phrases and exact counts',()=>{
 assert.doesNotThrow(()=>validateExamples(syntheticExamples()));
 for(const mutate of [(x:any)=>x.id='../bad',(x:any)=>x.tasks.reverse(),(x:any)=>x.tasks[0].band=6,(x:any)=>x.tasks[0].paragraphs.pop(),(x:any)=>x.tasks[0].notes[0].n=2,(x:any)=>x.tasks[0].notes[0].title='',(x:any)=>x.tasks[1].keyPhrases.pop(),(x:any)=>x.tasks[1].wordCount++]){const e=syntheticExamples();mutate(e);assert.throws(()=>validateExamples(e));}
 const e:any=syntheticExamples();e.secret='synthetic-extra';e.tasks[0].extra=true;e.tasks[0].notes[0].extra=true;assert.deepEqual(projectExamples(e),syntheticExamples());
});
test('examples handler protects access and projects only validated dummy content',async()=>{
 const env={...process.env},dir=await mkdtemp(join(process.cwd(),'.checks/examples-'));
 try{
  process.env.SITE_PASSWORD='dummy';process.env.SESSION_SECRET='dummy-feedback-session';
  const file=join(dir,'examples.json');process.env.C19_WRITING_1_EXAMPLES_FILE=file;
  const cookie=`${SESSION_COOKIE}=${await createSession()}`;
  const req=(body:unknown,auth=true)=>new NextRequest('http://localhost/api/c19-writing-1/examples',{method:'POST',headers:auth?{cookie}:{},body:JSON.stringify(body)});
  assert.equal((await writingExamples(req({submitted:true},false),'c19-writing-1')).status,401);
  for(const submitted of [false,undefined,1,'true'])assert.equal((await writingExamples(req({submitted}),'c19-writing-1')).status,403);
  assert.equal((await writingExamples(req({submitted:true}),'unknown')).status,404);
  process.env.SCORING_SECRET='dummy-example-read-secret';
  const denied=async()=>{throw Object.assign(new Error('Permission denied'),{code:'EACCES'});};
  const fallback=await writingExamples(req({submitted:true}),'c19-writing-1',denied,async(_url,init)=>{assert.equal((init!.headers as Record<string,string>)['X-Scoring-Secret'],'dummy-example-read-secret');return Response.json({...syntheticExamples(),extra:'hidden'});});
  assert.equal(fallback.status,200);assert.deepEqual(await fallback.json(),syntheticExamples());
  assert.equal((await writingExamples(req({submitted:true}),'c19-writing-1',denied,async()=>Response.json({},{status:503}))).status,503);
  assert.equal((await writingExamples(req({submitted:true}),'c19-writing-1')).status,503);
  await writeFile(file,JSON.stringify({...syntheticExamples(),privateExtra:'synthetic-hidden'}));
  const response=await writingExamples(req({submitted:true}),'c19-writing-1');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual(await response.json(),syntheticExamples());
  for(const bad of [{},syntheticExamples('c18-writing-1')]){await writeFile(file,JSON.stringify(bad));assert.equal((await writingExamples(req({submitted:true}),'c19-writing-1')).status,503);}
  for(const endpoint of ['examples','estimate']){assert.equal((await proxy(new NextRequest(`http://localhost/api/c19-writing-1/${endpoint}`))).status,401);assert.equal((await proxy(new NextRequest(`http://localhost/api/unknown/${endpoint}`))).headers.get('x-middleware-next'),'1');}
 }finally{for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);await rm(dir,{recursive:true,force:true});}
});
test('estimate handler validates, rate limits and validates upstream results with stub fetch',async()=>{
 const env={...process.env};
 try{
  process.env.SITE_PASSWORD='dummy';process.env.SESSION_SECRET='dummy-estimate-session';process.env.SCORING_SECRET='dummy-scoring-only';
  const cookie=`${SESSION_COOKIE}=${await createSession()}`,jobId='a'.repeat(32);
  const req=(body:unknown={submitted:true,texts:{1:'',2:''}},auth=true,ip='feedback-check')=>new NextRequest('http://localhost/api/c19-writing-1/estimate',{method:'POST',headers:{...(auth?{cookie}:{}),'x-forwarded-for':ip},body:JSON.stringify(body)});
  let calls=0;
  const stub:typeof fetch=async(_url,init)=>{calls++;assert.equal((init!.headers as Record<string,string>)['X-Scoring-Secret'],'dummy-scoring-only');return Response.json({jobId,extra:true},{status:202});};
  assert.equal((await writingEstimate(req(undefined,false),'c19-writing-1',stub)).status,401);
  assert.equal((await writingEstimate(req(),'unknown',stub)).status,404);
  assert.equal((await writingEstimate(req({submitted:false}),'c19-writing-1',stub)).status,403);
  assert.equal((await writingEstimate(req({submitted:true,texts:{1:'x'.repeat(30001),2:''}}),'c19-writing-1',stub)).status,400);assert.equal(calls,0);
  for(let i=0;i<12;i++){const r=await writingEstimate(req(),'c19-writing-1',stub);assert.equal(r.status,202);assert.deepEqual(await r.json(),{jobId});}
  assert.equal((await writingEstimate(req(),'c19-writing-1',stub)).status,429);assert.equal(calls,12);
  const get=(job=jobId)=>new NextRequest(`http://localhost/api/c19-writing-1/estimate?job=${job}`,{headers:{cookie}});
  assert.equal((await writingEstimate(get('bad'),'c19-writing-1',stub)).status,400);
  assert.equal((await writingEstimate(get('b'.repeat(32)),'c19-writing-1',stub)).status,404);
  assert.equal((await writingEstimate(get(),'c18-writing-1',stub)).status,404);
  let r=await writingEstimate(get(),'c19-writing-1',async()=>Response.json({status:'done',elapsedSeconds:12,result:{...syntheticEstimate(),overall:9},extra:'hidden'}));assert.equal(r.status,200);assert.equal((await r.json()).result.overall,6.5);
  for(const data of [{status:'done',elapsedSeconds:2,result:{}},{status:'bad',elapsedSeconds:2},{status:'running',elapsedSeconds:-1}])assert.equal((await writingEstimate(get(),'c19-writing-1',async()=>Response.json(data))).status,502);
  r=await writingEstimate(req(undefined,true,'unreachable-check'),'c19-writing-1',async()=>{throw new Error('private upstream details');});assert.equal(r.status,502);assert.deepEqual(await r.json(),{error:'Band estimation is unavailable. Please try again later.'});
 }finally{for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);}
});
class Memory {values=new Map<string,string>();getItem(k:string){return this.values.get(k)??null;}setItem(k:string,v:string){this.values.set(k,v);}removeItem(k:string){this.values.delete(k);}}
test('estimate save preserves current annotations/other attempts, export/import and Records chip',()=>{
 const storage=new Memory(),a=syntheticAttempt(),key=writingKey('c19-writing-1','history');
 a.annotations=[{id:'note',anchor:'t1-prompt-0',start:0,end:3,note:'Synthetic saved note'}];
 storage.setItem(key,JSON.stringify([a,{...a,id:'another'}]));
 assert.deepEqual(saveWritingEstimate(storage,'c19-writing-1',a.id,a.estimate!),a);
 assert.equal(JSON.parse(storage.getItem(key)!)[1].id,'another');
 assert.throws(()=>saveWritingEstimate(storage,'c19-writing-1','deleted',a.estimate!));
 const bad=structuredClone(a);bad.estimate!.tasks[0].wordCount++;assert.equal(validWritingHistory([bad]),false);
 const file=parseDataFile(JSON.stringify(collectData(storage))),target=new Memory();importData(target,file,'merge');assert.deepEqual(collectData(target).data,file.data);
 assert.match(recordChip(buildRecords({[key]:[a]})[0]),/· Estimated Band 6\.5$/);
});
