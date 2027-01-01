import { expect, type Page } from '@playwright/test';

export async function startFromInformation(page: Page) {
  await expect(page.getByRole('heading', { name: 'Before you begin' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveCount(0);
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Before you begin' })).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
  const id = new URL(page.url()).pathname.split('/')[1];
  const key = id.includes('writing') ? `ielts-mock:writing-progress:${id}` : `ielts-mock:${id}:draft`;
  const previous = await page.evaluate(key => localStorage.getItem(key), key);
  await page.getByRole('button', { name: 'Start test', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText(/^(60:00|59:5[89])$/);
  const draft = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
  expect(draft.id).not.toBe(previous ? JSON.parse(previous).id : null);
  expect(draft.deadline).toBeGreaterThan(Date.now());
  expect(draft.startedAt).toBeGreaterThan(0);
  expect(draft.deadline - draft.startedAt).toBe(3600000);
  if (id.includes('writing')) expect(draft.texts).toEqual({1: '', 2: ''});
  else expect(draft.answers).toEqual(Array(40).fill(''));
  expect(draft.annotations || []).toEqual([]);
}

export async function checkLibraryInformation(page: Page, base: string, ids: readonly string[], cardClass: string) {
  for (const id of ids) {
    await page.goto(base);
    const before = await page.evaluate(() => JSON.stringify(localStorage));
    await page.locator(`${cardClass} a[href="/${id}/info"]`).click();
    await expect(page).toHaveURL(`${base}/${id}/info`);
    await expect(page.getByText('INFORMATION FOR YOUR PRACTICE', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Before you begin' })).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
    expect(await page.locator('body').innerText()).not.toMatch(/[\u2E80-\u9FFF\uF900-\uFAFF\u{20000}-\u{323AF}]/u);
    if (id === 'c19-1') await page.screenshot({ path: 'screenshot-start-info.png' });
  }
  await page.goto(base);
}
