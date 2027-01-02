// Run after build. Set REVIEW_BASE_URL=http://127.0.0.1:18893 for deployed UI checks.
// All browser content and screenshots are synthetic, including prompts and examples.
import {chromium,expect} from '@playwright/test';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {syntheticWriting} from './writing-fixture';
import {syntheticAttempt,syntheticExamples,syntheticEstimate} from './writing-feedback-fixture';
import {writingKey} from '../lib/writing';

async function main(){
 await mkdir('.checks',{recursive:true});const dir=await mkdtemp(join(process.cwd(),'.checks/review-browser-'));
 const live=process.env.REVIEW_BASE_URL;
 const socket=createServer();await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));const port=(socket.address() as {port:number}).port;await new Promise<void>(r=>socket.close(()=>r()));
 const base=live||`http://127.0.0.1:${port}`,password=live?parseEnv(await readFile('.env','utf8')).SITE_PASSWORD:'synthetic-review-password';
 if(!password)throw new Error('Login password is not configured');
 const server=live?null:spawn(process.execPath,['--require',join(process.cwd(),'checks/no-env.cjs'),'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,PRIVATE_CONTENT_DIR:dir,SITE_PASSWORD:password,SESSION_SECRET:'synthetic-review-session'},stdio:'ignore'});
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  await expect.poll(async()=>{try{return(await fetch(`${base}/login`)).status;}catch{return 0;}},{timeout:30000}).toBe(200);
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  let exampleRequests=0,estimateCreates=0,failExamples=false,failEstimate=false,polls=0;
  let texts=syntheticAttempt().texts;
  await page.route('**/api/*/writing-content',route=>route.fulfill({json:syntheticWriting()}));
  await page.route('**/api/*/examples',route=>{exampleRequests++;return route.fulfill(failExamples?{status:503,json:{error:'Synthetic unavailable'}}:{json:syntheticExamples()});});
  await page.route('**/api/*/estimate*',route=>{
   if(route.request().method()==='POST'){estimateCreates++;polls=0;texts=route.request().postDataJSON().texts;return route.fulfill(failEstimate?{status:502,json:{error:'Band estimation is unavailable. Please try again later.'}}:{status:202,json:{jobId:'a'.repeat(32)}});}
   return route.fulfill({json:++polls===1?{status:'running',elapsedSeconds:3}:{status:'done',elapsedSeconds:6,result:syntheticEstimate(texts)}});
  });
  await page.goto(`${base}/login`);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();await expect(page.locator('.writing-card')).toHaveCount(8);
  const attempt=syntheticAttempt(),key=writingKey('c19-writing-1','history');
  await page.evaluate(({key,attempt})=>localStorage.setItem(key,JSON.stringify([attempt])),{key,attempt});
  await page.goto(`${base}/c19-writing-1?attempt=${attempt.id}`);
  await expect(page.locator('#writing-review-task > h2')).toBeVisible();
  await expect(page.locator('.writing-overall-band')).toHaveText('6.5');
  await expect(page.locator('.writing-note-number')).toHaveText(['01','02','03','04','05']);
  await expect(page.locator('.writing-key-phrases li')).toHaveCount(6);expect(estimateCreates).toBe(0);
  await page.getByRole('tab',{name:'Task 2',exact:true}).click();await expect(page.getByLabel('Task 2 saved response')).toContainText(attempt.texts[2]);await expect(page.locator('.writing-criteria')).toContainText('Task Response');
  await page.keyboard.press('Home');await expect(page.getByRole('tab',{name:'Task 1',exact:true})).toHaveAttribute('aria-selected','true');
  // Preserve annotation editing in the shared review component.
  const prompt=page.locator('[data-anchor="t1-prompt-0"]');await prompt.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);getSelection()!.removeAllRanges();getSelection()!.addRange(range);});await prompt.dispatchEvent('mouseup');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Synthetic review note');await page.getByRole('button',{name:'Save note'}).click();
  await expect(page.locator('mark.has-note')).toHaveCount(1);
  for(const scheme of ['White on Black','Yellow on Black','Black on White']){await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel(scheme,{exact:true}).check();await page.keyboard.press('Escape');await expect(page.locator('.writing-example')).toBeVisible();}
  const feedbackHeight=Math.ceil((await page.locator('.writing-feedback').boundingBox())!.height);
  await page.setViewportSize({width:1440,height:feedbackHeight+250});
  await page.locator('.writing-feedback').screenshot({path:join(process.cwd(),'screenshot-writing-band7.png')});
  await page.setViewportSize({width:390,height:844});await expect(page.locator('.writing-example-row').first()).toHaveCSS('grid-template-columns',/^[\d.]+px$/);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'History',exact:true}).click();await expect(page.getByRole('columnheader',{name:'Estimated band',exact:true})).toBeVisible();await expect(page.locator('tbody tr')).toContainText('6.5');
  await page.goto(`${base}/records`);await expect(page.locator('.record-chip')).toContainText('Estimated Band 6.5');await page.getByRole('link',{name:'View details',exact:true}).click();await expect(page.locator('.writing-overall-band')).toHaveText('6.5');
  // Re-estimation preserves annotations written while polling and other attempts.
  await page.getByRole('button',{name:'Re-estimate',exact:true}).click();await expect(page.getByRole('status')).toContainText('Estimating your band...');
  await page.evaluate(({key,attempt})=>{const history=JSON.parse(localStorage.getItem(key)!);history[0].annotations[0].note='Updated while scoring';history.push({...attempt,id:'other-attempt'});localStorage.setItem(key,JSON.stringify(history));},{key,attempt});
  await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});expect(estimateCreates).toBe(1);
  const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);expect(stored.length).toBe(2);expect(stored[0].annotations[0].note).toBe('Updated while scoring');
  // Manual estimates for legacy attempts, examples retry and estimation failure/retry.
  await page.evaluate(key=>{const h=JSON.parse(localStorage.getItem(key)!);delete h[0].estimate;localStorage.setItem(key,JSON.stringify(h));},key);failExamples=true;
  await page.reload();await expect(page.getByRole('button',{name:'Estimate my band',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Retry examples'})).toBeVisible();expect(estimateCreates).toBe(1);
  failExamples=false;await page.getByRole('button',{name:'Retry examples'}).click();await expect(page.locator('.writing-note-number')).toHaveCount(5);
  failEstimate=true;await page.getByRole('button',{name:'Estimate my band',exact:true}).click();await expect(page.locator('.writing-band-panel')).toContainText('Band estimation is unavailable');failEstimate=false;await page.locator('.writing-band-panel').getByRole('button',{name:'Try again',exact:true}).click();await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});
  // No examples requests on library, information page or a resumed draft.
  const before=exampleRequests;await page.goto(base);await page.goto(`${base}/c19-writing-1/info`);
  await page.evaluate(()=>{const now=Date.now();localStorage.setItem('ielts-mock:writing-progress:c19-writing-1',JSON.stringify({id:'dummy-draft',startedAt:now,deadline:now+3600000,currentTask:1,texts:{1:'Synthetic fresh writing.',2:'Another synthetic response.'},annotations:[]}));});
  await page.goto(`${base}/c19-writing-1`);await expect(page.getByLabel('Task 1 response')).toBeVisible();await expect(page.locator('.writing-example')).toHaveCount(0);expect(exampleRequests).toBe(before);
  const beforeSubmit=estimateCreates;await page.getByRole('button',{name:'Finish test',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.getByRole('heading',{name:'Writing submitted',exact:true})).toBeVisible();await expect(page.locator('.writing-estimate-loading')).toBeVisible();
  await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});expect(estimateCreates).toBe(beforeSubmit+1);
  expect(errors).toEqual([]);console.log('PASS: review tabs, examples/notes, estimate panel, automatic/manual/retry scoring, polling/storage, annotations, history/Records, light/dark/yellow, mobile, draft isolation and synthetic screenshot.');
 }finally{await browser.close();server?.kill('SIGTERM');await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
