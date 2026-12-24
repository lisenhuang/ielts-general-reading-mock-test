import { chromium, expect, type Locator } from '@playwright/test';
import { BUILT_IN_TESTS } from '../lib/tests';
import { mkdir } from 'node:fs/promises';

async function main() {
  const baseURL = process.env.CHECK_BASE_URL;
  if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) throw new Error('Set CHECK_BASE_URL to an explicitly chosen loopback server URL.');
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const guest = await context.newPage();
  await guest.goto(`${baseURL}/private/deep-link?test=1`);
  await expect(guest).toHaveURL(/\/login\?next=/);
  await expect(guest.getByLabel('Password')).toBeVisible();
  await expect(guest.locator('.test-card')).toHaveCount(0);
  expect((await context.request.get(`${baseURL}/api/private`)).status()).toBe(401);
  await guest.getByLabel('Password').fill('incorrect-dummy-password');
  await guest.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(guest.locator('#login-error')).toHaveText('Login failed. Please try again.');
  await guest.close();
  const password = process.env.CHECK_SITE_PASSWORD;
  if (!password) throw new Error('Set CHECK_SITE_PASSWORD to the password configured on the loopback test server.');
  const login = await context.request.post(`${baseURL}/api/login`, { form: { password }, maxRedirects: 0 });
  expect(login.status()).toBe(303);
  expect(new URL(login.headers().location, baseURL).href).toBe(`${baseURL}/`);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors: string[] = [], requests: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if ((req.method() !== 'GET' && new URL(req.url()).pathname !== '/api/logout') || !req.url().startsWith(baseURL)) requests.push(`${req.method()} ${req.url()}`); });
  const noLoader = async () => {
    expect(await page.locator('body').innerText()).not.toMatch(/json|loader|load your own|advanced/i);
    await expect(page.locator('input[type=file]')).toHaveCount(0);
  };
  const jump = async (n: number) => { await page.getByRole('tab',{name:`Part ${n<=14?1:n<=27?2:3}`}).click(); await page.getByRole('button',{name:new RegExp(`^Question ${n},`)}).click(); };
  const selectText = async (locator: Locator) => {
    await locator.scrollIntoViewIfNeeded();
    await locator.evaluate(el => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const node = walker.nextNode()!;
      const range = document.createRange(); range.setStart(node, 0); range.setEnd(node, Math.min(12, node.textContent!.length));
      window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range);
    });
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString().length)).toBeGreaterThan(0);
    // Dispatch the context-menu event without disturbing the selection.
    await locator.dispatchEvent('contextmenu', { clientX: 300, clientY: 250 });
    await expect(page.getByRole('toolbar', { name: 'Selected text tools' })).toBeVisible();
  };
  const close = async () => page.getByRole('button', { name: 'Close dialog' }).click();
  await mkdir('.checks', { recursive: true });
    await page.goto(baseURL);
    await expect(page.locator('.test-card')).toHaveCount(2); await noLoader();
    await page.screenshot({ path: '.checks/home-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'Start', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Instructions to candidates' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('ielts-mock:progress:practice-1'))).toBe(null);
    await expect(page.getByRole('timer')).toContainText('60:00'); await noLoader();
    await page.screenshot({ path: '.checks/information-desktop.png' });
    await page.getByRole('button', { name: 'Start test', exact: true }).click();
    await expect(page.locator('.passage-text')).toContainText('Harbour Community Centre');
    await expect(page.getByRole('timer')).toContainText(/60:00|59:5\d/);
    expect(await page.locator('.passage-text').evaluate(el => getComputedStyle(el).fontSize)).toBe('20px');
    await expect(page.getByRole('button', { name: 'Previous question' })).toBeDisabled();
    await page.locator('#question-1').getByRole('radio', { name: 'FALSE', exact: true }).check();
    await page.locator('.review-control').getByRole('checkbox').check();
    await expect(page.locator('.question-nav button').first()).toHaveClass(/answered current flagged/);
    expect(await page.locator('.question-nav button').first().evaluate(el => getComputedStyle(el).borderRadius)).toBe('50%');
    await page.locator('#question-2').getByRole('radio', { name: 'FALSE', exact: true }).check();
    await jump(5); await page.getByLabel('Answer for question 5', { exact: true }).fill(' address ');
    await jump(9); await page.getByLabel('Question 9, C', { exact: true }).check();
    await expect(page.locator('.matching-table thead')).toContainText('ABC');
    await jump(12); await page.locator('#question-12').getByRole('radio').nth(1).check();
    await jump(14); await page.getByLabel('Answer for question 14', { exact: true }).fill('14:35');
    await page.getByRole('button', { name: 'Next question' }).click();
    await expect(page.getByRole('tab', { name: /Part 2/ })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Previous question' }).click();
    await expect(page.locator('.question-nav button').nth(13)).toHaveAttribute('aria-current', 'step');
    await jump(32); await page.locator('#question-32').getByRole('radio', { name: 'YES', exact: true }).check();
    await page.locator('#question-32').getByRole('button', { name: 'Clear answer' }).click();
    await expect(page.getByRole('button',{name:/^Question 32,/})).not.toHaveClass(/answered/);
    await page.locator('#question-32').getByRole('radio', { name: 'YES', exact: true }).check();
    await jump(40); await expect(page.getByRole('button', { name: 'Next question' })).toBeDisabled();
    await jump(1);
    // Both reading panes scroll independently without moving the pinned navigation.
    const navY = (await page.locator('.test-navigation').boundingBox())!.y;
    const questionScroll = await page.locator('.questions-pane').evaluate(el => el.scrollTop);
    await page.locator('.passage-pane').evaluate(el => { el.scrollTop = 200; });
    expect(await page.locator('.questions-pane').evaluate(el => el.scrollTop)).toBe(questionScroll);
    expect((await page.locator('.test-navigation').boundingBox())!.y).toBe(navY);
    await selectText(page.locator('.passage-text [data-annotation-target]'));
    await page.getByRole('button', { name: 'Highlight', exact: true }).click();
    await expect(page.locator('.passage-text mark')).toHaveCount(1);
    await page.locator('.passage-text mark').click();
    await page.getByRole('button', { name: 'Notes', exact: true }).click();
    await page.getByLabel('Your note for the selected text').fill('Check this passage');
    await page.getByRole('button', { name: 'Save note' }).click();
    await expect(page.locator('.passage-notes')).toContainText('Check this passage');
    await selectText(page.locator('#question-1 [data-annotation-target]').first());
    await page.getByRole('button', { name: 'Highlight', exact: true }).click();
    await expect(page.locator('#question-1 mark')).toHaveCount(1);
    await page.locator('#question-1 mark').click(); await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(page.locator('#question-1 mark')).toHaveCount(0);
    // Native copy/paste is not blocked by annotation handling.
    await page.locator('.passage-text').evaluate(el => {
      const r = document.createRange(); r.selectNodeContents(el.querySelector('mark')!);
      window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(r);
    });
    await page.keyboard.press('Control+c');
    await jump(6); await page.getByLabel('Answer for question 6', { exact: true }).focus(); await page.keyboard.press('Control+v');
    await expect(page.getByLabel('Answer for question 6', { exact: true })).not.toHaveValue('');
    await page.getByLabel('Answer for question 6', { exact: true }).fill(''); await jump(1);
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    for (const [label, size] of [['Large', '23px'], ['Extra Large', '27px'], ['Regular', '20px']]) {
      await page.getByLabel(label, { exact: true }).check();
      expect(await page.locator('.passage-text').evaluate(el => getComputedStyle(el).fontSize)).toBe(size);
      expect(await page.locator('.question').first().evaluate(el => getComputedStyle(el).fontSize)).toBe(size);
    }
    for (const label of ['White on Black', 'Yellow on Black', 'Black on White']) {
      await page.getByLabel(label, { exact: true }).check(); await noLoader();
    }
    await page.screenshot({ path: '.checks/settings-desktop.png' }); await close();
    const separator = page.getByRole('separator'); await separator.focus(); await page.keyboard.press('ArrowLeft');
    await expect(separator).toHaveAttribute('aria-valuenow', '48');
    if (await page.getByRole('button', { name: 'Full screen', exact: true }).isEnabled()) {
      await page.getByRole('button', { name: 'Full screen', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Exit full screen', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Exit full screen', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Test hidden' })).toBeVisible(); await noLoader();
    await page.screenshot({ path: '.checks/hidden-desktop.png' });
    await page.getByRole('button', { name: 'Resume test', exact: true }).click();
    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Multiple choice');
    await expect(page.getByRole('dialog')).toContainText('copy passage text'); await noLoader(); await close();
    await page.screenshot({ path: '.checks/test-desktop.png' });
    const deadline = await page.evaluate(() => JSON.parse(localStorage.getItem('ielts-mock:progress:practice-1')!).deadline);
    await page.reload(); await page.getByRole('button', { name: 'Resume test' }).click();
    await expect(page.locator('#question-1').getByRole('radio', { name: 'FALSE', exact: true })).toBeChecked();
    await expect(page.locator('.review-control').getByRole('checkbox')).toBeChecked();
    await expect(page.locator('.passage-notes')).toContainText('Check this passage');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ielts-mock:progress:practice-1')!).deadline)).toBe(deadline);
    await page.locator('.passage-text mark').click(); await page.getByRole('button', { name: 'Clear all', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear all', exact: true }).click();
    await expect(page.locator('mark')).toHaveCount(0);
    await page.getByRole('button', { name: 'Submit test', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('33 unanswered questions'); await noLoader();
    await page.getByRole('button', { name: 'Keep working' }).click();
    await page.getByRole('button', { name: 'Submit test', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Submit test', exact: true }).click();
    await expect(page.getByRole('heading', { name: '6/40 correct' })).toBeVisible();
    await expect(page.locator('.result-number.wrong')).toHaveCount(34); await expect(page.locator('.revealed')).toHaveCount(0); await noLoader();
    await page.screenshot({ path: '.checks/results-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
    await page.getByRole('button', { name: 'Keep answers hidden' }).click(); await expect(page.locator('.revealed')).toHaveCount(0);
    await page.getByRole('button', { name: 'Reveal answers', exact: true }).click();
    await page.getByRole('button', { name: 'Yes, reveal answers' }).click();
    await expect(page.locator('.review-workspace')).toBeVisible(); await expect(page.locator('.review-feedback').first()).toContainText('Explanation'); await noLoader();
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByRole('button', { name: 'Start test', exact: true }).click();
    await expect(page.locator('#question-1').getByRole('radio').first()).not.toBeChecked();
    // Exercise both warning thresholds, then live expiry while the test is hidden.
    for (const remaining of [599, 299]) {
      await page.evaluate(remaining => { const k = 'ielts-mock:progress:practice-1'; const p = JSON.parse(localStorage.getItem(k)!); p.deadline = Date.now() + remaining * 1000; localStorage.setItem(k, JSON.stringify(p)); }, remaining);
      await page.reload(); await page.getByRole('button', { name: 'Resume test' }).click();
      await expect(page.locator('.timer')).toHaveClass(/timer-warning.*timer-flash/);
      if (remaining === 299) await expect(page.locator('.timer')).toHaveClass(/timer-urgent/);
    }
    await page.evaluate(() => { const k = 'ielts-mock:progress:practice-1'; const p = JSON.parse(localStorage.getItem(k)!); p.startedAt = Date.now() - 3596000; p.deadline = Date.now() + 4000; localStorage.setItem(k, JSON.stringify(p)); });
    await page.reload(); await page.getByRole('button', { name: 'Resume test' }).click();
    await page.getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(page.getByRole('heading', { name: '0/40 correct' })).toBeVisible({ timeout: 8000 });
    await page.getByRole('button', { name: 'View history', exact: true }).click();
    await expect(page.locator('tbody tr')).toHaveCount(2); await expect(page.locator('.stats-row')).toContainText('-6'); await noLoader();
    await page.screenshot({ path: '.checks/history-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'Test library', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: '.checks/home-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Start', exact: true }).nth(1).click(); await page.getByRole('button', { name: 'Start test', exact: true }).click();
    await expect(page.locator('.passage-text')).toContainText('Fern Bay swimming pool');
    await expect(page.getByRole('timer')).not.toContainText('60:01');
    await expect(page.locator('.question-nav button').last()).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: '.checks/test-mobile.png' });
    await page.evaluate(() => { const k = 'ielts-mock:progress:practice-2'; const p = JSON.parse(localStorage.getItem(k)!); p.startedAt = Date.now() - 3600001; p.deadline = Date.now() - 1; localStorage.setItem(k, JSON.stringify(p)); });
    await page.reload(); await page.getByRole('button', { name: 'History', exact: true }).nth(1).click();
    await expect(page.locator('tbody tr')).toHaveCount(1);
    const storage = await page.evaluate(() => ({ a: JSON.parse(localStorage.getItem('ielts-mock:history:practice-1')!), b: JSON.parse(localStorage.getItem('ielts-mock:history:practice-2')!) }));
    expect(storage.a).toHaveLength(2); expect(storage.a[0].revealed).toBe(true); expect(storage.a[1].revealed).toBe(false); expect(storage.b[0].timeUsed).toBe(3600);
    // Legacy imported content must not become playable, including after a new attempt is refreshed.
    const recovery = await browser.newContext({ storageState: { cookies: await context.cookies(), origins: [] } });
    await recovery.addInitScript(content => {
      if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', 'yes');
      localStorage.setItem('ielts-mock:content:practice-1', JSON.stringify({ ...content, title: 'Retired import' }));
      localStorage.setItem('ielts-mock:progress:practice-1', '{invalid retired attempt');
      localStorage.setItem('ielts-mock:history:practice-2', '{invalid history');
    }, BUILT_IN_TESTS['practice-1']);
    const recoveryPage = await recovery.newPage(); recoveryPage.setDefaultTimeout(15000); recoveryPage.on('pageerror', e => errors.push(e.message));
    await recoveryPage.goto(baseURL);
    await expect(recoveryPage.locator('.storage-error')).toContainText('saved data could not be read');
    await recoveryPage.getByRole('button', { name: 'Dismiss storage warning' }).click();
    await recoveryPage.getByRole('button', { name: 'Start', exact: true }).first().click(); await recoveryPage.getByRole('button', { name: 'Start test', exact: true }).click();
    await expect(recoveryPage.locator('.passage-text')).toContainText('Harbour Community Centre');
    await recoveryPage.reload(); await recoveryPage.getByRole('button', { name: 'Resume test' }).click();
    await expect(recoveryPage.locator('.passage-text')).toContainText('Harbour Community Centre');
    await recovery.close();
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(page).toHaveURL(`${baseURL}/login`);
    await page.goto(baseURL);
    await expect(page.getByLabel('Password')).toBeVisible();
    expect(errors).toEqual([]); expect(requests).toEqual([]);
    console.log('Browser checks passed: two built-in tests only; no loader UI; information/start; all six question types; navigation/review; independent scrolling; annotations/notes/clear; copy/paste; settings 20/23/27px; fullscreen; hide/help; autosave/resume; 10/5-minute warnings; live and reload expiry; scoring/reveal/history; mobile overflow; legacy recovery; no browser errors or upload requests.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
