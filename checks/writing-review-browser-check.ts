// Run after build. Set REVIEW_BASE_URL=http://127.0.0.1:18893 for deployed UI checks.
// All browser content and screenshots are synthetic, including prompts and examples.
import {chromium,expect} from '@playwright/test';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {syntheticWriting} from './writing-fixture';
import {syntheticAdvisedEstimate,syntheticAttempt,syntheticExamples} from './writing-feedback-fixture';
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
  await page.clock.install();
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  let exampleRequests=0,estimateCreates=0,failExamples=false,failEstimate=false,polls=0;
  const attempt=syntheticAttempt(),key=writingKey('c19-writing-1','history');
  attempt.estimate!.model='gpt-6-astra';
  const first=syntheticAdvisedEstimate(),second=syntheticAdvisedEstimate();
  second.advice!.priorities[0]='Extend the paragraph about the drill with a consequence of sharing it.';
  second.tasks[0].advice!.structure='Put the request for a repair in the first paragraph and the Thursday deadline in the second.';
  let result=first;
  await page.route('**/api/*/writing-content',route=>route.fulfill({json:syntheticWriting()}));
  await page.route('**/api/*/examples',route=>{exampleRequests++;return route.fulfill(failExamples?{status:503,json:{error:'Synthetic unavailable'}}:{json:syntheticExamples()});});
  await page.route('**/api/*/estimate*',route=>{
   if(route.request().method()==='POST'){
    estimateCreates++;polls=0;
    const {texts}=route.request().postDataJSON();
    expect(texts?.[1]===attempt.texts[1]&&texts?.[2]===attempt.texts[2]).toBe(true);
    return route.fulfill(failEstimate?{status:502,json:{error:'Band estimation is unavailable. Please try again later.'}}:{status:202,json:{jobId:'a'.repeat(32)}});
   }
   polls++;
   if(estimateCreates===1){
    if(polls===1)return route.fulfill({json:{status:'queued',elapsedSeconds:3}});
    if(polls<=3)return route.fulfill({json:{status:'running',elapsedSeconds:polls===2?6:666}});
    return route.fulfill({json:{status:'done',elapsedSeconds:669,result}});
   }
   return route.fulfill({json:polls===1?{status:'running',elapsedSeconds:3}:{status:'done',elapsedSeconds:6,result}});
  });
  if(live){
   await context.request.post(`${base}/api/login`,{form:{password},maxRedirects:0});await page.goto(base);
  }else{
   await page.goto(`${base}/login`);await page.getByLabel('Password').fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();
  }
  await expect(page.locator('.writing-card')).toHaveCount(8);
  const advice=page.locator('.writing-advice'),missing=page.locator('.writing-advice-missing');
  async function checkAdvice(task:1|2){
   const assessment=result.tasks[task-1],expected=assessment.advice!,overall=result.advice!;
   await expect(page.locator('.writing-band-summary strong')).toHaveText(['6.0','6.5']);
   await expect(page.locator('.writing-criteria dt strong')).toHaveText(Object.values(assessment.criteria).map(n=>n.toFixed(1)));
   await expect(page.locator('.writing-criteria dd')).toHaveText(Object.values(assessment.reasons));
   await expect(missing).toHaveCount(0);
   await expect(advice).toBeVisible();
   await expect(advice.locator('.writing-weakness')).toHaveCount(4);
   for(const {quote,issue} of Object.values(expected.weaknesses)){
    await expect(advice.locator('.writing-weakness').filter({hasText:quote})).toContainText(issue);
   }
   await expect(advice.locator('.writing-rewrite')).toHaveCount(expected.rewrites.length);
   for(const {original,improved,why} of expected.rewrites){
    const revision=advice.locator('.writing-rewrite').filter({hasText:original});
    await expect(revision).toContainText(improved);await expect(revision).toContainText(why);
   }
   await expect(advice.locator('.writing-vocabulary li')).toHaveCount(expected.vocabulary.length);
   for(const {original,improved} of expected.vocabulary)await expect(advice.locator('.writing-vocabulary li').filter({hasText:original})).toContainText(improved);
   await expect(advice.locator('.writing-structure')).toContainText(expected.structure);
   await expect(advice.locator('.writing-next-steps li')).toContainText(expected.nextSteps);
   await expect(advice.locator('.writing-priorities li')).toHaveCount(3);
   await expect(advice.locator('.writing-priorities li')).toContainText(overall.priorities);
   await expect(advice.locator('.writing-band-gap')).toContainText(overall.band7Gap);
  }
  async function checkHistoryAndRecords(){
   await expect(page.getByRole('columnheader',{name:'Estimated band',exact:true})).toBeVisible();
   await expect(page.locator('tbody tr')).toContainText('6.5');
   await page.getByRole('button',{name:'View',exact:true}).click();await checkAdvice(1);
   await page.goto(`${base}/records`);await expect(page.locator('.record-chip')).toContainText('Estimated Band 6.5');
   await page.getByRole('link',{name:'View details',exact:true}).click();await expect(page.locator('.writing-overall-band')).toHaveText('6.5');
   await checkAdvice(1);
  }
  // A previous-model estimate with advice opens from both lists without rescoring.
  const advised={...attempt,estimate:{...first,model:'gpt-6-astra'}};
  await page.evaluate(({key,advised})=>localStorage.setItem(key,JSON.stringify([advised])),{key,advised});
  await page.goto(`${base}/c19-writing-1?history=1`);await checkHistoryAndRecords();
  await page.getByRole('tab',{name:'Task 2',exact:true}).click();await checkAdvice(2);
  expect(estimateCreates).toBe(0);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0].estimate,key)).toEqual(advised.estimate);
  // The earliest saved estimates have bands and criteria but no advice.
  await page.evaluate(({key,attempt})=>localStorage.setItem(key,JSON.stringify([attempt])),{key,attempt});
  await page.goto(`${base}/c19-writing-1?attempt=${attempt.id}`);
  await expect(page.locator('#writing-review-task > h2')).toBeVisible();
  await expect(page.locator('.writing-overall-band')).toHaveText('6.5');
  await expect(missing).toContainText(/re-estimate/i);await expect(page.locator('.writing-criteria')).toContainText('Task Achievement');
  await expect(page.locator('.writing-note-number')).toHaveText(['01','02','03','04','05']);
  await expect(page.locator('.writing-key-phrases li')).toHaveCount(6);expect(estimateCreates).toBe(0);
  await page.getByRole('tab',{name:'Task 2',exact:true}).click();await expect(page.getByLabel('Task 2 saved response')).toContainText(attempt.texts[2]);await expect(page.locator('.writing-criteria')).toContainText('Task Response');
  await page.keyboard.press('Home');await expect(page.getByRole('tab',{name:'Task 1',exact:true})).toHaveAttribute('aria-selected','true');
  // Preserve annotation editing in the shared review component.
  const prompt=page.locator('[data-anchor="t1-prompt-0"]');await prompt.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);getSelection()!.removeAllRanges();getSelection()!.addRange(range);});await prompt.dispatchEvent('mouseup');await page.getByRole('button',{name:'Notes',exact:true}).click();await page.getByLabel('Note',{exact:true}).fill('Synthetic review note');await page.getByRole('button',{name:'Save note'}).click();
  await expect(page.locator('mark.has-note')).toHaveCount(1);
  const feedbackHeight=Math.ceil((await page.locator('.writing-feedback').boundingBox())!.height);
  await page.setViewportSize({width:1440,height:feedbackHeight+250});
  await page.locator('.writing-feedback').screenshot({path:join(process.cwd(),'screenshot-writing-band7.png')});
  // Old estimates are upgraded only on request. All source fragments below are synthetic.
  await page.getByRole('button',{name:'Re-estimate',exact:true}).click();await expect(page.locator('.writing-estimate-loading')).toBeVisible();
  const loading=page.locator('.writing-estimate-loading');
  await expect(loading).toContainText('Waiting in the scoring queue');
  await expect(loading).toContainText('This can take several minutes');
  // Advance beyond the old six-minute deadline while the synthetic job is running.
  await page.clock.fastForward(11*60*1000);
  await expect(loading).toContainText(/6[6-9]\d+s/);
  await expect(page.locator('.writing-band-panel [role=alert]')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});expect(estimateCreates).toBe(1);
  await checkAdvice(1);
  for(const scheme of ['White on Black','Yellow on Black','Black on White']){await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel(scheme,{exact:true}).check();await page.keyboard.press('Escape');await expect(page.locator('.writing-example')).toBeVisible();await expect(advice).toBeVisible();}
  await page.setViewportSize({width:1440,height:Math.ceil((await advice.boundingBox())!.height)+250});
  await advice.screenshot({path:join(process.cwd(),'screenshot-writing-advice.png')});
  await page.setViewportSize({width:390,height:844});await expect(page.locator('.writing-example-row').first()).toHaveCSS('grid-template-columns',/^[\d.]+px$/);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole('tab',{name:'Task 2',exact:true}).click();await checkAdvice(2);
  expect(await advice.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'History',exact:true}).click();await checkHistoryAndRecords();expect(estimateCreates).toBe(1);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!)[0].estimate.model,key)).toBe('gpt-6.3-astra');
  // Re-estimation replaces the advice while preserving annotations written during polling and other attempts.
  result=second;
  await page.getByRole('button',{name:'Re-estimate',exact:true}).click();await expect(page.getByRole('status')).toContainText('Estimating your band...');
  await page.evaluate(({key,attempt})=>{const history=JSON.parse(localStorage.getItem(key)!);history[0].annotations[0].note='Updated while scoring';history.push({...attempt,id:'other-attempt'});localStorage.setItem(key,JSON.stringify(history));},{key,attempt});
  await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});expect(estimateCreates).toBe(2);
  await checkAdvice(1);await expect(advice).not.toContainText(first.advice!.priorities[0]);
  const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),key);expect(stored.length).toBe(2);expect(stored[0].annotations[0].note).toBe('Updated while scoring');
  expect(stored[0].estimate).toEqual(second);
  // A damaged quotation in local storage hides only the affected task's advice.
  await page.evaluate(key=>{const h=JSON.parse(localStorage.getItem(key)!);h[0].estimate.tasks[0].advice.weaknesses.task.quote='Not in this response.';localStorage.setItem(key,JSON.stringify(h));},key);
  await page.reload();await expect(missing).toContainText(/re-estimate/i);await expect(page.locator('.writing-overall-band')).toHaveText('6.5');
  await expect(page.locator('.writing-criteria dt')).toHaveCount(4);await expect(advice.locator('.writing-rewrite')).toHaveCount(0);
  await page.getByRole('tab',{name:'Task 2',exact:true}).click();await checkAdvice(2);
  // Manual estimates for legacy attempts, examples retry and estimation failure/retry.
  await page.evaluate(key=>{const h=JSON.parse(localStorage.getItem(key)!);delete h[0].estimate;localStorage.setItem(key,JSON.stringify(h));},key);failExamples=true;
  await page.reload();await expect(page.getByRole('button',{name:'Estimate my band',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Retry examples'})).toBeVisible();expect(estimateCreates).toBe(2);
  failExamples=false;await page.getByRole('button',{name:'Retry examples'}).click();await expect(page.locator('.writing-note-number')).toHaveCount(5);
  failEstimate=true;await page.getByRole('button',{name:'Estimate my band',exact:true}).click();await expect(page.locator('.writing-band-panel')).toContainText('Band estimation is unavailable');failEstimate=false;await page.locator('.writing-band-panel').getByRole('button',{name:'Try again',exact:true}).click();await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});
  // No examples requests on library, information page or a resumed draft.
  const before=exampleRequests;await page.goto(base);await page.goto(`${base}/c19-writing-1/info`);
  await page.evaluate(texts=>{const now=Date.now();localStorage.setItem('ielts-mock:writing-progress:c19-writing-1',JSON.stringify({id:'dummy-draft',startedAt:now,deadline:now+3600000,currentTask:1,texts,annotations:[]}));},attempt.texts);
  await page.goto(`${base}/c19-writing-1`);await expect(page.getByLabel('Task 1 response')).toBeVisible();await expect(page.locator('.writing-example')).toHaveCount(0);expect(exampleRequests).toBe(before);
  const beforeSubmit=estimateCreates;await page.getByRole('button',{name:'Finish test',exact:true}).click();await page.getByRole('button',{name:'Confirm submission'}).click();await expect(page.getByRole('heading',{name:'Writing submitted',exact:true})).toBeVisible();await expect(page.locator('.writing-estimate-loading')).toBeVisible();
  await expect(page.getByRole('button',{name:'Re-estimate',exact:true})).toBeVisible({timeout:15000});expect(estimateCreates).toBe(beforeSubmit+1);
  await checkAdvice(1);
  expect(errors).toEqual([]);console.log('PASS: legacy bands, both tasks and overall advice, re-estimate replacement, automatic/manual/retry scoring, polling/storage, annotations, History/Records, examples, contrast themes, mobile, draft isolation and dummy screenshots.');
 }finally{await browser.close();server?.kill('SIGTERM');await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
