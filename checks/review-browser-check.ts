import { chromium, expect, request } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { syntheticContent } from './structured-fixture';
import { BUILT_IN_TESTS } from '../lib/tests';
import { privateTests, privateTestIds } from '../lib/private-tests';
import { grade } from '../lib/storage';
async function main() {
 await mkdir('.checks',{recursive:true}); const dir=await mkdtemp(join(process.cwd(),'.checks/review-'));
 const fixture=syntheticContent();
 const first=fixture.sections[0].groups;first[0].questions.push(first[1].questions.shift()!);first[1].matchingStyle='table';first[1].options=['A','B','C'].map(value=>({value,text:value}));
 const bank=fixture.sections[2].groups[0];bank.matchingStyle='bank';
 const last=fixture.sections[2].groups.pop()!;fixture.sections[2].groups.push({...last,choose:2,options:last.questions[0].options,questions:last.questions.slice(0,2)},{...last,questions:last.questions.slice(2)});
 const keys: string[]=Array.from({length:40},(_,i)=>i<2?'TRUE':i>=14&&i<27?'alpha':'A');keys[38]='B';
 for(const id of privateTestIds.map(id=>privateTests[id].directory)) {await mkdir(join(dir,id));await writeFile(join(dir,id,'content.json'),JSON.stringify(fixture));await writeFile(join(dir,id,'scoring.json'),JSON.stringify({answers:keys.map(answer=>({accepted:[answer],explanation:'An original dummy explanation for this synthetic question. Paragraph 3.'}))}));}
 const socket=createServer();await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));const port=(socket.address() as {port:number}).port;await new Promise<void>(r=>socket.close(()=>r()));
 const base=`http://127.0.0.1:${port}`,password='dummy-review-password';
 const server=spawn(process.execPath,['--require',join(process.cwd(),'checks/no-env.cjs'),'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,PRIVATE_CONTENT_DIR:dir,SITE_PASSWORD:password,SESSION_SECRET:'dummy-review-secret'},stdio:'ignore'});
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try {
  await expect.poll(async()=>{try{return (await fetch(`${base}/login`)).status;}catch{return 0;}},{timeout:30000}).toBe(200);
  const guest=await request.newContext();expect((await guest.get(base,{maxRedirects:0})).status()).toBe(307);
  for(const id of privateTestIds)for(const endpoint of ['content','score','reveal']){const url=`${base}/api/${id}/${endpoint}`;expect((endpoint==='content'?await guest.get(url):await guest.post(url)).status()).toBe(401);}for(const id of privateTestIds) {const response=await guest.get(`${base}/${id}`,{maxRedirects:0});expect(response.status()).toBe(307);expect(response.headers().location).toContain(`/login?next=%2F${id}`);expect((await guest.get(`${base}/${id.replace('-', '%2D')}`,{maxRedirects:0})).status()).toBe(307);}
  for(const id of ['c19-5','c18-5','unknown','constructor']) {expect((await guest.get(`${base}/${id}`)).status()).toBe(404);for(const endpoint of ['content','score','reveal']) {const url=`${base}/api/${id}/${endpoint}`;expect((endpoint==='content'?await guest.get(url):await guest.post(url)).status()).toBe(404);}}await guest.dispose();
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});const page=await ctx.newPage();
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));let reveals=0;page.on('request',r=>{if(r.url().endsWith('/reveal'))reveals++;});
  expect((await ctx.request.post(`${base}/api/login`,{form:{password},maxRedirects:0})).status()).toBe(303);
  await page.goto(base);await expect(page.locator('.c19-card')).toHaveCount(8);
  for(const [index,id] of privateTestIds.entries()) {const card=page.locator('.c19-card').nth(index);await expect(card).toContainText(id.toUpperCase());await expect(card.getByRole('link',{name:'Start'})).toHaveAttribute('href',`/${id}`);await expect(card.getByRole('link',{name:'History'})).toHaveAttribute('href',`/${id}?view=history`);}
  await expect(page.locator('.private-book h2')).toHaveText(['Cambridge IELTS 19','Cambridge IELTS 18']);await expect(page.locator('.original-heading')).toContainText('Original practice tests');
  await page.screenshot({path:join(process.cwd(),'screenshot-test-list.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.setViewportSize({width:1440,height:1000});
  for(const id of ['c19-5','c18-5','unknown','constructor']) {expect((await ctx.request.get(`${base}/${id}`)).status()).toBe(404);for(const endpoint of ['content','score','reveal']){const url=`${base}/api/${id}/${endpoint}`;expect((endpoint==='content'?await ctx.request.get(url):await ctx.request.post(url)).status()).toBe(404);}}
  for(const id of privateTestIds) {
   const c=await ctx.request.get(`${base}/api/${id}/content`);expect(c.status()).toBe(200);expect(c.headers()['cache-control']).toBe('private, no-store');expect((await c.json()).sections.flatMap((s:any)=>s.groups.flatMap((g:any)=>g.questions))).toHaveLength(40);
   const scored=await ctx.request.post(`${base}/api/${id}/score`,{data:{answers:keys}});expect(scored.status()).toBe(200);expect(scored.headers()['cache-control']).toBe('private, no-store');expect(await scored.json()).toEqual({score:40,correct:Array(40).fill(true)});
   const revealed=await ctx.request.post(`${base}/api/${id}/reveal`);expect(revealed.status()).toBe(200);expect(revealed.headers()['cache-control']).toBe('private, no-store');expect((await revealed.json()).answers.map((a:any)=>a.answer)).toEqual(keys);
   await page.goto(`${base}/${id}`);await expect(page.locator('.test-identity')).toContainText(`Test ${privateTests[id].testNumber}`);await expect(page.getByRole('heading',{level:1})).toHaveText(privateTests[id].title);await page.getByRole('button',{name:'Start test'}).click();await expect(page.locator('.question-nav button')).toHaveCount(14);
   await page.getByRole('radiogroup',{name:'Answer for question 1',exact:true}).getByRole('radio',{name:'TRUE',exact:true}).check();
   await page.getByRole('radiogroup',{name:'Answer for question 2',exact:true}).getByRole('radio',{name:'FALSE',exact:true}).check();
   await page.getByLabel('Question 3, B',{exact:true}).check();
   if(id==='c18-1') await page.route(`**/api/${id}/reveal`,route=>route.fulfill({status:503,json:{error:'Synthetic failure'}}),{times:1});
   await page.getByRole('button',{name:'Finish section',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();
   if(id==='c18-1') {await expect(page.getByRole('button',{name:'Retry loading review'})).toBeEnabled();expect(await page.evaluate(id=>JSON.parse(localStorage.getItem(`ielts-mock:${id}:history`)!).length,id)).toBe(1);await expect(page.locator('.c19-result-list,.result-list')).toHaveCount(0);await page.getByRole('button',{name:'Retry loading review'}).click();}
   await expect(page.locator('.review-summary')).toContainText('Correct 1');
   const before=reveals;await expect(page.locator('.review-workspace')).toBeVisible();await expect(page.locator('.c19-result-list,.result-list,.result-grid')).toHaveCount(0);await expect(page.getByRole('button',{name:'Reveal answers',exact:true})).toHaveCount(0);expect(await page.locator('body').innerText()).not.toContain('✓ Right');
   await expect(page.locator('.correct-answers-strip').first()).toContainText('正确答案：');await expect(page.locator('.review-summary')).toContainText('Total 40');
   if(id!=='c19-1' && id!=='c18-1') {
    await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(1);await page.getByRole('button',{name:'View review',exact:true}).click();await expect(page.locator('.review-summary')).toContainText('Correct 1');
    await page.getByRole('button',{name:'Try again',exact:true}).click();await page.getByRole('button',{name:'Start test'}).click();await expect(page.locator('input:checked')).toHaveCount(0);continue;
   }
   await page.getByRole('button',{name:'Try again',exact:true}).click();await page.getByRole('button',{name:'Start test'}).click();await expect(page.locator('input:checked')).toHaveCount(0);
   // Seed only candidate responses, then submit through the real dummy scoring route.
   await page.evaluate(({id,keys})=>{const k=`ielts-mock:${id}:draft`;const d=JSON.parse(localStorage.getItem(k)!);d.answers=keys.map((a:string,i:number)=>i%2===0?a:i<2?'FALSE':i===37?'C':'B');localStorage.setItem(k,JSON.stringify(d));},{id,keys});
   await page.reload();await page.getByRole('button',{name:'Finish section',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.locator('.review-summary')).toContainText('Correct 20');
   await expect(page.locator('.review-workspace')).toBeVisible();expect(reveals).toBe(before+1);
   await expect(page.locator('.review-summary')).toContainText('Band 4.5');await expect(page.locator('.review-summary')).toContainText('Total 40');await expect(page.locator('.review-summary')).toContainText('Wrong 20');await expect(page.locator('.review-summary')).toContainText('Correct 20');
   await expect(page.locator('.correct-answers-strip')).toHaveCount(2);await expect(page.locator('.correct-answers-strip').first()).toContainText('正确答案：');await page.locator('.correct-answers-strip').first().scrollIntoViewIfNeeded();await expect(page.locator('.review-summary')).toBeInViewport();await page.screenshot({path:join(process.cwd(),'screenshot-result-no-list.png')});await expect(page.locator('.review-nav-right')).toHaveCount(7);await expect(page.locator('.review-nav-wrong')).toHaveCount(7);
   await expect(page.locator('[data-question="1"] .review-selected-correct')).toHaveCount(1);await expect(page.locator('[data-question="2"] .review-selected-wrong')).toHaveCount(1);
   expect(await page.locator('[data-question="2"] .review-selected-wrong').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(180, 35, 53)');
   expect(await page.locator('[data-question="1"] .review-selected-correct').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(22, 112, 70)');
   expect(await page.locator('.review-workspace input:not(:disabled),.review-workspace select:not(:disabled)').count()).toBe(0);
   await expect(page.locator('.review-feedback details[open]')).toHaveCount(0);await page.locator('.review-feedback summary').first().click();await expect(page.locator('.review-feedback details[open]')).toContainText('original dummy explanation');await page.getByRole('button',{name:'原文高亮'}).click();await expect(page.locator('.evidence-highlight')).toHaveCount(1);await expect(page.locator('.evidence-highlight')).toContainText('Sample paragraph 3');await page.getByRole('button',{name:'原文高亮'}).click();await expect(page.locator('.evidence-highlight')).toHaveCount(0);
   await page.getByRole('tab',{name:/^Part 2/}).click();await expect(page.locator('.review-feedback')).toHaveCount(13);await expect(page.locator('.review-nav-right')).toHaveCount(7);expect(await page.locator('input.review-selected-wrong').first().evaluate(el=>getComputedStyle(el).color)).toBe('rgb(180, 35, 53)');
   await page.getByRole('tab',{name:/^Part 3/}).click();await expect(page.locator('.bank-blank').first()).toBeDisabled();await expect(page.locator('.choose-multiple input')).toHaveCount(4);await expect(page.locator('.choose-multiple .review-selected-correct')).toHaveCount(1);await expect(page.locator('.choose-multiple .review-selected-wrong')).toHaveCount(1);
   await page.setViewportSize({width:390,height:844});await expect(page.locator('.c19-passage')).toBeHidden();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('button',{name:'Passage',exact:true}).click();await expect(page.locator('.c19-passage')).toBeVisible();await page.setViewportSize({width:1440,height:1000});
   await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);await expect(page.locator('tbody tr').last()).toContainText('Revealed');await page.getByRole('button',{name:'View review',exact:true}).last().click();await expect(page.locator('.review-summary')).toContainText('Correct 20');await expect(page.locator('.correct-answers-strip').first()).toBeVisible();const previous=reveals;await page.route(`**/api/${id}/reveal`,route=>route.fulfill({status:503,json:{error:'Synthetic failure'}}),{times:1});await page.reload();await expect(page.locator('.c19-notice[role=alert]')).toContainText('Review could not be loaded');expect(reveals).toBe(previous+1);await expect(page.locator('.c19-result-list,.result-list')).toHaveCount(0);await page.getByRole('button',{name:'Retry loading review'}).click();await expect(page.locator('.review-summary')).toContainText('Correct 20');expect(reveals).toBe(previous+2);
  }
  await page.goto(base);
  for(const [index,id] of privateTestIds.entries()) {const stats=page.locator('.c19-card').nth(index).locator('.card-stats strong');await expect(stats).toHaveText(id==='c19-1'||id==='c18-1'?['2','20/40','20/40']:['1','1/40','1/40']);}
  await page.screenshot({path:join(process.cwd(),'screenshot-test-list.png'),fullPage:true});
  // Screenshot and original-test review use original practice material and dummy attempts only.
  for(const id of ['practice-1','practice-2'] as const) {
   const content=BUILT_IN_TESTS[id];const qs=content.sections.flatMap(s=>s.questionGroups.flatMap(g=>g.questions));const answers=Object.fromEntries(qs.map((q,i)=>[q.number,i%7===1?(q.options?.find(o=>o!==q.answer)||(q.answer==='TRUE'?'FALSE':'TRUE')):q.answer]));
   const attempt=grade(content,{id:`dummy-${id}`,startedAt:Date.now()-900000,deadline:Date.now()+2700000,current:1,annotations:[],flags:[],answers},1);attempt.revealed=false;
   await page.goto(base);await page.evaluate(({id,attempt})=>localStorage.setItem(`ielts-mock:history:${id}`,JSON.stringify([attempt])),{id,attempt});await page.reload();
   await page.locator('.test-card').nth(id==='practice-1'?0:1).getByRole('button',{name:'History'}).click();await page.getByRole('button',{name:'View result'}).click();await expect(page.locator('.review-summary')).toContainText(`Correct ${attempt.score}`);
   await page.getByRole('button',{name:'Hide',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.getByRole('button',{name:'Resume review'}).click();
   await page.locator('.review-feedback summary').first().click();
   await page.locator('.review-workspace').evaluate(el=>el.scrollIntoView({block:'start'}));
   if(id==='practice-1') { await page.setViewportSize({width:1440,height:1300}); await page.screenshot({path:join(process.cwd(),'screenshot-result-review.png')}); await page.setViewportSize({width:1440,height:1000}); }
   await page.getByRole('button',{name:'Try again'}).click();await page.getByRole('button',{name:'Start test',exact:true}).click();await expect(page.locator('.question-nav button')).toHaveCount(14);
  }
  expect(errors).toEqual([]);console.log('PASS: eight private tests + two original tests; auth/404s; grouped library; direct review; submit/history/restore; loading retry; colours; answers/explanations; evidence toggle; read-only navigation; mobile; retakes; dummy screenshots.');
 } finally {await browser.close();server.kill('SIGTERM');await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once('exit',()=>r());});await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
