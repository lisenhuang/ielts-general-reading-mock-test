import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {writingIds,writingTests,isWritingId,wordCount,validateWriting,validWritingDraft,validWritingHistory,writingAttempt,type WritingDraft} from '../lib/writing';
import {syntheticWriting} from './writing-fixture';
import {writingContent} from '../lib/writing-content';
import {createSession,SESSION_COOKIE} from '../lib/auth';
test('word count uses whitespace tokens containing Unicode letters or digits',()=>{
 for(const [text,count] of [['',0],[' \n\t ',0],['one  two\nthree',3],['well-known 123 1.5',3],['... — ! @#$',0],['hello! (world) A1',3],['你好 café ٢',3]] as const) assert.equal(wordCount(text),count);
});
test('eight metadata entries, six verified pairs and two blocked source pairs',()=>{
 assert.equal(writingIds.length,8);assert.equal(writingIds.filter(id=>writingTests[id].available).length,6);
 for(const book of [19,18])for(const n of [1,2,3,4])assert.equal(writingTests[`c${book}-writing-${n}`].directory,`c${book}-test${n}`);
 assert.equal(isWritingId('../private'),false);assert.equal(isWritingId('__proto__'),false);
});
test('strict Writing content schema',()=>{
 const c=syntheticWriting();assert.doesNotThrow(()=>validateWriting(c));
 for(const mutate of [(x:any)=>x.tasks.pop(),(x:any)=>x.tasks[0].prompt=[],(x:any)=>x.tasks[0].bullets.pop(),(x:any)=>x.tasks[1].minWords=150,(x:any)=>x.tasks[0].task=2,(x:any)=>x.tasks[1].instructions=[''],(x:any)=>x.tasks[1].closing=null,(x:any)=>x.tasks[1].question=[]]){const copy=structuredClone(c);mutate(copy);assert.throws(()=>validateWriting(copy));}
});
const draft:WritingDraft={id:'dummy',startedAt:100000,deadline:3700000,currentTask:1,texts:{1:'One two.',2:'Another three words.'},annotations:[]};
test('draft validation and history counts are defensive',()=>{
 assert.ok(validWritingDraft(draft));assert.ok(!validWritingDraft({...draft,deadline:NaN}));assert.ok(!validWritingDraft({...draft,texts:{1:'only'}}));assert.ok(!validWritingDraft({...draft,annotations:[{id:'n',anchor:'invalid',start:1,end:4}]}));
 const a=writingAttempt(draft,200000);assert.ok(validWritingHistory([a]));assert.equal(a.durationSeconds,100);assert.equal(a.task1Words,2);assert.equal(a.task2Words,3);assert.equal(writingAttempt(draft,9999999).durationSeconds,3600);
 assert.ok(!validWritingHistory([a,a]));assert.ok(!validWritingHistory([{...a,date:'invalid'}]));assert.ok(!validWritingHistory([{...a,task1Words:90}]));assert.ok(!validWritingHistory([{...a,durationSeconds:4000}]));assert.ok(!validWritingHistory(null));
});
test('Writing API authenticates all IDs, projects fields and rejects wrong/invalid files',async()=>{
 const dir=await mkdtemp(join(process.cwd(),'.checks/writing-unit-')); const env={...process.env};
 try{
 process.env.SITE_PASSWORD='synthetic-password';process.env.SESSION_SECRET='synthetic-session-secret';
 for(const id of writingIds){const res=await writingContent(new NextRequest(`http://localhost/api/${id}/writing-content`),id);assert.equal(res.status,401);assert.equal(res.headers.get('cache-control'),'private, no-store');}
 const token=await createSession();const request=new NextRequest('http://localhost/api/c19-writing-1/writing-content',{headers:{cookie:`${SESSION_COOKIE}=${token}`}});
 const file=join(dir,'writing.json');process.env.C19_WRITING_1_FILE=file;
 await writeFile(file,JSON.stringify({...syntheticWriting(),answers:['must not be returned']}));let res=await writingContent(request,'c19-writing-1');assert.equal(res.status,200);assert.equal((await res.json()).answers,undefined);
 await writeFile(file,JSON.stringify(syntheticWriting('c18-writing-1')));assert.equal((await writingContent(request,'c19-writing-1')).status,503);
 await writeFile(file,'{}');res=await writingContent(request,'c19-writing-1');assert.equal(res.status,503);assert.deepEqual(Object.keys(await res.json()),['error']);
 assert.equal((await writingContent(request,'c19-writing-3')).status,503);assert.equal((await writingContent(request,'unknown')).status,404);
 }finally{for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env);await rm(dir,{recursive:true,force:true});}
});
