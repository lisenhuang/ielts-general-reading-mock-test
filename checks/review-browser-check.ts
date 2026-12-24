import { chromium, expect, request } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { syntheticContent } from './structured-fixture';
import { BUILT_IN_TESTS } from '../lib/tests';
import { grade } from '../lib/storage';
async function main() {
 await mkdir('.checks',{recursive:true}); const dir=await mkdtemp(join(process.cwd(),'.checks/review-'));
 const fixture=syntheticContent();
 const first=fixture.sections[0].groups;first[0].questions.push(first[1].questions.shift()!);first[1].matchingStyle='table';first[1].options=['A','B','C'].map(value=>({value,text:value}));
 const bank=fixture.sections[2].groups[0];bank.matchingStyle='bank';
 const last=fixture.sections[2].groups.pop()!;fixture.sections[2].groups.push({...last,choose:2,options:last.questions[0].options,questions:last.questions.slice(0,2)},{...last,questions:last.questions.slice(2)});
 const keys: string[]=Array.from({length:40},(_,i)=>i<2?'TRUE':i>=14&&i<27?'alpha':'A');keys[38]='B';
 for(const id of ['c18-test1','c19-test1']) {await mkdir(join(dir,id));await writeFile(join(dir,id,'content.json'),JSON.stringify(fixture));await writeFile(join(dir,id,'scoring.json'),JSON.stringify({answers:keys.map(answer=>({accepted:[answer],explanation:'An original dummy explanation for this synthetic question.'}))}));}
 const socket=createServer();await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));const port=(socket.address() as {port:number}).port;await new Promise<void>(r=>socket.close(()=>r()));
 const base=`http://127.0.0.1:${port}`,password='dummy-review-password';
 const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,PRIVATE_CONTENT_DIR:dir,SITE_PASSWORD:password,SESSION_SECRET:'dummy-review-secret'},stdio:'ignore'});
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try {
  await expect.poll(async()=>{try{return (await fetch(`${base}/login`)).status;}catch{return 0;}},{timeout:30000}).toBe(200);
  const guest=await request.newContext();expect((await guest.get(base,{maxRedirects:0})).status()).toBe(307);
  for(const id of ['c18-1','c19-1'])for(const endpoint of ['content','score','reveal']){const url=`${base}/api/${id}/${endpoint}`;expect((endpoint==='content'?await guest.get(url):await guest.post(url)).status()).toBe(401);}await guest.dispose();
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});const page=await ctx.newPage();
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));let reveals=0;page.on('request',r=>{if(r.url().endsWith('/reveal'))reveals++;});
  expect((await ctx.request.post(`${base}/api/login`,{form:{password},maxRedirects:0})).status()).toBe(303);
  await page.goto(base);await expect(page.locator('.c19-card')).toHaveCount(2);await expect(page.locator('.c19-card').first()).toContainText('C19-1');await expect(page.locator('.c19-card').nth(1)).toContainText('C18-1');
  await page.screenshot({path:join(process.cwd(),'screenshot-c18-list.png'),fullPage:true});
  for(const id of ['c18-1','c19-1']) {
   const c=await ctx.request.get(`${base}/api/${id}/content`);expect(c.status()).toBe(200);expect((await c.json()).sections.flatMap((s:any)=>s.groups.flatMap((g:any)=>g.questions))).toHaveLength(40);
   expect((await (await ctx.request.post(`${base}/api/${id}/score`,{data:{answers:keys}})).json()).score).toBe(40);
   await page.goto(`${base}/${id}`);await page.getByRole('button',{name:'Start test'}).click();await expect(page.locator('.question-nav button')).toHaveCount(14);
   await page.getByRole('radiogroup',{name:'Answer for question 1',exact:true}).getByRole('radio',{name:'TRUE',exact:true}).check();
   await page.getByRole('radiogroup',{name:'Answer for question 2',exact:true}).getByRole('radio',{name:'FALSE',exact:true}).check();
   await page.getByLabel('Question 3, B',{exact:true}).check();
   await page.getByRole('button',{name:'Finish section',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.getByRole('heading',{name:'1/40',exact:true})).toBeVisible();
   const before=reveals;await expect(page.locator('.review-workspace')).toHaveCount(0);expect(await page.locator('body').innerText()).not.toContain('Correct answers:');
   await page.getByRole('button',{name:'Try again',exact:true}).click();await page.getByRole('button',{name:'Start test'}).click();await expect(page.locator('input:checked')).toHaveCount(0);
   // Seed only candidate responses, then submit through the real dummy scoring route.
   await page.evaluate(({id,keys})=>{const k=`ielts-mock:${id}:draft`;const d=JSON.parse(localStorage.getItem(k)!);d.answers=keys.map((a:string,i:number)=>i%2===0?a:i<2?'FALSE':i===37?'C':'B');localStorage.setItem(k,JSON.stringify(d));},{id,keys});
   await page.reload();await page.getByRole('button',{name:'Finish section',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.getByRole('heading',{name:'20/40',exact:true})).toBeVisible();
   await page.getByRole('button',{name:'Reveal answers',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('Correct answers and explanations will be shown');expect(reveals).toBe(before);await page.getByRole('button',{name:'Close dialog'}).click();
   await page.getByRole('button',{name:'Reveal answers',exact:true}).click();await page.getByRole('button',{name:'Confirm reveal'}).click();await expect(page.locator('.review-workspace')).toBeVisible();expect(reveals).toBe(before+1);
   await expect(page.locator('.review-summary')).toContainText('Band score 4.5');await expect(page.locator('.review-summary')).toContainText('Total 40');await expect(page.locator('.review-summary')).toContainText('Wrong 20');await expect(page.locator('.review-summary')).toContainText('Correct 20');
   await expect(page.locator('.correct-answers-strip')).toHaveCount(2);await expect(page.locator('.review-nav-right')).toHaveCount(7);await expect(page.locator('.review-nav-wrong')).toHaveCount(7);
   await expect(page.locator('[data-question="1"] .review-selected-correct')).toHaveCount(1);await expect(page.locator('[data-question="2"] .review-selected-wrong')).toHaveCount(1);
   expect(await page.locator('[data-question="2"] .review-selected-wrong').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(180, 35, 53)');
   expect(await page.locator('[data-question="1"] .review-selected-correct').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(22, 112, 70)');
   expect(await page.locator('.review-workspace input:not(:disabled),.review-workspace select:not(:disabled)').count()).toBe(0);
   await expect(page.locator('.review-feedback details[open]')).toHaveCount(0);await page.locator('.review-feedback summary').first().click();await expect(page.locator('.review-feedback details[open]')).toContainText('original dummy explanation');
   await page.getByRole('tab',{name:'Part 2',exact:true}).click();await expect(page.locator('.review-feedback')).toHaveCount(13);await expect(page.locator('.review-nav-right')).toHaveCount(7);
   await page.getByRole('tab',{name:'Part 3',exact:true}).click();await expect(page.locator('.bank-blank').first()).toBeDisabled();await expect(page.locator('.choose-multiple input')).toHaveCount(4);await expect(page.locator('.choose-multiple .review-selected-correct')).toHaveCount(1);await expect(page.locator('.choose-multiple .review-selected-wrong')).toHaveCount(1);
   await page.setViewportSize({width:390,height:844});await expect(page.locator('.c19-passage')).toBeHidden();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('button',{name:'Passage',exact:true}).click();await expect(page.locator('.c19-passage')).toBeVisible();await page.setViewportSize({width:1440,height:1000});
   await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);await expect(page.locator('tbody tr').last()).toContainText('Revealed');
  }
  // Screenshot and original-test review use original practice material and dummy attempts only.
  for(const id of ['practice-1','practice-2'] as const) {
   const content=BUILT_IN_TESTS[id];const qs=content.sections.flatMap(s=>s.questionGroups.flatMap(g=>g.questions));const answers=Object.fromEntries(qs.map((q,i)=>[q.number,i%7===1?(q.options?.find(o=>o!==q.answer)||(q.answer==='TRUE'?'FALSE':'TRUE')):q.answer]));
   const attempt=grade(content,{id:`dummy-${id}`,startedAt:Date.now()-900000,deadline:Date.now()+2700000,current:1,annotations:[],flags:[],answers},1);attempt.revealed=true;
   await page.goto(base);await page.evaluate(({id,attempt})=>localStorage.setItem(`ielts-mock:history:${id}`,JSON.stringify([attempt])),{id,attempt});await page.reload();
   await page.locator('.test-card').nth(id==='practice-1'?0:1).getByRole('button',{name:'History'}).click();await page.getByRole('button',{name:'View result'}).click();await expect(page.locator('.review-summary')).toContainText(`Correct ${attempt.score}`);
   await page.locator('.review-feedback summary').first().click();
   await page.locator('.review-workspace').evaluate(el=>el.scrollIntoView({block:'start'}));
   if(id==='practice-1') { await page.setViewportSize({width:1440,height:1300}); await page.screenshot({path:join(process.cwd(),'screenshot-result-review.png')}); await page.setViewportSize({width:1440,height:1000}); }
   await page.getByRole('button',{name:'Try again'}).click();await page.getByRole('button',{name:'Start test',exact:true}).click();await expect(page.locator('.question-nav button')).toHaveCount(14);
  }
  expect(errors).toEqual([]);console.log('PASS: both private tests and both originals; hidden first submit; retry before reveal; confirmation; scoring alignment; review colours/strips/explanations/read-only controls; per-Part navigator; band summary; mobile; isolated histories; dummy screenshots.');
 } finally {await browser.close();server.kill('SIGTERM');await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once('exit',()=>r());});await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
