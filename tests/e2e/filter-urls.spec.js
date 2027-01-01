import { questionBank } from '../../src/data/questionBank.js';
import { resources } from '../../src/data/resources.js';
import { test, expect, seedProgress } from './fixtures.js';

test('question filters and search survive reload, history navigation and copied links', async ({ page, browser }) => {
  const cat = 'SQL & Data Wrangling';
  const practiced = questionBank.find((q) => q.category === cat && q.level === 'Entry / Mid');
  await seedProgress(page, { fde_practiced: { [practiced.id]: true } });
  await page.goto('#/labs/questions');
  await expect(page.locator('#qList')).toBeVisible();
  await page.evaluate(() => history.replaceState({ sentinel: 'keep', scrollY: 0 }, ''));
  const length = await page.evaluate(() => history.length);
  const idList = () => page.locator('.q-card').evaluateAll((cards) => cards.map((c) => c.dataset.qid));
  await page.getByRole('button', { name: cat, exact: true }).click();
  await page.getByRole('button', { name: 'Entry / Mid', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search questions' }).fill('sql');
  await page.getByRole('button', { name: 'Not practiced', exact: true }).click();
  const filtered = await idList();
  expect(filtered.length).toBeGreaterThan(0);
  expect(filtered).not.toContain(practiced.id);
  expect(await page.evaluate(() => history.length)).toBe(length);
  expect(await page.evaluate(() => history.state?.sentinel)).toBe('keep');
  const url = page.url();
  const params = new URLSearchParams(new URL(url).hash.split('?')[1]);
  expect(Object.fromEntries(params)).toEqual({ c: cat, level: 'Entry / Mid', search: 'sql', unpracticed: '1' });

  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search questions' })).toHaveValue('sql');
  await expect(page.getByRole('button', { name: 'Not practiced', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: cat, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Entry / Mid', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await idList()).toEqual(filtered);

  await page.goto('#/library');
  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'Search questions' })).toHaveValue('sql');
  expect(await idList()).toEqual(filtered);
  await page.goForward();
  await expect(page.locator('#libList')).toBeVisible();

  const copy = await browser.newPage();
  await seedProgress(copy, { fde_practiced: { [practiced.id]: true } });
  await copy.goto(url);
  expect(await copy.locator('.q-card').evaluateAll((cards) => cards.map((c) => c.dataset.qid))).toEqual(filtered);
  await copy.close();
});

test('Library skill, level, free and search filters survive a reload and copied link', async ({ page, browser }) => {
  await page.goto('#/library');
  const getCards = (p) => p.locator('#libList .lib-card h3').allTextContents();
  const all = await getCards(page);
  await page.getByRole('button', { name: 'Client & communication', exact: true }).click();
  await page.getByRole('button', { name: 'Core · job-ready', exact: true }).click();
  await page.getByRole('button', { name: 'Free only', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search the library' }).fill('Google Cloud');
  const filtered = await getCards(page);
  expect(filtered.length).toBeGreaterThan(0);
  expect(filtered.length).toBeLessThan(all.length);
  const url = page.url();
  const params = new URLSearchParams(new URL(url).hash.split('?')[1]);
  expect(Object.fromEntries(params)).toEqual({ t: 'diplomacy', level: 'Core', free: '1', search: 'Google Cloud' });
  await page.reload();
  expect(await getCards(page)).toEqual(filtered);
  await expect(page.getByRole('searchbox', { name: 'Search the library' })).toHaveValue('Google Cloud');
  await expect(page.getByRole('button', { name: 'Client & communication', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Core · job-ready', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Free only', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const copy = await browser.newPage();
  await copy.goto(url);
  expect(await getCards(copy)).toEqual(filtered);
  await copy.close();
});

test('unknown categorical filter values fall back to defaults and defaults remove URL params', async ({ page }) => {
  await page.goto('#/labs/questions?c=missing&level=missing&unpracticed=maybe&q=missing');
  await expect(page.locator('.q-card')).toHaveCount(questionBank.length);
  await page.getByRole('searchbox', { name: 'Search questions' }).fill('spark ? & + #');
  expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('search')).toBe('spark ? & + #');
  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search questions' })).toHaveValue('spark ? & + #');
  await page.getByRole('searchbox', { name: 'Search questions' }).fill('');
  expect(new URL(page.url()).hash).toBe('#/labs/questions');

  await page.goto('#/library?t=toString&level=missing&free=maybe');
  await expect(page.locator('#libList .lib-card')).toHaveCount(resources.length);
  await page.getByRole('button', { name: 'Free only', exact: true }).click();
  await page.getByRole('button', { name: 'Free only', exact: true }).click();
  expect(new URL(page.url()).hash).toBe('#/library');
});

test('direct question links reset prior filters, open their card and become normal filters when edited', async ({ page }) => {
  await page.goto('#/labs/questions?c=Nope&level=Mid%20%2F%20Senior&unpracticed=1&search=missing');
  const question = questionBank.find((q) => q.category === 'SQL & Data Wrangling');
  await page.goto(`#/labs/questions?q=${question.id}`);
  await expect(page.locator(`details[data-qid="${question.id}"]`)).toHaveAttribute('open', '');
  await expect(page.getByRole('searchbox', { name: 'Search questions' })).toHaveValue(question.title);
  await page.getByRole('searchbox', { name: 'Search questions' }).fill('spark');
  expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).has('q')).toBe(false);
  await page.reload();
  await expect(page.getByRole('searchbox', { name: 'Search questions' })).toHaveValue('spark');
  await expect(page.locator('.q-card')).toHaveCount(1);
});
