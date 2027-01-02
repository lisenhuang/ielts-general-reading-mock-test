// Run after npm run build: PLAYWRIGHT_BROWSERS_PATH="$PWD/.tools/browsers" npx tsx checks/records-browser-check.ts
import { chromium, expect, request, type Page } from '@playwright/test';
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { syntheticContent } from './structured-fixture';
import { syntheticWriting } from './writing-fixture';
import { wordCount } from '../lib/writing';

async function main() {
  await mkdir('.checks',{recursive:true});
  const dir=await mkdtemp(join('/tmp','ielts-records-'));
  await writeFile(join(dir,'content.json'),JSON.stringify(syntheticContent()));
  await writeFile(join(dir,'scoring.json'),JSON.stringify({answers:Array.from({length:40},()=>({accepted:['TRUE','A','alpha'],explanation:'Synthetic explanation only.'}))}));
  await mkdir(join(dir,'c18-test3'));
  await writeFile(join(dir,'c18-test3','writing.json'),JSON.stringify(syntheticWriting('c18-writing-3')));
  const socket=createServer();await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));
  const port=(socket.address() as {port:number}).port;await new Promise<void>(r=>socket.close(()=>r()));
  const base=`http://127.0.0.1:${port}`,password='dummy-records-password';
  const server=spawn(process.execPath,['--require',join(process.cwd(),'checks/no-env.cjs'),'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,PRIVATE_CONTENT_DIR:dir,C19_CONTENT_FILE:join(dir,'content.json'),C19_SCORING_FILE:join(dir,'scoring.json'),SITE_PASSWORD:password,SESSION_SECRET:'dummy-records-session-secret'},stdio:'ignore'});
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const errors:string[]=[];
  async function clean(page:Page) { expect(await page.locator('body').innerText()).not.toMatch(/[\u2E80-\u9FFF\uF900-\uFAFF]|reading\s*room/i); }
  async function login(page:Page) { page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();await expect(page.locator('.brand')).toHaveText('IELTS General Training Mock Tests'); }
  const rk='ielts-mock:c19-1:history',wk='ielts-mock:writing-history:c18-writing-3';
  const read=(id:string,date:string,score:number,durationSeconds?:number)=>({id,date,score,durationSeconds,answers:Array(40).fill('dummy'),wrong:Array.from({length:40-score},(_,i)=>score+i+1),mode:'auto',annotations:[{id:'dummy',anchor:'p0-8',start:0,end:5,note:'Saved reading dummy'}]});
  const write=(id:string,date:string)=>{const texts={1:Array(168).fill('dummy').join(' '),2:Array(276).fill('synthetic').join(' ')};return {id,date,texts,task1Words:wordCount(texts[1]),task2Words:wordCount(texts[2]),durationSeconds:2400,annotations:[{id:'dummy',anchor:'t1-prompt-0',start:0,end:5,note:'Saved writing dummy'}]};};
  const recent=read('reading /?& new','2027-01-01T05:33:00Z',32,1970),older=read('reading-old','2026-12-31T23:12:00Z',28);
  const writing=write('writing /?& new','2027-01-01T04:57:00Z'),writingOld=write('writing-old','2026-12-31T12:15:00Z');
  const seeded={[rk]:[older,{...recent,annotations:undefined}],[wk]:[writingOld,{...writing,annotations:undefined}], 'ielts-mock:c19-1:draft-backup':{id:recent.id,annotations:recent.annotations}, 'ielts-mock:c19-1:result':{...recent,annotations:undefined}, 'ielts-mock:writing-progress-backup:c18-writing-3':{id:writing.id,annotations:writing.annotations}};
  try {
    await expect.poll(async()=>{try{return(await fetch(`${base}/login`)).status;}catch{return 0;}},{timeout:30000}).toBe(200);
    const guest=await request.newContext();
    for(const path of ['/records','/records/extra']) {const r=await guest.get(`${base}${path}`,{maxRedirects:0});expect(r.status()).toBe(307);const url=new URL(r.headers().location,base);expect(url.pathname).toBe('/login');expect(url.searchParams.get('next')).toBe(path);}
    for(const path of ['/api/c19-1/content','/api/c18-writing-3/writing-content'])expect((await guest.get(`${base}${path}`)).status()).toBe(401);
    for(const path of ['/api/c19-1/score','/api/c19-1/reveal'])expect((await guest.post(`${base}${path}`)).status()).toBe(401);
    expect((await guest.get(`${base}/unknown-records`)).status()).toBe(404);await guest.dispose();
    const context=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'UTC'}),page=await context.newPage();
    await login(page);await expect(page.getByRole('heading',{level:1})).toHaveText('IELTS General Training Mock Tests');await clean(page);
    await expect(page.locator('.site-header').getByRole('link',{name:'Records',exact:true})).toBeVisible();await expect(page.locator('.home-intro').getByRole('link',{name:'Records',exact:true})).toBeVisible();
    await page.evaluate(seeded=>{for(const [key,value] of Object.entries(seeded))localStorage.setItem(key,JSON.stringify(value));},seeded);
    await page.locator('.site-header').getByRole('link',{name:'Records',exact:true}).click();
    await expect(page.locator('.records-date h2')).toHaveText(['2027-01-01 (2 records)','2026-12-31 (2 records)']);
    expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[1].annotations,rk)).toEqual(recent.annotations);expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)[1].annotations,wk)).toEqual(writing.annotations);expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ielts-mock:c19-1:result')!).annotations)).toEqual(recent.annotations);
    const cards=page.locator('.record-card');await expect(cards).toHaveCount(4);await expect(page.locator('.record-completed')).toHaveText(Array(4).fill('Completed'));
    await expect(cards.nth(0).getByRole('heading')).toHaveText('C19 Test 1 · Reading');await expect(cards.nth(1).getByRole('heading')).toHaveText('C18 Test 3 · Writing');
    await expect(page.locator('.record-time time')).toHaveText(['05:33','04:57','23:12','12:15']);
    await expect(cards.nth(0)).toContainText('Reading Band 6.5 · 32/40');await expect(cards.nth(1)).toContainText('Writing · Task 1: 168 + Task 2: 276 words');
    await expect(cards.nth(0)).toContainText('Total time: 00:32:50');await expect(cards.nth(2)).toContainText('Total time: —');
    await expect(cards.nth(0).getByRole('link',{name:'Retake'})).toHaveAttribute('href','/c19-1/info');
    await expect(cards.nth(0).getByRole('link',{name:'View details'})).toHaveAttribute('href',`/c19-1?view=results&attempt=${encodeURIComponent(recent.id)}`);
    await expect(cards.nth(1).getByRole('link',{name:'View details'})).toHaveAttribute('href',`/c18-writing-3?attempt=${encodeURIComponent(writing.id)}`);
    for(const skill of ['Reading','Writing']) {await page.getByRole('button',{name:`${skill} (2)`,exact:true}).click();await expect(cards).toHaveCount(2);await expect(cards.first().getByRole('heading')).toContainText(skill);await expect(page.locator('.records-date h2')).toHaveText(['2027-01-01 (1 record)','2026-12-31 (1 record)']);}
    await page.getByRole('button',{name:'All (4)',exact:true}).click();await clean(page);
    const positions=await cards.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));expect(positions[1]).toBeGreaterThan(positions[0]);
    await page.screenshot({path:join(dir,'records-dummy.png'),fullPage:true});
    await cards.first().getByRole('link',{name:'Retake'}).click();await expect(page.getByRole('heading',{name:'Before you begin'})).toBeVisible();await expect(page.getByRole('timer')).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('ielts-mock:c19-1:draft'))).toBeNull();await clean(page);
    await page.goto(`${base}/records`);await cards.first().getByRole('link',{name:'View details'}).click();await expect(page.locator('.review-summary')).toContainText('Band 6.5');await expect(page.locator('.review-summary')).toContainText('Correct 32');await expect(page.locator('.passage-notes')).toContainText('Saved reading dummy');await expect(page.getByRole('button',{name:/Edit note|Delete note/})).toHaveCount(2);await clean(page);
    await page.goto(`${base}/records`);await cards.nth(1).getByRole('link',{name:'View details'}).click();await expect(page.getByRole('heading',{name:'Saved Writing attempt'})).toBeVisible();await expect(page.locator('.writing-saved-text').first()).toHaveText(writing.texts[1]);await expect(page.locator('textarea')).toHaveCount(0);await expect(page.locator('.passage-notes')).toContainText('Saved writing dummy');await clean(page);
    // Deep links must leave even expired drafts untouched, including missing attempts.
    const drafts={'ielts-mock:c19-1:draft':{id:'retained-reading',startedAt:1000000,deadline:4600000,answers:Array(40).fill('dummy'),review:[],current:1,page:1},'ielts-mock:writing-progress:c18-writing-3':{id:'retained-writing',startedAt:1000000,deadline:4600000,texts:{1:'Dummy draft',2:''},currentTask:1,annotations:[]}};
    await page.evaluate(drafts=>{for(const [k,v] of Object.entries(drafts))localStorage.setItem(k,JSON.stringify(v));},drafts);
    for(const [testId,id] of [['c19-1',recent.id],['c18-writing-3',writing.id]]) {
      await page.goto(`${base}/${testId}?attempt=${encodeURIComponent(id)}`);await expect(page.locator(testId==='c19-1'?'.review-workspace':'.writing-review')).toBeVisible();
      await page.goto(`${base}/${testId}?attempt=missing`);await expect(page.locator('.c19-notice[role=alert]')).toContainText('That attempt could not be found in this browser.');await expect(page.locator('tbody tr')).toHaveCount(2);
    }
    await page.goto(`${base}/c19-1?view=history`);await expect(page.locator('tbody tr')).toHaveCount(2);await page.goto(`${base}/c18-writing-3?history=1`);await expect(page.locator('tbody tr')).toHaveCount(2);
    expect(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,JSON.parse(localStorage.getItem(k)!)])),Object.keys(drafts))).toEqual(drafts);
    await page.evaluate(keys=>keys.forEach(k=>localStorage.removeItem(k)),Object.keys(drafts));
    await page.goto(`${base}/c19-1?view=history`);await expect(page.locator('tbody tr').first()).toContainText('28/40 · Band 5.5');await expect(page.locator('.c19-results')).toContainText('Best: 32/40 · Band 6.5 · Latest: 32/40 · Band 6.5');await expect(page.getByRole('link',{name:'All records'})).toHaveAttribute('href','/records');await clean(page);
    await page.goto(base);await expect(page.locator('.c19-card').first().locator('.card-stats')).toContainText('Best score32/40 · Band 6.5');await expect(page.locator('.c19-card').first().locator('.card-stats')).toContainText('Last score32/40 · Band 6.5');
    await page.goto(`${base}/records`);await cards.first().getByRole('button',{name:/^Delete/}).click();await expect(page.getByRole('dialog')).toContainText('C19 Test 1 · Reading · 2027-01-01 05:33');await expect(page.getByRole('dialog')).toContainText('Reading Band 6.5 · 32/40');await expect(page.getByRole('dialog')).toContainText('This cannot be undone.');await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(cards).toHaveCount(4);expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).length,rk)).toBe(2);
    // A failed write keeps the card and stored history; dismiss and retry normally.
    await page.evaluate(()=>{const original=Storage.prototype.setItem;(window as any).restoreStorage=()=>{Storage.prototype.setItem=original;};Storage.prototype.setItem=function(){throw new Error('Synthetic storage failure');};});
    await cards.first().getByRole('button',{name:/^Delete/}).click();await page.getByRole('button',{name:'Confirm delete'}).click();await expect(page.getByRole('dialog').getByRole('alert')).toContainText('could not be deleted');await expect(cards).toHaveCount(4);expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).length,rk)).toBe(2);await page.evaluate(()=>(window as any).restoreStorage());
    await page.getByRole('button',{name:'Confirm delete'}).click();await expect(cards).toHaveCount(3);expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)!).map((a:any)=>a.id),rk)).toEqual([older.id]);expect(await page.evaluate(()=>localStorage.getItem('ielts-mock:c19-1:result'))).toBeNull();expect(await page.evaluate(()=>localStorage.getItem('ielts-mock:c19-1:draft-backup'))).toBeNull();
    await page.goto(`${base}/c19-1?view=history`);await expect(page.locator('tbody tr')).toHaveCount(1);await expect(page.locator('tbody tr')).toContainText('28/40 · Band 5.5');await expect(page.locator('.c19-results')).toContainText('Best: 28/40 · Band 5.5 · Latest: 28/40 · Band 5.5');
    await page.getByRole('button',{name:'Delete attempt',exact:true}).click();await page.getByRole('button',{name:'Confirm delete'}).click();await page.getByRole('link',{name:'All records'}).click();await expect(cards).toHaveCount(2);
    await page.getByRole('button',{name:'Reading (0)',exact:true}).click();await expect(page.getByRole('heading',{name:'No Reading records yet.'})).toBeVisible();
    await page.goto(`${base}/c18-writing-3?history=1`);await page.getByRole('button',{name:'Delete attempt',exact:true}).first().click();await page.getByRole('button',{name:'Confirm delete'}).click();await page.getByRole('link',{name:'All records'}).click();await expect(cards).toHaveCount(1);
    await cards.first().getByRole('button',{name:/^Delete/}).click();await page.getByRole('button',{name:'Confirm delete'}).click();await page.goto(`${base}/c18-writing-3?history=1`);await expect(page.locator('tbody tr')).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('ielts-mock:writing-progress-backup:c18-writing-3'))).toBeNull();
    await page.goto(`${base}/records`);await page.evaluate(seeded=>{for(const [key,value] of Object.entries(seeded))localStorage.setItem(key,JSON.stringify(value));localStorage.setItem('ielts-mock:c19-2:history','invalid');},seeded);await page.reload();await expect(cards).toHaveCount(4);expect(await page.evaluate(()=>localStorage.getItem('ielts-mock:c19-2:history'))).toBe('invalid');
    await page.setViewportSize({width:390,height:844});await expect(page.getByRole('button',{name:'All (4)',exact:true})).toBeInViewport();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const mobilePositions=await cards.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().x));expect(new Set(mobilePositions).size).toBe(1);await expect(cards.first().getByRole('link',{name:'View details'})).toBeVisible();await page.getByRole('button',{name:'Writing (2)',exact:true}).click();await expect(cards).toHaveCount(2);await clean(page);
    await page.goto(base);await expect(page.locator('.home-intro').getByRole('link',{name:'Records',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const fresh=await browser.newContext({timezoneId:'UTC'}),empty=await fresh.newPage();await login(empty);await empty.goto(`${base}/records`);await expect(empty.getByRole('heading',{name:'No records yet.'})).toBeVisible();await expect(empty.getByText('Complete a Reading or Writing test and your attempts will appear here.')).toBeVisible();await clean(empty);await fresh.close();
    // JSON transfer uses a separate browser context and synthetic human data only.
    const transferContext=await browser.newContext({timezoneId:'UTC'}),transfer=await transferContext.newPage();
    await login(transfer);
    const transferSeed={
      [rk]:[recent],[wk]:[writing],
      'ielts-mock:c19-1:draft':{...drafts['ielts-mock:c19-1:draft'],review:[2],annotations:recent.annotations},
      'ielts-mock:c19-1:settings':{size:'regular',contrast:'light'},
      'ielts-mock:settings:display':{size:'large',scheme:'dark'},
      'ielts:pane-ratio':45,
      'ielts-mock:content:c19-1':{passage:'Forbidden dummy passage',question:'Forbidden dummy question',explanation:'Forbidden dummy explanation'},
    };
    await transfer.evaluate(data=>{for(const [k,v] of Object.entries(data))localStorage.setItem(k,JSON.stringify(v));},transferSeed);
    await transfer.goto(`${base}/records`);
    const downloaded=transfer.waitForEvent('download');await transfer.getByRole('button',{name:'Export my data',exact:true}).click();const download=await downloaded;
    expect(download.suggestedFilename()).toMatch(/^ielts-mock-data-\d{4}-\d{2}-\d{2}\.json$/);
    const exported=await readFile((await download.path())!,'utf8'),file=JSON.parse(exported);
    expect(file.version).toBe(1);expect(file.data[rk][0].annotations).toEqual(recent.annotations);expect(file.data[wk][0].texts).toEqual(writing.texts);expect(exported).toContain('Saved writing dummy');expect(exported).not.toMatch(/Forbidden dummy|Synthetic explanation only/);
    const upload={name:'data.json',mimeType:'application/json',buffer:Buffer.from(exported)};
    await transfer.evaluate(()=>localStorage.clear());await transfer.reload();
    await transfer.getByLabel('Import JSON file').setInputFiles(upload);await expect(transfer.getByRole('dialog')).toContainText('Reading attempts: 1 new, 0 already present');await expect(transfer.getByLabel('Merge (recommended)',{exact:true})).toBeChecked();await transfer.getByRole('button',{name:'Confirm Merge',exact:true}).click();
    await expect(transfer.locator('.record-card')).toHaveCount(2);await expect(transfer.getByRole('status')).toContainText('Reading attempts: 1 imported, 0 skipped');
    await transfer.locator('.record-card').first().getByRole('link',{name:'View details'}).click();await expect(transfer.locator('.passage-notes')).toContainText('Saved reading dummy');await transfer.locator('mark.has-note').first().click();await expect(transfer.getByRole('dialog',{name:'Note preview'})).toContainText('Saved reading dummy');await transfer.keyboard.press('Escape');await expect(transfer.locator('mark').first()).toBeVisible();
    await transfer.goto(`${base}/records`);await transfer.locator('.record-card').nth(1).getByRole('link',{name:'View details'}).click();await expect(transfer.locator('.passage-notes')).toContainText('Saved writing dummy');await transfer.locator('mark.has-note').first().click();await expect(transfer.getByRole('dialog',{name:'Note preview'})).toContainText('Saved writing dummy');await transfer.keyboard.press('Escape');await expect(transfer.locator('.writing-saved-text').first()).toHaveText(writing.texts[1]);
    await transfer.goto(`${base}/records`);
    const snapshot=()=>transfer.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
    const before=await snapshot();
    await transfer.getByLabel('Import JSON file').setInputFiles(upload);await expect(transfer.getByRole('dialog')).toContainText('Reading attempts: 0 new, 1 already present');await expect(transfer.getByRole('dialog')).toContainText('Writing attempts: 0 new, 1 already present');await transfer.getByRole('button',{name:'Confirm Merge',exact:true}).click();await expect(transfer.getByRole('status')).toContainText('Reading attempts: 0 imported, 1 skipped');expect(await snapshot()).toBe(before);
    await transfer.getByLabel('Import JSON file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{invalid')});await expect(transfer.locator('section[aria-label="Data export and import"]').getByRole('alert')).toHaveText('Invalid JSON file. No data was changed.');expect(await snapshot()).toBe(before);
    await transfer.getByLabel('Import JSON file').setInputFiles(upload);await transfer.getByLabel('Replace all my data',{exact:true}).check();await expect(transfer.getByRole('dialog')).toContainText('This cannot be undone.');await transfer.getByRole('button',{name:'Cancel',exact:true}).click();expect(await snapshot()).toBe(before);await clean(transfer);await transferContext.close();
    expect(errors).toEqual([]);console.log('PASS: Records auth, branding, timeline, filters, bands, duration, deep links, draft preservation, retake, shared deletion, storage failure, empty states and mobile. Synthetic data only.');
  } finally {await browser.close();server.kill('SIGTERM');await rm(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
