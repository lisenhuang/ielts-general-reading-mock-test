// Run after npm run build: PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/browsers" npx tsx checks/writing-browser-check.ts
import { startFromInformation, checkLibraryInformation } from './start-flow';
import {chromium,expect,request} from '@playwright/test';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {syntheticWriting} from './writing-fixture';
import {writingIds,writingTests,writingKey} from '../lib/writing';
async function main(){
 await mkdir('.checks',{recursive:true});const dir=await mkdtemp(join('/tmp','ielts-writing-browser-'));
 for(const id of writingIds.filter(id=>writingTests[id].available)){await mkdir(join(dir,writingTests[id].directory));await writeFile(join(dir,writingTests[id].directory,'writing.json'),JSON.stringify(syntheticWriting(id)));}
 const socket=createServer();await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));const port=(socket.address() as {port:number}).port;await new Promise<void>(r=>socket.close(()=>r()));
 const base=`http://127.0.0.1:${port}`,password='synthetic-writing-password';
 const server=spawn(process.execPath,['--require',join(process.cwd(),'checks/no-env.cjs'),'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,PRIVATE_CONTENT_DIR:dir,SITE_PASSWORD:password,SESSION_SECRET:'synthetic-writing-session-secret'},stdio:'ignore'});
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  await expect.poll(async()=>{try{return(await fetch(`${base}/login`)).status;}catch{return 0;}},{timeout:30000}).toBe(200);
  const guest=await request.newContext();
  for(const id of writingIds){const r=await guest.get(`${base}/api/${id}/writing-content`);expect(r.status()).toBe(401);expect(r.headers()['cache-control']).toBe('private, no-store');const route=await guest.get(`${base}/${id}`,{maxRedirects:0});expect(route.status()).toBe(307);}
  expect((await guest.get(`${base}/api/unknown/writing-content`)).status()).toBe(404);await guest.dispose();
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.goto(base);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();
  await expect(page.locator('.writing-card')).toHaveCount(8);await expect(page.locator('.c19-card')).toHaveCount(8);
  for(const id of writingIds){const r=await context.request.get(`${base}/api/${id}/writing-content`);expect(r.status()).toBe(writingTests[id].available?200:503);if(r.ok()){expect((await r.json()).tasks).toHaveLength(2);expect(r.headers()['cache-control']).toBe('private, no-store');}}
  await checkLibraryInformation(page,base,writingIds,'.writing-card');
  await page.goto(`${base}/c19-writing-1`);await startFromInformation(page);await expect(page.getByRole('heading',{name:'Before you begin'})).toHaveCount(0);await expect(page.getByRole('timer')).toHaveText('60:00');
  await expect(page.getByLabel('Task 1 response')).toHaveAttribute('spellcheck','false');
  await page.getByLabel('Task 1 response').fill('Dummy words here.\n123 well-known !');await expect(page.locator('.writing-word-count')).toContainText('Words: 5');
  await page.getByRole('tab',{name:/Task 2/}).click();await page.getByLabel('Task 2 response').fill('Synthetic essay response.');await expect(page.getByRole('tab',{name:/Task 1/})).toContainText('5 words');await expect(page.getByRole('tab',{name:/Task 2/})).toContainText('3 words');
  await page.getByRole('button',{name:'Previous task'}).click();await expect(page.getByLabel('Task 1 response')).toHaveValue('Dummy words here.\n123 well-known !');
  const divider=page.getByRole('separator');await divider.focus();await page.keyboard.press('ArrowRight');await expect(divider).toHaveAttribute('aria-valuenow','52');
  const box=(await divider.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+100);await page.mouse.down();await page.mouse.move(800,box.y+100);await page.mouse.up();expect(Number(await divider.getAttribute('aria-valuenow'))).toBeGreaterThan(52);
  await divider.focus();await page.keyboard.press('Home');
  async function select(kind='prompt',i=0){const el=page.locator(`[data-anchor="t1-${kind}-${i}"]`);await el.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const s=getSelection()!;s.removeAllRanges();s.addRange(r);});await el.dispatchEvent('mouseup');await expect(page.getByRole('toolbar',{name:'Selection tools'})).toBeVisible();}
  await select();await page.getByRole('button',{name:'Highlight',exact:true}).click();await expect(page.locator('.writing-prompt mark')).toHaveCount(1);
  await select('bullets');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Dummy note');await page.getByRole('button',{name:'Save note'}).click();await expect(page.locator('.passage-notes')).toContainText('Dummy note');
  await page.reload();await expect(page.getByLabel('Task 1 response')).toHaveValue('Dummy words here.\n123 well-known !');await expect(page.locator('.writing-prompt mark')).toHaveCount(2);
  await page.locator('mark.has-note').click();await expect(page.getByRole('dialog',{name:'Note preview'})).toContainText('Dummy note');await page.getByRole('dialog',{name:'Note preview'}).getByRole('button',{name:'Edit note'}).click();await page.getByLabel('Note',{exact:true}).fill('Updated dummy note');await page.getByRole('button',{name:'Save note'}).click();await expect(page.locator('.passage-notes')).toContainText('Updated dummy note');
  await page.reload();await page.locator('mark.has-note').click();await expect(page.getByRole('dialog',{name:'Note preview'})).toContainText('Updated dummy note');await page.getByRole('dialog',{name:'Note preview'}).getByRole('button',{name:'Delete note'}).click();await expect(page.locator('mark.has-note')).toHaveCount(0);await expect(page.locator('.writing-prompt mark')).toHaveCount(2);await expect(page.locator('.passage-notes')).toHaveCount(0);
  await select();await page.getByRole('button',{name:'Clear',exact:true}).click();await expect(page.locator('.writing-prompt mark')).toHaveCount(1);
  await select();await page.getByRole('button',{name:'Highlight',exact:true}).click();await select();await page.getByRole('button',{name:'Clear all',exact:true}).click();await expect(page.locator('.writing-prompt mark')).toHaveCount(0);
  await select();await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Saved dummy prompt note');await page.getByRole('button',{name:'Save note'}).click();
  await page.getByRole('tab',{name:/Task 2/}).click();
  const task2=page.locator('[data-anchor="t2-prompt-0"]');await task2.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);getSelection()!.removeAllRanges();getSelection()!.addRange(r);});await task2.dispatchEvent('mouseup');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Saved dummy task 2 note');await page.getByRole('button',{name:'Save note'}).click();await page.getByRole('tab',{name:/Task 1/}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel('Extra Large',{exact:true}).check();await page.getByLabel('Yellow on Black',{exact:true}).check();await page.getByRole('button',{name:'Close dialog'}).click();
  const sizes=await page.evaluate(()=>{const a=getComputedStyle(document.querySelector('.writing-prompt')!),b=getComputedStyle(document.querySelector('.writing-answer textarea')!);return {a:a.fontSize,b:b.fontSize,colorA:a.color,colorB:b.color};});expect(sizes.a).toBe(sizes.b);expect(sizes.colorA).toBe(sizes.colorB);
  await page.reload();await expect(page.locator('.writing-screen')).toHaveClass(/scheme-yellow text-extra/);
  await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel('Regular',{exact:true}).check();await page.getByLabel('Black on White',{exact:true}).check();await page.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:'Hide',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('timer continues');await page.getByRole('button',{name:'Resume',exact:true}).click();
  await page.getByRole('button',{name:'Pause',exact:true}).click();await page.getByRole('button',{name:'Resume',exact:true}).click();
  await page.getByRole('button',{name:'Help',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('Spellcheck');await page.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:'Full screen',exact:true}).click();if(await page.getByRole('button',{name:'Exit full screen',exact:true}).count())await page.getByRole('button',{name:'Exit full screen',exact:true}).click();
  await page.screenshot({path:join(dir,'writing-dummy.png')});
  await page.getByRole('button',{name:'Exit',exact:true}).click();await expect(page.locator('.writing-card').first()).toContainText('Resume');await page.locator('.writing-card').first().getByRole('link',{name:'Resume'}).click();
  await page.getByRole('button',{name:'Finish test',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('below the 150-word minimum');await expect(page.getByRole('dialog')).toContainText('below the 250-word minimum');await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.getByLabel('Task 1 response')).toBeEditable();
  await page.getByRole('button',{name:'Finish test',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.getByRole('heading',{name:'Writing submitted'})).toBeVisible();await expect(page.locator('main')).toContainText('Total: 8 words');
  await page.getByRole('button',{name:'View attempt',exact:true}).click();await expect(page.getByLabel('Task 1 saved response')).toContainText('Dummy words');await expect(page.getByLabel('Task 2 saved response')).toContainText('Synthetic essay');await expect(page.locator('textarea')).toHaveCount(0);
  await expect(page.locator('.writing-prompt mark')).toHaveCount(2);await expect(page.locator('.passage-notes').first()).toContainText('Saved dummy prompt note');await expect(page.locator('.passage-notes').last()).toContainText('Saved dummy task 2 note');await expect(page.getByRole('button',{name:/Edit note|Delete note/})).toHaveCount(4);
  const beforeReview=await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:writing-history:c19-writing-1')!)[0]);
  await page.getByRole('button',{name:'Edit note'}).first().click();await page.getByLabel('Note',{exact:true}).fill('Edited saved prompt note');await page.getByRole('button',{name:'Save note'}).click();
  await select('bullets');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('New saved prompt note');await page.getByRole('button',{name:'Save note'}).click();
  await select();await page.getByRole('button',{name:'Clear',exact:true}).click();
  const task2Review=page.locator('[data-anchor="t2-instructions-0"]');await task2Review.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);getSelection()!.removeAllRanges();getSelection()!.addRange(r);});await task2Review.dispatchEvent('mouseup');await page.getByRole('button',{name:'Highlight',exact:true}).click();
  await page.getByRole('button',{name:'Edit note'}).last().click();await page.getByLabel('Note',{exact:true}).fill('Edited saved task 2 note');await page.getByRole('button',{name:'Save note'}).click();
  const afterReview=await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:writing-history:c19-writing-1')!)[0]);expect({...afterReview,annotations:undefined}).toEqual({...beforeReview,annotations:undefined});
  await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.includes('writing-history')){Storage.prototype.setItem=original;throw new Error('Dummy quota failure');}return original.call(this,k,v);};});
  await select();await page.getByRole('button',{name:'Highlight',exact:true}).click();await expect(page.locator('.c19-notice[role=alert]')).toContainText('Review annotations could not be saved');await expect(page.locator('[data-anchor="t1-prompt-0"] mark')).toHaveCount(0);await page.getByRole('button',{name:'Dismiss',exact:true}).click();
  await page.getByRole('link',{name:'Exit',exact:true}).click();await page.goto(`${base}/c19-writing-1?history=1`);await page.getByRole('button',{name:'View',exact:true}).click();await expect(page.locator('.writing-prompt mark')).toHaveCount(3);await expect(page.locator('.passage-notes').first()).toContainText('New saved prompt note');await expect(page.locator('.passage-notes').last()).toContainText('Edited saved task 2 note');
  await page.goto(`${base}/c19-writing-1?attempt=${afterReview.id}`);await page.reload();await page.locator('mark.has-note').first().click();await expect(page.getByRole('dialog',{name:'Note preview'})).toContainText('New saved prompt note');await page.keyboard.press('Escape');await expect(page.locator('.writing-prompt mark')).toHaveCount(3);await expect(page.getByLabel('Task 1 saved response')).toContainText('Dummy words');await expect(page.locator('textarea')).toHaveCount(0);

  await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(1);await page.getByRole('button',{name:'Try again',exact:true}).click();await startFromInformation(page);await expect(page.getByRole('heading',{name:'Before you begin'})).toHaveCount(0);await expect(page.getByLabel('Task 1 response')).toBeEmpty();
  await expect(page.locator('.writing-prompt mark')).toHaveCount(0);expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:writing-history:c19-writing-1')!)[0].annotations.length)).toBe(3);
  const key=writingKey('c19-writing-1','progress');
  async function remaining(ms:number){await page.evaluate(({key,ms})=>{const d=JSON.parse(localStorage.getItem(key)!);d.startedAt=Date.now()-(3600000-ms);d.deadline=Date.now()+ms;localStorage.setItem(key,JSON.stringify(d));},{key,ms});await page.reload();}
  await remaining(599000);await expect(page.getByRole('timer')).toHaveClass(/timer-flash/);await expect(page.locator('[role="status"]')).toContainText('10 minutes');
  await remaining(299000);await expect(page.getByRole('timer')).toHaveClass(/timer-urgent/);await expect(page.locator('[role="status"]')).toContainText('5 minutes');
  await remaining(4000);await expect(page.getByRole('heading',{name:'Writing submitted'})).toBeVisible({timeout:10000});
  await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);await expect(page.locator('tbody tr').last()).toContainText('-8');
  await page.getByRole('button',{name:'Delete attempt',exact:true}).last().click();await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(page.locator('tbody tr')).toHaveCount(2);await page.getByRole('button',{name:'Delete attempt',exact:true}).last().click();await page.getByRole('button',{name:'Confirm delete'}).click();await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Try again',exact:true}).click();await startFromInformation(page);await expect(page.getByLabel('Task 1 prompt')).toBeVisible();await page.getByRole('button',{name:'Writing',exact:true}).click();await expect(page.getByLabel('Task 1 response')).toBeVisible();await page.getByLabel('Task 1 response').fill('Mobile dummy response');await expect(page.locator('.writing-word-count')).toContainText('Words: 3');await page.getByRole('tab',{name:/Task 2/}).click();await expect(page.getByLabel('Task 2 response')).toBeVisible();await page.getByRole('button',{name:'Prompt',exact:true}).click();await expect(page.getByLabel('Task 2 prompt')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.getByRole('button',{name:'Finish test'})).toBeInViewport();await page.screenshot({path:join(dir,'writing-mobile-dummy.png')});
  await remaining(-1000);await expect(page.getByRole('heading',{name:'Writing submitted'})).toBeVisible();
  await page.goto(`${base}/c19-writing-1?history=1`);await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.goto(`${base}/c19-writing-3`);await startFromInformation(page);await expect(page.getByRole('tab',{name:/Task 1/})).toBeVisible();
  await page.setViewportSize({width:1440,height:1000});await page.goto(`${base}/c19-writing-1?history=1`);await page.getByRole('button',{name:'Clear all history'}).click();await expect(page.getByRole('dialog')).toContainText('2 attempts');await page.keyboard.press('Escape');await expect(page.locator('tbody tr')).toHaveCount(2);
  await page.getByRole('button',{name:'Clear all history'}).click();await page.getByRole('button',{name:'Confirm delete'}).click();await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.getByRole('button',{name:'Try again'}).click();await startFromInformation(page);await page.getByLabel('Task 1 response').fill('Retained dummy draft');await page.goto(base);const card=page.locator('.writing-card').first();await expect(card.getByRole('link',{name:'Resume',exact:false})).toBeVisible();await card.getByRole('link',{name:'Start'}).click();await startFromInformation(page);await expect(page.getByLabel('Task 1 response')).toBeEmpty();await expect(page.getByRole('timer')).toHaveText(/^(60:00|59:5[89])$/);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:writing-progress-backup:c19-writing-1')!).texts[1])).toBe('Retained dummy draft');await page.reload();await expect(page.getByLabel('Task 1 response')).toBeEmpty();
  expect(errors).toEqual([]);console.log('PASS: Writing auth, eight available IDs, library, editor, counts, tasks, divider, annotations CRUD, settings, hide/pause, help, fullscreen, refresh, submit/cancel, history/view/delete/retake, 10/5 warnings, expiry and mobile. Synthetic content only.');
 }finally{await browser.close();server.kill('SIGTERM');await rm(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
