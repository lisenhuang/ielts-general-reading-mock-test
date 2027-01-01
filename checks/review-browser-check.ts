// Run after npm run build: PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/browsers" npx tsx checks/review-browser-check.ts
import { startFromInformation, checkLibraryInformation } from './start-flow';
import { chromium, expect, request } from '@playwright/test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { syntheticContent } from './structured-fixture';
import { privateTests, privateTestIds } from '../lib/private-tests';
async function main() {
 await mkdir('.checks',{recursive:true}); const dir=await mkdtemp(join('/tmp','ielts-review-'));
 const fixture=syntheticContent();
 const first=fixture.sections[0].groups;first[0].questions.push(first[1].questions.shift()!);first[1].matchingStyle='table';first[1].options=['A','B','C'].map(value=>({value,text:value}));
 const bank=fixture.sections[2].groups[0];bank.matchingStyle='bank';
 const last=fixture.sections[2].groups.pop()!;fixture.sections[2].groups.push({...last,choose:2,options:last.questions[0].options,questions:last.questions.slice(0,2)},{...last,questions:last.questions.slice(2)});
 const keys: string[]=Array.from({length:40},(_,i)=>i<2?'TRUE':i>=14&&i<27?'alpha':'A');keys[38]='B';
 for(const id of privateTestIds.map(id=>privateTests[id].directory)) {await mkdir(join(dir,id));await writeFile(join(dir,id,'content.json'),JSON.stringify(fixture));await writeFile(join(dir,id,'scoring.json'),JSON.stringify({answers:keys.map((answer,answerIndex)=>({accepted:[answer],explanation:'An original dummy explanation for this synthetic question. Paragraph 3.', evidence:{section:answerIndex<14?0:answerIndex<27?1:2,blockIndex:8,start:0,end:19,kind:'sentence'}}))}));}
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
  for(const [index,id] of privateTestIds.entries()) {const card=page.locator('.c19-card').nth(index);await expect(card).toContainText(id.toUpperCase());await expect(card.getByRole('link',{name:'Start'})).toHaveAttribute('href',`/${id}/info`);await expect(card.getByRole('link',{name:'History'})).toHaveAttribute('href',`/${id}?view=history`);}
  await expect(page.locator('.private-book h2')).toHaveText(['Cambridge IELTS 19','Cambridge IELTS 18']);await expect(page.locator('.test-card,.original-heading')).toHaveCount(0);
  await page.screenshot({path:join(dir,'screenshot-test-list.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.setViewportSize({width:1440,height:1000});
  for(const id of ['c19-5','c18-5','unknown','constructor']) {expect((await ctx.request.get(`${base}/${id}`)).status()).toBe(404);for(const endpoint of ['content','score','reveal']){const url=`${base}/api/${id}/${endpoint}`;expect((endpoint==='content'?await ctx.request.get(url):await ctx.request.post(url)).status()).toBe(404);}}
  await checkLibraryInformation(page,base,privateTestIds,'.c19-card');
  for(const id of privateTestIds) {
   const c=await ctx.request.get(`${base}/api/${id}/content`);expect(c.status()).toBe(200);expect(c.headers()['cache-control']).toBe('private, no-store');expect((await c.json()).sections.flatMap((s:any)=>s.groups.flatMap((g:any)=>g.questions))).toHaveLength(40);
   const scored=await ctx.request.post(`${base}/api/${id}/score`,{data:{answers:keys}});expect(scored.status()).toBe(200);expect(scored.headers()['cache-control']).toBe('private, no-store');expect(await scored.json()).toEqual({score:40,correct:Array(40).fill(true)});
   const revealed=await ctx.request.post(`${base}/api/${id}/reveal`);expect(revealed.status()).toBe(200);expect(revealed.headers()['cache-control']).toBe('private, no-store');expect((await revealed.json()).answers.map((a:any)=>a.answer)).toEqual(keys);
   await page.goto(`${base}/${id}/info`);await startFromInformation(page);await expect(page.locator('.test-identity')).toContainText(`Test ${privateTests[id].testNumber}`);await expect(page.locator('.question-nav button')).toHaveCount(14);
   await page.getByRole('radiogroup',{name:'Answer for question 1',exact:true}).getByRole('radio',{name:'TRUE',exact:true}).check();
   await page.getByRole('radiogroup',{name:'Answer for question 2',exact:true}).getByRole('radio',{name:'FALSE',exact:true}).check();
   await page.getByLabel('Question 3, B',{exact:true}).check();
   if(id==='c18-1') await page.route(`**/api/${id}/reveal`,route=>route.fulfill({status:503,json:{error:'Synthetic failure'}}),{times:1});
   await page.getByRole('button',{name:'Finish section',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();
   if(id==='c18-1') {await expect(page.getByRole('button',{name:'Retry loading review'})).toBeEnabled();expect(await page.evaluate(id=>JSON.parse(localStorage.getItem(`ielts-mock:${id}:history`)!).length,id)).toBe(1);await expect(page.locator('.c19-result-list,.result-list')).toHaveCount(0);await page.getByRole('button',{name:'Retry loading review'}).click();}
   await expect(page.locator('.review-summary')).toContainText('Correct 1');
   const before=reveals;await expect(page.locator('.review-workspace')).toBeVisible();await expect(page.locator('.c19-result-list,.result-list,.result-grid')).toHaveCount(0);await expect(page.getByRole('button',{name:'Reveal answers',exact:true})).toHaveCount(0);expect(await page.locator('body').innerText()).not.toContain('✓ Right');
   await expect(page.locator('.correct-answers-strip,.review-correct-option')).toHaveCount(0);await expect(page.locator('.review-summary')).toContainText('Total 40');
   if(id==='c19-1') {
    const clearTarget=page.locator('[data-anchor="q1"]');
    async function selectClearTarget(){await clearTarget.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);getSelection()!.removeAllRanges();getSelection()!.addRange(r);});await clearTarget.dispatchEvent('mouseup');}
    await selectClearTarget();await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Temporary clear-all note');await page.getByRole('button',{name:'Save note'}).click();
    await selectClearTarget();await page.getByRole('button',{name:'Clear all',exact:true}).click();await expect(page.locator('.passage-notes')).toHaveCount(0);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:c19-1:history')!)[0].annotations)).toEqual([]);
    await page.getByRole('button',{name:'History',exact:true}).click();await page.getByRole('button',{name:'View review',exact:true}).click();await expect(page.locator('mark')).toHaveCount(0);
   }
   if(id!=='c19-1' && id!=='c18-1') {
    await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(1);await page.getByRole('button',{name:'View review',exact:true}).click();await expect(page.locator('.review-summary')).toContainText('Correct 1');
    await page.getByRole('button',{name:'Try again',exact:true}).click();await startFromInformation(page);await expect(page.locator('input:checked')).toHaveCount(0);continue;
   }
   await page.getByRole('button',{name:'Try again',exact:true}).click();await startFromInformation(page);await expect(page.locator('input:checked')).toHaveCount(0);
   // Seed only candidate responses, then submit through the real dummy scoring route.
   await page.evaluate(({id,keys})=>{const k=`ielts-mock:${id}:draft`;const d=JSON.parse(localStorage.getItem(k)!);d.answers=keys.map((a:string,i:number)=>i%2===0?a:i<2?'FALSE':i===37?'C':'B');localStorage.setItem(k,JSON.stringify(d));},{id,keys});
   await page.reload();
   for (const part of [0,1,2]) {
    await page.getByRole('tab',{name:new RegExp(`^Part ${part+1}`)}).click();
    for (const anchor of [`p${part}-8`,`i${part}-0`]) {
     const el=page.locator(`[data-anchor="${anchor}"]`);
     await el.evaluate(el=>{const node=el.firstChild!.firstChild || el.firstChild!;const range=document.createRange();range.setStart(node,0);range.setEnd(node,19);const selection=getSelection()!;selection.removeAllRanges();selection.addRange(range);});
     await el.dispatchEvent('mouseup');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill(`Dummy saved ${anchor}`);await page.getByRole('button',{name:'Save note'}).click();
    }
   }
   await page.getByRole('button',{name:'Finish section',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.locator('.review-summary')).toContainText('Correct 20');
   await expect(page.locator('.passage-notes')).toContainText('Dummy saved p0-8');await expect(page.getByRole('button',{name:/Edit note|Delete note/})).toHaveCount(12);
   await expect(page.locator('.review-workspace')).toBeVisible();expect(reveals).toBe(before+(id==='c19-1'?2:1));
   await expect(page.locator('.review-summary')).toContainText('Band 4.5');await expect(page.locator('.review-summary')).toContainText('Total 40');await expect(page.locator('.review-summary')).toContainText('Wrong 20');await expect(page.locator('.review-summary')).toContainText('Correct 20');
   await expect(page.locator('.correct-answers-strip,.review-correct-option')).toHaveCount(0);await expect(page.locator('.review-summary')).toBeInViewport();await page.screenshot({path:join(dir,'screenshot-result-no-list.png')});await expect(page.locator('.review-nav-right')).toHaveCount(7);await expect(page.locator('.review-nav-wrong')).toHaveCount(7);
   await expect(page.locator('[data-question="1"] .review-selected-correct')).toHaveCount(1);await expect(page.locator('[data-question="2"] .review-selected-wrong')).toHaveCount(1);
   expect(await page.locator('[data-question="2"] .review-selected-wrong').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(180, 35, 53)');
   expect(await page.locator('[data-question="1"] .review-selected-correct').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(22, 112, 70)');
   expect(await page.locator('.review-workspace input:not(:disabled),.review-workspace select:not(:disabled)').count()).toBe(0);
   await expect(page.locator('.review-feedback details[open]')).toHaveCount(0);await page.locator('.review-feedback summary').first().click();await expect(page.locator('.review-feedback details[open]')).toContainText('original dummy explanation');await page.getByRole('button',{name:/Show in passage/}).click();await expect(page.locator('mark.located-evidence')).toHaveCount(1);await expect(page.locator('mark.located-evidence')).toBeInViewport();
   await expect(page.locator('mark.located-evidence.user-highlight')).toHaveCount(1);await page.locator('mark.located-evidence.has-note').click();await expect(page.getByRole('dialog',{name:'Note preview'})).toContainText('Dummy saved p0-8');await page.keyboard.press('Escape');
   const visible=await page.locator('mark.located-evidence').evaluate(el=>{const m=el.getBoundingClientRect(),p=el.closest('.c19-passage')!.getBoundingClientRect();return m.top>=p.top&&m.bottom<=p.bottom;});expect(visible).toBe(true);
   await expect(page.locator('.review-feedback summary').first()).toHaveText('Explanation for question 1');
   await expect(page.getByRole('button',{name:'📍 Show in passage',exact:true})).toBeVisible();
   await expect(page.getByRole('button',{name:'Clear evidence highlight',exact:true}).first()).toBeVisible();
   expect(await page.locator('body').innerText()).not.toMatch(/[\u2E80-\u9FFF\uF900-\uFAFF\u{20000}-\u{323AF}]/u);
   await expect(page.locator('.review-summary')).toBeInViewport();
   if(id==='c19-1') await page.screenshot({path:join(dir,'screenshot-english-only.png')});
   await page.screenshot({path:join(dir,'review-locate-dummy.png')});
   await page.getByRole('button',{name:/Clear evidence highlight/}).first().click();await expect(page.locator('mark.located-evidence')).toHaveCount(0);
   await expect(page.locator('[data-anchor="p0-8"] mark')).toHaveCount(1);await expect(page.locator('[data-anchor="i0-0"] mark')).toHaveCount(1);
   // Review editing changes only this attempt's annotations, including question text.
   const savedBefore=await page.evaluate(id=>JSON.parse(localStorage.getItem(`ielts-mock:${id}:history`)!).at(-1),id);
   async function selectReview(anchor:string) {
    const el=page.locator(`[data-anchor="${anchor}"]`);await el.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);getSelection()!.removeAllRanges();getSelection()!.addRange(r);});await el.dispatchEvent('mouseup');
    await expect(page.getByRole('toolbar',{name:'Selection tools'})).toBeVisible();
   }
   for(const anchor of ['q3','table-3-A','o0-1-A']) {await selectReview(anchor);await page.getByRole('button',{name:'Highlight',exact:true}).click();await expect(page.locator(`[data-anchor="${anchor}"] mark`)).toHaveCount(1);await selectReview(anchor);await page.getByRole('button',{name:'Clear',exact:true}).click();}
   await selectReview('p0-9');await page.getByRole('button',{name:'Highlight',exact:true}).click();
   await selectReview('q1');await page.getByRole('button',{name:'Highlight',exact:true}).click();
   await selectReview('q1-TRUE');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('New review question note');await page.getByRole('button',{name:'Save note'}).click();
   const newNote=page.locator('.passage-notes > div').filter({hasText:'New review question note'});
   await newNote.getByRole('button',{name:'Edit note'}).click();await page.getByLabel('Note',{exact:true}).fill('Edited review question note');await page.getByRole('button',{name:'Save note'}).click();
   await selectReview('i0-0');await page.getByRole('button',{name:'Clear',exact:true}).click();await expect(page.locator('[data-anchor="i0-0"] mark')).toHaveCount(0);
   const savedAfter=await page.evaluate(id=>JSON.parse(localStorage.getItem(`ielts-mock:${id}:history`)!).at(-1),id);
   expect({...savedAfter,annotations:undefined}).toEqual({...savedBefore,annotations:undefined});expect(savedAfter.annotations).toHaveLength(8);
   expect(await page.evaluate(id=>JSON.parse(localStorage.getItem(`ielts-mock:${id}:result`)!),id)).toEqual(savedAfter);
   // A failed write must be visible and must not pretend the highlight was saved.
   await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.endsWith(':history')){Storage.prototype.setItem=original;throw new Error('Dummy quota failure');}return original.call(this,k,v);};});
   await selectReview('p0-10');await page.getByRole('button',{name:'Highlight',exact:true}).click();await expect(page.locator('.c19-notice[role=alert]')).toContainText('Review annotations could not be saved');await expect(page.locator('[data-anchor="p0-10"] mark')).toHaveCount(0);
   await page.getByRole('button',{name:'Dismiss',exact:true}).click();
   await page.getByRole('button',{name:'Exit',exact:true}).click();await page.goto(`${base}/${id}?view=history`);await page.getByRole('button',{name:'View review',exact:true}).last().click();
   for(const anchor of ['p0-9','q1','q1-TRUE'])await expect(page.locator(`[data-anchor="${anchor}"] mark`)).toHaveCount(1);
   await expect(page.locator('.passage-notes')).toContainText('Edited review question note');await page.locator('[data-anchor="q1-TRUE"] mark.has-note').click();await expect(page.getByRole('dialog',{name:'Note preview'})).toContainText('Edited review question note');await page.keyboard.press('Escape');
   await page.goto(`${base}/records`);await page.locator('.record-card').filter({hasText:`${id==='c19-1'?'C19':'C18'} Test 1 · Reading`}).first().getByRole('link',{name:'View details'}).click();
   await expect(page.locator('[data-anchor="q1-TRUE"] mark')).toHaveCount(1);await page.reload();await expect(page.locator('[data-anchor="p0-9"] mark')).toHaveCount(1);await expect(page.locator('[data-anchor="q1"] mark')).toHaveCount(1);
   expect(await page.locator('.review-workspace input:not(:disabled),.review-workspace select:not(:disabled)').count()).toBe(0);
   await page.getByRole('tab',{name:/^Part 2/}).click();await expect(page.locator('[data-anchor="p1-8"] mark')).toHaveCount(1);await expect(page.locator('[data-anchor="i1-0"] mark')).toHaveCount(1);await expect(page.locator('.review-feedback')).toHaveCount(13);await expect(page.locator('.review-nav-right')).toHaveCount(7);expect(await page.locator('input.review-selected-wrong').first().evaluate(el=>getComputedStyle(el).color)).toBe('rgb(180, 35, 53)');
   await selectReview('q15-0');await page.getByRole('button',{name:'Highlight',exact:true}).click();await expect(page.locator('[data-anchor="q15-0"] mark')).toHaveCount(1);await selectReview('q15-0');await page.getByRole('button',{name:'Clear',exact:true}).click();
   await page.getByRole('tab',{name:/^Part 3/}).click();await expect(page.locator('[data-anchor="p2-8"] mark')).toHaveCount(1);await expect(page.locator('.bank-blank').first()).toBeDisabled();await expect(page.locator('.choose-multiple input')).toHaveCount(4);await expect(page.locator('.choose-multiple .review-selected-correct')).toHaveCount(1);await expect(page.locator('.choose-multiple .review-selected-wrong')).toHaveCount(1);
   for(const anchor of ['bank-28-A','multi-38-A','q40-A']) {await selectReview(anchor);await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Temporary question surface note');await page.getByRole('button',{name:'Save note'}).click();await expect(page.locator(`[data-anchor="${anchor}"] mark`)).toHaveCount(1);await page.locator('.passage-notes > div').filter({hasText:'Temporary question surface note'}).getByRole('button',{name:'Delete note'}).click();await expect(page.locator(`[data-anchor="${anchor}"] mark.has-note`)).toHaveCount(0);await expect(page.locator(`[data-anchor="${anchor}"] mark`)).toHaveCount(1);await selectReview(anchor);await page.getByRole('button',{name:'Clear',exact:true}).click();}
   await page.setViewportSize({width:390,height:844});await expect(page.locator('.c19-passage')).toBeHidden();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('button',{name:'Passage',exact:true}).click();await expect(page.locator('.c19-passage')).toBeVisible();await page.setViewportSize({width:1440,height:1000});
   await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);await expect(page.locator('tbody tr').last()).toContainText('Revealed');await page.getByRole('button',{name:'View review',exact:true}).last().click();await expect(page.locator('.review-summary')).toContainText('Correct 20');await expect(page.locator('.correct-answers-strip')).toHaveCount(0);const previous=reveals;await page.route(`**/api/${id}/reveal`,route=>route.fulfill({status:503,json:{error:'Synthetic failure'}}),{times:1});await page.goto(`${base}/${id}?view=history`);await page.getByRole('button',{name:'View review',exact:true}).last().click();await expect(page.locator('.c19-notice[role=alert]')).toContainText('Review could not be loaded');expect(reveals).toBe(previous+1);await expect(page.locator('.c19-result-list,.result-list')).toHaveCount(0);await page.getByRole('button',{name:'Retry loading review'}).click();await expect(page.locator('.review-summary')).toContainText('Correct 20');expect(reveals).toBe(previous+2);
  }
  await page.goto(base);
  for(const [index,id] of privateTestIds.entries()) {const stats=page.locator('.c19-card').nth(index).locator('.card-stats strong');await expect(stats).toHaveText(id==='c19-1'||id==='c18-1'?['2','20/40 · Band 4.5','20/40 · Band 4.5']:['1','1/40 · Band 1.0','1/40 · Band 1.0']);}
  await page.screenshot({path:join(dir,'screenshot-test-list.png'),fullPage:true});
  // Fresh Start preserves the outgoing draft and never opens the latest result.
  const id='c19-1';await page.goto(`${base}/${id}/info`);await startFromInformation(page);await page.getByRole('radiogroup',{name:'Answer for question 1',exact:true}).getByRole('radio',{name:'FALSE',exact:true}).check();
  await page.goto(base);const card=page.locator('.c19-card').first();await expect(card.getByRole('link',{name:'Resume',exact:true})).toBeVisible();await card.getByRole('link',{name:'Start'}).click();await startFromInformation(page);
  await expect(page.locator('mark')).toHaveCount(0);expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:c19-1:history')!).at(-1).annotations.length)).toBe(8);
  await expect(page.locator('input:checked')).toHaveCount(0);await expect(page.getByRole('timer')).toHaveText(/^(60:00|59:5[89])$/);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:c19-1:draft-backup')!).answers[0])).toBe('FALSE');
  await page.goto(`${base}/${id}?view=history`);await page.getByRole('button',{name:'View review'}).last().click();expect((await page.locator('.review-feedback details').allTextContents()).join(' ')).not.toContain('Correct answer:');
  await page.getByRole('tab',{name:/^Part 2/}).click();await page.locator('.review-feedback summary').first().click();await page.getByRole('button',{name:/Show in passage/}).click();await expect(page.locator('[data-anchor="p1-8"] mark')).toBeInViewport();
  await page.setViewportSize({width:390,height:844});await page.getByRole('tab',{name:/^Part 3/}).click();await page.locator('.review-feedback summary').first().click();await page.getByRole('button',{name:/Show in passage/}).first().click();await expect(page.locator('.c19-passage')).toBeVisible();await expect(page.locator('mark.located-evidence')).toBeInViewport();
  await page.getByRole('button',{name:/Clear evidence highlight/}).first().click();await expect(page.locator('mark.located-evidence')).toHaveCount(0);await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'History',exact:true}).click();await page.getByRole('button',{name:'Delete attempt'}).last().click();await expect(page.getByRole('dialog')).toContainText('20/40');
  await page.keyboard.press('Escape');await expect(page.locator('tbody tr')).toHaveCount(2);await page.getByRole('button',{name:'Delete attempt'}).last().click();await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('button',{name:'Delete attempt'}).last().click();await page.getByRole('button',{name:'Confirm delete'}).click();await expect(page.locator('tbody tr')).toHaveCount(1);await expect(page.locator('main')).toContainText('Best: 1/40');
  await page.getByRole('button',{name:'Clear all history'}).click();await expect(page.getByRole('dialog')).toContainText('1 attempts');await page.getByRole('button',{name:'Confirm delete'}).click();await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.goto(base);await expect(page.locator('.c19-card').first().locator('.card-stats strong')).toHaveText(['0','—','—']);
  expect((await ctx.request.get(`${base}/practice-1`)).status()).toBe(404);expect((await ctx.request.get(`${base}/practice-2`)).status()).toBe(404);
  expect(errors).toEqual([]);console.log('PASS: eight private tests; auth/404s; grouped library; direct review; submit/history/restore; loading retry; colours; answers/explanations; evidence locate; read-only navigation; mobile; retakes; dummy screenshots.');
 } finally {await browser.close();server.kill('SIGTERM');await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once('exit',()=>r());});await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
