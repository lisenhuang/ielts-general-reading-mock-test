import { chromium, expect, request } from '@playwright/test';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { syntheticContent } from './structured-fixture';
async function main() {
  await mkdir('.checks', { recursive: true });
  const dir = await mkdtemp(join(process.cwd(), '.checks/structured-'));
  await writeFile(join(dir,'content.json'), JSON.stringify(syntheticContent()));
  await writeFile(join(dir,'scoring.json'), JSON.stringify({ answers: Array.from({length:40}, () => ({ accepted: ['TRUE','A','alpha'], explanation: 'Synthetic explanation only.' })) }));
  const socket = createServer(); await new Promise<void>(r => socket.listen(0,'127.0.0.1',r));
  const port = (socket.address() as {port:number}).port; await new Promise<void>(r => socket.close(()=>r()));
  const base = `http://127.0.0.1:${port}`, password = 'dummy-browser-password';
  const server = spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,C19_CONTENT_FILE:join(dir,'content.json'),C19_SCORING_FILE:join(dir,'scoring.json'),PRIVATE_CONTENT_DIR:dir,SITE_PASSWORD:password,SESSION_SECRET:'dummy-browser-session-secret'},stdio:'ignore'});
  const browser = await chromium.launch({headless:true,args:['--no-sandbox']});
  try {
    await expect.poll(async()=>{try{return (await fetch(`${base}/login`)).status;}catch{return 0;}},{timeout:30000}).toBe(200);
    const guest = await request.newContext();
    for (const route of ['content','score','reveal']) {
      const r = route === 'content' ? await guest.get(`${base}/api/c19-1/${route}`) : await guest.post(`${base}/api/c19-1/${route}`,{data:{answers:Array(40).fill('')}});
      expect(r.status()).toBe(401); expect(r.headers()['cache-control']).toBe('private, no-store'); expect(Object.keys(await r.json())).toEqual(['error']);
    }
    await guest.dispose();
    const context = await browser.newContext({viewport:{width:1440,height:1000}});
    const page = await context.newPage(), errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base); await expect(page).toHaveURL(/login/);
    await page.getByLabel('Password').fill(password); await page.getByRole('button',{name:'Log in',exact:true}).click();
    await expect(page.locator('.test-card')).toHaveCount(2);
    const api = await context.request.get(`${base}/api/c19-1/content`);
    expect(api.status()).toBe(200); expect(api.headers()['cache-control']).toBe('private, no-store');
    expect((await api.json()).sections.flatMap((s:any)=>s.groups.flatMap((g:any)=>g.questions))).toHaveLength(40);
    expect((await context.request.get(`${base}/api/private-pages/c19-test1/reading-01.jpg`)).status()).toBe(404);
    await page.locator('.c19-card').getByRole('link',{name:'Start'}).click();
    await expect(page.getByRole('heading',{name:'Before you begin'})).toBeVisible(); await expect(page.getByRole('timer')).toHaveText('60:00');
    await page.getByRole('button',{name:'Start test'}).click();
    await expect(page.locator('.c19-passage')).toBeVisible(); await expect(page.locator('img')).toHaveCount(0);
    await expect(page.locator('.question-nav button')).toHaveCount(14);
    await expect(page.getByLabel('Answer for question 15',{exact:true})).toHaveCount(0);
    await page.getByRole('radio',{name:'TRUE',exact:true}).check();
    await expect(page.locator('.question-nav button').first()).toHaveClass(/answered/);
    await page.getByLabel('Review question 1',{exact:true}).check(); await expect(page.locator('.question-nav button').first()).toHaveClass(/flagged/);
    await page.getByLabel('Answer for question 2',{exact:true}).selectOption('B');
    async function select(anchor:string,contextMenu=false) {
      await page.locator(`[data-anchor="${anchor}"]`).evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const sel=getSelection()!;sel.removeAllRanges();sel.addRange(range);});
      await page.locator(`[data-anchor="${anchor}"]`).dispatchEvent(contextMenu?'contextmenu':'mouseup');
      await expect(page.getByRole('toolbar',{name:'Selection tools'})).toBeVisible();
    }
    await select('p0-1'); await page.getByRole('button',{name:'Highlight',exact:true}).click(); await expect(page.locator('.c19-passage mark')).toHaveCount(1);
    await select('q1',true); await page.getByRole('button',{name:'Notes',exact:true}).click();
    await page.getByLabel('Note',{exact:true}).fill('Dummy note'); await page.getByRole('button',{name:'Save note'}).click();
    await expect(page.locator('.passage-notes')).toContainText('Dummy note');
    await page.reload(); await expect(page.locator('.c19-passage mark')).toHaveCount(1); await expect(page.locator('.passage-notes')).toContainText('Dummy note');
    await page.getByRole('button',{name:'Edit note'}).click(); await page.getByLabel('Note',{exact:true}).fill('Edited dummy note'); await page.getByRole('button',{name:'Save note'}).click();
    await expect(page.locator('.passage-notes')).toContainText('Edited dummy note');
    await page.getByRole('button',{name:'Delete note'}).click(); await expect(page.locator('.passage-notes')).toHaveCount(0);
    await select('p0-1'); await page.getByRole('button',{name:'Clear',exact:true}).click(); await expect(page.locator('.c19-passage mark')).toHaveCount(0);
    await select('p0-2'); await page.getByRole('button',{name:'Highlight',exact:true}).click();
    await select('p0-3'); await page.getByRole('button',{name:'Clear all',exact:true}).click(); await expect(page.locator('.c19-passage mark')).toHaveCount(0);
    const navY = (await page.locator('.test-navigation').boundingBox())!.y;
    const scroll = await page.locator('.c19-answer-pane').evaluate(el=>el.scrollTop);
    await page.locator('.c19-passage').evaluate(el=>{el.scrollTop=300;});
    expect(await page.locator('.c19-answer-pane').evaluate(el=>el.scrollTop)).toBe(scroll); expect((await page.locator('.test-navigation').boundingBox())!.y).toBe(navY);
    await page.getByRole('tab',{name:'Part 2'}).click(); await expect(page.locator('.question-nav button')).toHaveCount(13); await expect(page.getByRole('radio',{name:'TRUE',exact:true})).toHaveCount(0);
    await page.getByLabel('Answer for question 15',{exact:true}).fill('alpha');
    await expect(page.locator('.structured-gap').first()).toContainText('15');
    await page.getByLabel('Answer for question 27',{exact:true}).fill('alpha');
    await page.getByRole('button',{name:'Next question',exact:true}).click(); await expect(page.getByRole('tab',{name:'Part 3'})).toHaveAttribute('aria-selected','true');
    await page.getByRole('button',{name:'Previous question',exact:true}).click(); await expect(page.getByRole('tab',{name:'Part 2'})).toHaveAttribute('aria-selected','true');
    await page.reload(); await expect(page.getByLabel('Answer for question 27',{exact:true})).toHaveValue('alpha');
    await page.getByRole('tab',{name:'Part 3'}).click(); await page.getByLabel('Answer for question 28',{exact:true}).selectOption('A');
    await page.getByRole('radiogroup',{name:'Answer for question 38',exact:true}).getByRole('radio').first().check();
    await page.getByRole('button',{name:'Settings',exact:true}).click(); await page.getByLabel('Extra Large',{exact:true}).check(); await page.getByLabel('Yellow on Black',{exact:true}).check(); await page.getByRole('button',{name:'Close dialog'}).click();
    expect(await page.locator('.c19-passage').evaluate(el=>getComputedStyle(el).color)).toBe('rgb(255, 255, 0)');
    expect(await page.locator('.c19-passage').evaluate(el=>getComputedStyle(el).fontSize)).toBe('27px');
    await page.getByRole('button',{name:'Help',exact:true}).click(); await expect(page.getByRole('dialog')).toContainText('Current task: mcq'); await page.getByRole('button',{name:'Close dialog'}).click();
    await page.getByRole('button',{name:'Hide',exact:true}).click(); await expect(page.getByRole('dialog')).toContainText('timer continues'); await page.getByRole('button',{name:'Resume',exact:true}).click();
    await page.getByRole('button',{name:'Full screen',exact:true}).click(); await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true); await page.getByRole('button',{name:'Exit full screen',exact:true}).click();
    await page.setViewportSize({width:390,height:844}); await page.getByRole('button',{name:'Questions',exact:true}).click(); await expect(page.locator('.c19-answer-pane')).toBeVisible(); await expect(page.locator('.c19-passage')).toBeHidden();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('button',{name:'Passage',exact:true}).click(); await expect(page.locator('.c19-passage')).toBeVisible();
    await page.screenshot({path:'.checks/c19-structured-mobile.png'});
    await page.setViewportSize({width:1440,height:1000});
    await page.getByRole('button',{name:'Settings',exact:true}).click(); await page.getByLabel('Regular',{exact:true}).check(); await page.getByLabel('Black on White',{exact:true}).check(); await page.getByRole('button',{name:'Close dialog'}).click();
    await page.getByRole('tab',{name:'Part 1'}).click();
    await select('p0-1'); await page.getByRole('button',{name:'Highlight',exact:true}).click();
    await page.locator('.c19-answer-pane').evaluate(el => { el.scrollTop = 100; });
    await page.screenshot({path:'/root/screenshot-c19-test1-structured.png'});
    await page.getByRole('button',{name:'Submit test',exact:true}).click(); await expect(page.getByRole('dialog')).toContainText('6 of 40'); await expect(page.getByRole('dialog')).toContainText('1 marked for review');
    await page.route('**/api/c19-1/score',route=>route.fulfill({status:503,json:{error:'Dummy failure'}}),{times:1});
    await page.getByRole('button',{name:'Confirm submission'}).click(); await expect(page.locator('.c19-notice[role=alert]')).toContainText('Please retry');
    expect(await page.evaluate(()=>localStorage.getItem('ielts-mock:c19-1:draft'))).not.toBeNull();
    await page.getByRole('button',{name:'Submit test',exact:true}).click(); await page.getByRole('button',{name:'Confirm submission'}).click();
    await expect(page.getByRole('heading',{name:'5/40',exact:true})).toBeVisible(); await expect(page.locator('.c19-wrong')).toHaveCount(35);
    expect(await page.locator('.c19-wrong').first().evaluate(el=>getComputedStyle(el).color)).toBe('rgb(183, 25, 25)');
    await expect(page.locator('.c19-explanation')).toHaveCount(0);
    await page.getByRole('button',{name:'Reveal answers',exact:true}).click(); await expect(page.locator('.c19-explanation')).toHaveCount(0); await page.getByRole('button',{name:'Confirm reveal'}).click(); await expect(page.locator('.c19-explanation')).toHaveCount(40);
    await expect(page.locator('.c19-explanation').first()).toContainText('Why: Synthetic explanation');
    await page.getByRole('button',{name:'History',exact:true}).click(); await expect(page.locator('tbody tr')).toHaveCount(1);
    await page.getByRole('button',{name:'Retake',exact:true}).click(); await page.getByRole('button',{name:'Start test'}).click(); await expect(page.locator('mark')).toHaveCount(0);
    async function deadline(ms:number) { await page.evaluate(ms=>{const key='ielts-mock:c19-1:draft';const d=JSON.parse(localStorage.getItem(key)!);d.deadline=Date.now()+ms;localStorage.setItem(key,JSON.stringify(d));},ms);await page.reload(); }
    await deadline(599000); await expect(page.getByRole('status')).toContainText('10 minutes'); await expect(page.getByRole('timer')).toHaveClass(/timer-flash/);
    await deadline(299000); await expect(page.getByRole('status')).toContainText('5 minutes'); await expect(page.getByRole('timer')).toHaveClass(/timer-urgent/);
    await deadline(3000); await page.getByRole('button',{name:'Hide',exact:true}).click(); await expect(page.getByRole('heading',{name:'0/40',exact:true})).toBeVisible({timeout:8000});
    await page.getByRole('button',{name:'History',exact:true}).click(); await expect(page.locator('tbody tr')).toHaveCount(2); expect(errors).toEqual([]);
    // Exercise the existing independent practice player against the same isolated server.
    await page.goto(base); await page.locator('.test-card').first().getByRole('button',{name:'Start',exact:false}).click();
    await expect(page.locator('.exam-information')).toBeVisible();
    if (process.env.CHECK_ORIGINAL === '1') {
      const regression = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs','checks/browser-check.ts'], { env: { ...process.env, CHECK_BASE_URL: base, CHECK_SITE_PASSWORD: password }, stdio: 'inherit' });
      const code = await new Promise<number | null>(resolve => regression.once('exit', resolve));
      expect(code).toBe(0);
    }
    console.log('PASS: synthetic C19 browser coverage: auth/API, typed questions, parts, navigation, autosave, annotations, notes CRUD, settings, hide, help, full screen, mobile, scoring/retry/reveal/history, timer warnings and auto-submit. Original practice info opens.');
  } finally {await browser.close();server.kill('SIGTERM');await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once('exit',()=>r());});await rm(dir,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
