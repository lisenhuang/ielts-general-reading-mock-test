import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { createSession, SESSION_COOKIE } from '../lib/auth';
import { syntheticContent } from './structured-fixture';
import { GET as content18 } from '../app/api/c18-1/content/route';
import { POST as score18 } from '../app/api/c18-1/score/route';
import { POST as reveal18 } from '../app/api/c18-1/reveal/route';
import { POST as score19 } from '../app/api/c19-1/score/route';
import { privateKey } from '../lib/private-tests';
test('C18 routes fail closed, isolate keys from C19, project content and hide answers until reveal', async()=>{
 const names=['PRIVATE_CONTENT_DIR','C18_CONTENT_FILE','C18_SCORING_FILE','C19_SCORING_FILE','SITE_PASSWORD','SESSION_SECRET'];
 const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
 const dir=await mkdtemp(join(process.cwd(),'.checks/private-'));
 try {
  for(const n of names) delete process.env[n];
  Object.assign(process.env,{PRIVATE_CONTENT_DIR:dir,SITE_PASSWORD:'dummy-test-password',SESSION_SECRET:'dummy-test-secret'});
  for(const [id,answer] of [['c18-test1','alpha'],['c19-test1','bravo']]) {
   await mkdir(join(dir,id));
   await writeFile(join(dir,id,'scoring.json'),JSON.stringify({answers:Array.from({length:40},()=>({accepted:[answer],explanation:'Invented explanation.'}))}));
   await writeFile(join(dir,id,'content.json'),JSON.stringify({...syntheticContent(),answer:'should never leak'}));
  }
  const token=await createSession();
  const req=(cookie=token!,body:unknown={answers:Array(40).fill('alpha')})=>new NextRequest('http://localhost/api/c18-1/score',{method:'POST',headers:{cookie:`${SESSION_COOKIE}=${cookie}`},body:JSON.stringify(body)});
  for(const route of [content18,score18,reveal18]) assert.equal((await route(req(''))).status,401);
  const c=await content18(req());assert.equal(c.status,200);assert.equal(c.headers.get('cache-control'),'private, no-store');assert.deepEqual(Object.keys(await c.json()),['sections']);
  const s=await score18(req());const payload=await s.json();assert.equal(payload.score,40);assert.deepEqual(Object.keys(payload).sort(),['correct','score']);
  assert.equal((await (await score19(req())).json()).score,0);
  assert.equal((await (await reveal18(req())).json()).answers.length,40);
  assert.equal((await score18(req(token!,{answers:Array(39).fill('alpha')}))).status,400);
  assert.notEqual(privateKey('c18-1','history'),privateKey('c19-1','history'));
 } finally { for(const n of names) if(old[n]===undefined) delete process.env[n]; else process.env[n]=old[n]; await rm(dir,{recursive:true,force:true}); }
});
