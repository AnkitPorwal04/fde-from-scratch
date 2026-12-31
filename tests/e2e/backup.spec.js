import { readFile } from 'node:fs/promises';
import { test, expect, seedProgress } from './fixtures.js';

const progress = {
  fde_role: 'mid', fde_onboarded: true, fde_target: 'palantir', fde_tasks: { m1: true }, fde_lessons: { o1: true }, fde_quiz_answers: { q1: 5 },
  fde_diag_done: false, fde_practiced: { qb_1: true }, fde_studied: { cs_ontology: true }, fde_sims: { sim_airgap_bank: 88 }, fde_activity: ['2026-12-30'],
  fde_projects: { 'p-rag': { c1: true } }, fde_drills: { d1: { notes: { scope: 'My own words' }, rubric: { r1: true }, done: true } },
  fde_stories: { s1: { situation: 'It was a Monday' } }, fde_stories_awarded: { s1: true }, fde_resources: { 'r-docker': true },
  fde_checks: { 'o1-c1': { pick: 1, correct: true } }
};
const saved = (page) => page.evaluate(() => Object.fromEntries(Object.entries({ ...localStorage })
  .filter(([k]) => k.startsWith('fde_') && k !== 'fde_theme').map(([k, v]) => [k, JSON.parse(v)])));
const data = (page) => page.getByRole('region', { name: 'Your data' });

test('download, reset and restore bring everything back, also in a clean profile', async ({ page, browser }) => {
  await seedProgress(page, progress);
  await page.goto('#/journey');
  const xp = await page.locator('.rank-sub').textContent();
  const [file] = await Promise.all([page.waitForEvent('download'), data(page).getByRole('button', { name: 'Download backup' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^fde-progress-\d{4}-\d\d-\d\d\.json$/);
  const path = await file.path();
  expect(JSON.parse(await readFile(path, 'utf8')).progress).toEqual(progress);

  // Saying no keeps everything.
  page.once('dialog', (d) => d.dismiss());
  await data(page).getByRole('button', { name: 'Reset progress' }).click();
  expect(await saved(page)).toEqual(progress);

  page.once('dialog', (d) => { expect(d.message()).toContain('1 milestone, 1 lesson'); d.accept(); });
  await data(page).getByRole('button', { name: 'Reset progress' }).click();
  await expect(page.locator('.rank-sub')).toContainText('0 XP');
  expect(await saved(page)).toEqual({});
  await page.reload();
  await expect(page.locator('.rank-sub')).toContainText('0 XP');
  await page.goto('#/labs/stories');
  await expect(page.locator('textarea[data-story="s1:situation"]')).toHaveValue('');

  const restore = async (p) => {
    p.once('dialog', (d) => { expect(d.message()).toContain('Now: no progress.'); d.accept(); });
    await p.goto('#/journey');
    await p.locator('#restoreFile').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: await readFile(path) });
    await expect(p.locator('.toast')).toContainText('Progress restored');
    await expect(p.locator('.rank-sub')).toHaveText(xp);
    await p.goto('#/labs/decomp/d1');
    await expect(p.locator('textarea[data-note="d1:scope"]')).toHaveValue('My own words');
  };
  await restore(page);
  const other = await browser.newContext({ baseURL: new URL('/', page.url()).href });
  const clean = await other.newPage();
  await restore(clean);
  // Leaving the page writes drills and stories again. That must be the restored ones.
  await clean.reload();
  expect((await saved(clean)).fde_drills.d1).toMatchObject(progress.fde_drills.d1);
  expect((await saved(clean)).fde_stories).toEqual(progress.fde_stories);
  expect((await saved(clean)).fde_checks).toEqual(progress.fde_checks);
  await other.close();
});

test('a wrong file is refused and changes nothing', async ({ page }) => {
  await seedProgress(page, progress);
  await page.goto('#/journey');
  page.on('dialog', () => { throw new Error('a wrong file must not ask'); });
  const damaged = JSON.stringify({ app: 'fde-from-scratch', version: 1, progress: { ...progress, fde_tasks: 'all' } });
  for (const [text, message] of [['hello', 'not valid JSON'], ['{"name":"x"}', 'not a backup from this guide'], [damaged, 'fde_tasks has the wrong shape']]) {
    await page.locator('#restoreFile').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await expect(page.locator('.toast').last()).toContainText(message);
    expect(await saved(page)).toEqual(progress);
  }
});

test('a restore that the browser cannot save keeps the old progress', async ({ page }) => {
  await seedProgress(page, progress);
  await page.goto('#/journey');
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    let calls = 0;
    Storage.prototype.setItem = function (...args) { if (++calls === 3) throw new Error('full'); return set.apply(this, args); };
  });
  page.once('dialog', (d) => d.accept());
  const backup = JSON.stringify({ app: 'fde-from-scratch', version: 1, progress: { fde_role: 'entry', fde_onboarded: true, fde_tasks: { z: true } } });
  await page.locator('#restoreFile').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.locator('.toast')).toContainText('Nothing was changed');
  expect(await saved(page)).toEqual(progress);
});

test('a save that failed is in the backup, but does not come back after a reset or a restore', async ({ page }) => {
  await seedProgress(page, progress);
  await page.goto('#/journey');
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    window.full = false;
    Storage.prototype.setItem = function (key, value) {
      if (window.full && key === 'fde_stories') throw new DOMException('full', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  });
  const goTo = (hash) => page.evaluate((h) => { location.hash = h; }, hash); // a reload would forget the failed save
  const notice = page.locator('#saveNotice');
  const failToSave = async () => {
    await page.evaluate(() => { window.full = true; });
    await goTo('#/labs/stories');
    await page.fill('textarea[data-story="s1:task"]', 'Never saved');
    await expect(notice).toContainText('not saving');
    await goTo('#/journey');
  };
  const saveSomethingElse = async () => {
    await page.evaluate(() => { window.full = false; });
    await goTo('#/library');
    await page.locator('[data-action="toggle-resource"]').first().click();
    await expect.poll(async () => (await saved(page)).fde_resources).toBeTruthy();
  };
  page.on('dialog', (d) => d.accept());

  await failToSave();
  const [file] = await Promise.all([page.waitForEvent('download'), data(page).getByRole('button', { name: 'Download backup' }).click()]);
  expect(JSON.parse(await readFile(await file.path(), 'utf8')).progress.fde_stories.s1.task).toBe('Never saved');
  await data(page).getByRole('button', { name: 'Reset progress' }).click();
  await expect(notice).toBeEmpty();
  await saveSomethingElse();
  expect((await saved(page)).fde_stories).toBeUndefined();

  await failToSave();
  await page.evaluate(() => { window.full = false; });
  const backup = JSON.stringify({ app: 'fde-from-scratch', version: 1, progress });
  await page.locator('#restoreFile').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.locator('.toast').last()).toContainText('Progress restored');
  await expect(notice).toBeEmpty();
  await saveSomethingElse();
  expect((await saved(page)).fde_stories).toEqual(progress.fde_stories);
});
