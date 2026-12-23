import { chromium, expect } from '@playwright/test';
import { mkdir, stat } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { spawnSync } from 'node:child_process';

async function main() {
loadEnvFile('.env');
const base = 'http://127.0.0.1:18893';
const password = process.env.SITE_PASSWORD;
if (!password) throw new Error('Missing site password configuration.');
// Secrets travel via stdin, never command-line arguments or output.
function curl(args: string[], input?: string) {
  const result = spawnSync('curl', ['--silent', '--show-error', '--max-time', '30', ...args], { input, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('HTTP verification request failed.');
  return result.stdout;
}
const guest = curl(['-o', '/dev/null', '-w', '%{http_code} %{redirect_url}', base]);
expect(guest).toMatch(/^307 .*\/login/);
expect(curl(['-o', '/dev/null', '-w', '%{http_code}', `${base}/api/private-pages/c19-test1/reading-01.jpg`])).toBe('401');
const login = curl(['-D', '-', '-o', '/dev/null', '--data-urlencode', 'password@-', `${base}/api/login`], password);
if (!login.includes('303')) throw new Error('Local login failed.');
const cookie = login.match(/^set-cookie:\s*([^;\r\n]+)/im)?.[1];
if (!cookie) throw new Error('Session was not issued.');
const config = `header = "Cookie: ${cookie}"\n`;
for (const path of ['/', '/api/private-pages/c19-test1/reading-01.jpg', '/api/private-pages/c19-test1/answer-key.jpg']) {
  const response = curl(['--config', '-', '-o', '/dev/null', '-w', '%{http_code} %{content_type}', `${base}${path}`], config);
  expect(response).toMatch(path === '/' ? /^200 text\/html/ : /^200 image\/jpeg/);
  console.log(`curl authenticated ${path}: ${response}`);
}
for (const site of ['https://wordlist.9l.nz', 'https://hanzi.9l.nz', 'https://9l.nz']) {
  expect(curl(['-o', '/dev/null', '-w', '%{http_code}', site])).toBe('200');
  console.log(`curl ${site}: 200`);
}
console.log('curl guest home: login redirect; guest image: 401');

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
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
  await page.getByLabel('Answer for question 1', { exact: true }).fill('dummy answer');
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
  await expect(page.getByLabel('Answer for question 1', { exact: true })).toHaveValue('dummy answer');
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
  await expect(page.getByRole('dialog')).toContainText('1 of 40');
  await page.getByRole('button', { name: 'Confirm submission' }).click();
  await expect(page.getByRole('heading', { name: 'Your answers are ready to check' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('ielts-mock:c19-1:draft'))).toBeNull();
  await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm reveal' }).click();
  await expect(page.locator('.c19-key-image')).toBeVisible();
  await expect(page.getByRole('heading', { name: '1/40 · self-check score' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Mark wrong', exact: true }).first().check();
  await expect(page.getByRole('heading', { name: '0/40 · self-check score' })).toBeVisible();
  await page.getByRole('button', { name: 'Save attempt', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Retake', exact: true }).click();
  await page.getByRole('button', { name: 'Set answer key', exact: true }).click();
  await page.getByLabel('Your 40-answer key').fill(Array(40).fill('dummy/sample').join('\n'));
  await page.getByRole('button', { name: 'Save answer key' }).click();
  await page.getByRole('button', { name: 'Start test' }).click();
  await page.getByLabel('Answer for question 1', { exact: true }).fill(' SAMPLE ');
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
  await expect(page.getByRole('heading', { name: '1/40', exact: true })).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.c19-wrong')).toHaveCount(39);
  expect(await page.locator('body').innerText()).not.toContain('Correct:');
  await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm reveal' }).click();
  await expect(page.locator('.c19-result-list')).toContainText('Correct: dummy/sample');
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('main')).toContainText('Improvement vs previous: +1');
  await page.goto(base);
  await expect(page.locator('.c19-card .card-stats')).toContainText('1/40');
  expect(mutations).toEqual([]);
  expect(errors).toEqual([]);
  for (const name of ['c19-info', 'c19-list']) {
    const file = await stat(`.checks/${name}.png`);
    expect(file.size).toBeGreaterThan(10000);
    console.log(`.checks/${name}.png: ${file.size} bytes, 1440×1000`);
  }
  console.log('C19 browser checks passed: screenshots, autosave, navigation, display settings, mobile, self-check, automatic scoring, warnings, auto-submit, history; no answer uploads.');
} finally { await browser.close(); }

}
main().catch(error => { console.error(error); process.exitCode = 1; });
