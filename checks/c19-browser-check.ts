import { chromium, expect, request } from '@playwright/test';
import { mkdir, stat, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';

async function main() {
// Always own the server and fixture directory. Never use live credentials or private files.
await mkdir('.checks', { recursive: true });
const dir = await mkdtemp(join(process.cwd(), '.checks/c19-browser-'));
const pages = join(dir, 'c19-test1', 'pages');
await mkdir(pages, { recursive: true });
await writeFile(join(dir, 'c19-test1', 'scoring.json'), JSON.stringify({ answers: Array.from({ length: 40 }, () => ({ accepted: ['alpha', 'bravo'], explanation: 'Dummy explanation only.' })) }));
const socket = createServer();
await new Promise<void>(resolve => socket.listen(0, '127.0.0.1', resolve));
const port = (socket.address() as { port: number }).port;
await new Promise<void>(resolve => socket.close(() => resolve()));
const base = `http://127.0.0.1:${port}`;
const password = 'dummy-browser-password';
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
  env: { ...process.env, PRIVATE_CONTENT_DIR: dir, C19_SCORING_FILE: join(dir, 'c19-test1', 'scoring.json'), SITE_PASSWORD: password, SESSION_SECRET: 'dummy-browser-session-secret' }, stdio: 'ignore',
});
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] }).catch(async error => {
  server.kill('SIGTERM');
  await rm(dir, { recursive: true, force: true });
  throw error;
});
try {
  const placeholder = await browser.newPage();
  await placeholder.setContent('<main style="height:1800px;background:#eee">DUMMY PAGE — no book content</main>');
  const jpeg = await placeholder.screenshot({ type: 'jpeg', fullPage: true });
  await placeholder.close();
  for (let i = 1; i <= 13; i++) await writeFile(join(pages, `reading-${String(i).padStart(2, '0')}.jpg`), jpeg);
  await expect.poll(async () => { try { return (await fetch(`${base}/login`)).status; } catch { return 0; } }, { timeout: 30000 }).toBe(200);
  const guest = await request.newContext();
  for (const route of ['score', 'reveal']) {
    const response = await guest.post(`${base}/api/c19-1/${route}`, { data: { answers: Array(40).fill('') } });
    expect(response.status()).toBe(401);
    expect(response.headers()['cache-control']).toBe('private, no-store');
  }
  await guest.dispose();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const auth = await context.request.post(`${base}/api/login`, { form: { password }, maxRedirects: 0 });
  expect(auth.status()).toBe(303);
  const page = await context.newPage();
  const errors: string[] = [];
  const mutations: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (r.method() !== 'GET') mutations.push(new URL(r.url()).pathname); });
  await mkdir('.checks', { recursive: true });
  await page.goto(base);
  await expect(page.locator('.c19-card')).toBeVisible();
  await expect(page.locator('.test-card')).toHaveCount(2);
  expect(await page.locator('body').innerText()).not.toMatch(/json/i);
  await page.screenshot({ path: '.checks/c19-list.png' });
  await page.locator('.c19-card').getByRole('link', { name: 'Start' }).click();
  await expect(page.getByRole('heading', { name: 'Before you begin' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText('60:00');
  await expect(page.locator('img')).toHaveCount(0);
  await page.screenshot({ path: '.checks/c19-info.png' });
  await expect(page.getByRole('button', { name: 'Start test' })).toBeInViewport();
  await page.getByRole('button', { name: 'Start test' }).click();
  await expect(page.locator('.c19-image-scroll img')).toBeVisible();
  await expect.poll(() => page.locator('.c19-image-scroll img').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel('Answer for question 1', { exact: true }).fill(' ALPHA! ');
  await page.getByLabel('Answer for question 2', { exact: true }).fill('charlie');
  await page.getByLabel('Review question 1', { exact: true }).check();
  await page.getByRole('tab', { name: 'Section 2' }).click();
  await expect(page.getByLabel('Answer for question 15', { exact: true })).toBeFocused();
  await expect(page.locator('.c19-page-tools')).toContainText('Page 5/13');
  const navY = (await page.locator('.test-navigation').boundingBox())!.y;
  const answerScroll = await page.locator('.c19-answer-pane').evaluate(el => el.scrollTop);
  await page.locator('.c19-image-scroll').evaluate(el => { el.scrollTop = 200; });
  expect(await page.locator('.c19-answer-pane').evaluate(el => el.scrollTop)).toBe(answerScroll);
  expect((await page.locator('.test-navigation').boundingBox())!.y).toBe(navY);
  await page.reload();
  await expect(page.locator('.c19-page-tools')).toContainText('Page 5/13');
  await expect(page.getByLabel('Answer for question 1', { exact: true })).toHaveValue(' ALPHA! ');
  await expect(page.getByLabel('Review question 1', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Extra Large', { exact: true }).check();
  await page.getByLabel('Yellow on Black', { exact: true }).check();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  expect(await page.locator('.c19-answer-pane').evaluate(el => getComputedStyle(el).color)).toBe('rgb(255, 255, 0)');
  expect(await page.getByLabel('Answer for question 1', { exact: true }).evaluate(el => getComputedStyle(el).fontSize)).toBe('27px');
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('word limits');
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await page.getByRole('button', { name: 'Exit full screen', exact: true }).click();
  await page.getByRole('tab', { name: 'Section 3' }).click();
  await expect(page.locator('.c19-page-tools')).toContainText('Page 9/13');
  await expect(page.getByLabel('Answer for question 28', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Previous question', exact: true }).click();
  await expect(page.getByLabel('Answer for question 27', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Next question', exact: true }).click();
  await expect(page.getByLabel('Answer for question 28', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('.c19-page-tools')).toContainText('Page 10/13');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(page.locator('.c19-page-tools')).toContainText('125%');
  await page.getByRole('button', { name: 'Fit', exact: true }).click();
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Answer inputs', exact: true }).click();
  await expect(page.locator('.c19-answer-pane')).toBeVisible();
  await expect(page.locator('.c19-page-pane')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Reading pages', exact: true }).click();
  await expect(page.locator('.c19-page-pane')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Submit test', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('2 of 40');
  // One failed submission leaves the draft and history untouched; retry saves once.
  await page.route('**/api/c19-1/score', route => route.fulfill({ status: 503, json: { error: 'Dummy unavailable' } }), { times: 1 });
  await page.getByRole('button', { name: 'Confirm submission' }).click();
  await expect(page.locator('.c19-notice[role=alert]')).toContainText('Please retry');
  expect(await page.evaluate(() => localStorage.getItem('ielts-mock:c19-1:draft'))).not.toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('ielts-mock:c19-1:history'))).toBeNull();
  await page.getByRole('button', { name: 'Submit test', exact: true }).click();
  const scoringResponse = page.waitForResponse(r => r.url().endsWith('/api/c19-1/score'));
  await page.getByRole('button', { name: 'Confirm submission' }).click();
  const scored = await scoringResponse;
  expect(Object.keys(await scored.json()).sort()).toEqual(['correct', 'score']);
  await expect(page.getByRole('heading', { name: '1/40', exact: true })).toBeVisible();
  await expect(page.locator('.c19-correct')).toHaveCount(1);
  await expect(page.locator('.c19-wrong')).toHaveCount(39);
  expect(await page.locator('.c19-wrong').first().evaluate(el => getComputedStyle(el).color)).toBe('rgb(183, 25, 25)');
  expect(await page.locator('body').innerText()).not.toContain('Correct:');
  expect(await page.locator('body').innerText()).not.toContain('Dummy explanation');
  expect(await page.evaluate(() => localStorage.getItem('ielts-mock:c19-1:draft'))).toBeNull();
  await page.reload();
  await expect(page.getByRole('heading', { name: '1/40', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
  expect(mutations.filter(p => p.endsWith('/reveal'))).toHaveLength(0);
  await page.route('**/api/c19-1/reveal', route => route.fulfill({ status: 503, json: { error: 'Dummy unavailable' } }), { times: 1 });
  await page.getByRole('button', { name: 'Confirm reveal' }).click();
  await expect(page.locator('.c19-notice[role=alert]')).toContainText('Please retry');
  await expect(page.getByRole('heading', { name: '1/40', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm reveal' }).click();
  await expect(page.locator('.c19-explanation')).toHaveCount(40);
  await expect(page.locator('.c19-result-list')).toContainText('Correct: alpha');
  await expect(page.locator('.c19-result-list')).toContainText('Why: Dummy explanation only.');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Retake', exact: true }).click();
  await page.getByRole('button', { name: 'Start test' }).click();
  await page.getByLabel('Answer for question 1', { exact: true }).fill('bravo');
  await page.getByLabel('Answer for question 2', { exact: true }).fill('alpha');
  // Advance only the browser draft deadline to exercise warnings and auto-submit.
  async function deadline(ms: number) {
    await page.evaluate(ms => { const name = 'ielts-mock:c19-1:draft'; const d = JSON.parse(localStorage.getItem(name)!); d.deadline = Date.now() + ms; localStorage.setItem(name, JSON.stringify(d)); }, ms);
    await page.reload();
  }
  await deadline(599000);
  await expect(page.getByRole('status')).toContainText('10 minutes remaining');
  await deadline(299000);
  await expect(page.getByRole('status')).toContainText('5 minutes remaining');
  await deadline(3000);
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(page.getByRole('heading', { name: '2/40', exact: true })).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.c19-wrong')).toHaveCount(38);
  expect(await page.locator('body').innerText()).not.toContain('Correct:');
  await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm reveal' }).click();
  await expect(page.locator('.c19-result-list')).toContainText('Correct: alpha');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('main')).toContainText('Improvement vs previous: +1');
  await page.goto(base);
  await expect(page.locator('.c19-card .card-stats')).toContainText('2/40');
  expect(mutations.every(p => ['/api/c19-1/score', '/api/c19-1/reveal'].includes(p))).toBe(true);
  expect(mutations.filter(p => p.endsWith('/score'))).toHaveLength(3);
  expect(errors).toEqual([]);
  for (const name of ['c19-info', 'c19-list']) {
    const file = await stat(`.checks/${name}.png`);
    expect(file.size).toBeGreaterThan(10000);
    console.log(`.checks/${name}.png: ${file.size} bytes, 1440×1000`);
  }
  console.log('C19 browser checks passed: screenshots, autosave, navigation, display settings, mobile, automatic scoring, confirmed reveal, failures/retries, warnings, auto-submit, history; dummy data only.');
} finally {
  await browser.close();
  server.kill('SIGTERM');
  await new Promise<void>(resolve => { if (server.exitCode !== null) resolve(); else server.once('exit', () => resolve()); });
  await rm(dir, { recursive: true, force: true });
}

}
main().catch(error => { console.error(error); process.exitCode = 1; });
