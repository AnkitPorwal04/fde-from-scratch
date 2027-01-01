import { test, expect, seedProgress } from './fixtures.js';

const completeStory = Object.fromEntries(['situation', 'task', 'action', 'result'].map((field) => [
  field, `Synthetic ${field} text that is complete.`
]));

async function openStories(page) {
  await seedProgress(page, { fde_stories: { s1: completeStory, s2: completeStory }, fde_stories_awarded: { s1: true, s2: true } });
  await page.clock.install({ time: new Date('2026-01-05T09:00:00') });
  await page.clock.pauseAt(new Date('2026-01-05T09:01:00'));
  await page.goto('#/labs/stories');
}

test('a complete story can be rehearsed under or over two minutes without writing progress', async ({ page }) => {
  await openStories(page);
  const story = page.locator('#story-s1');
  const draft = page.locator('#story-s3');
  const button = story.getByRole('button', { name: /Rehearse/ });
  const clock = story.getByRole('timer');
  const result = story.getByRole('status');
  await expect(button).toBeEnabled();
  await expect(draft.getByRole('button', { name: /Rehearse/ })).toBeDisabled();
  await expect(clock).toHaveAttribute('aria-live', 'off');
  await expect(clock).toHaveText('02:00');
  const saved = await page.evaluate(() => JSON.stringify(localStorage));

  await button.focus();
  await button.press('Enter');
  await expect(story.getByRole('button', { name: /Stop/ })).toBeFocused();
  await page.clock.runFor(108_000);
  await expect(clock).toHaveText('00:12');
  await expect(result).toBeEmpty();
  await story.getByRole('button', { name: /Stop/ }).press('Enter');
  await expect(result).toHaveText('1:48, 12 seconds under two minutes');
  await expect(button).toBeFocused();
  await page.clock.runFor(5_000);
  await expect(clock).toHaveText('00:12');

  await button.click();
  await expect(clock).toHaveText('02:00');
  await expect(result).toBeEmpty();
  await page.clock.runFor(121_000);
  await expect(clock).toHaveText('+00:01');
  await page.clock.runFor(19_000);
  await story.getByRole('button', { name: /Stop/ }).click();
  await expect(result).toHaveText('2:20, 20 seconds over');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(saved);
});

test('starting another story stops the first; leaving or reloading clears rehearsal state', async ({ page }) => {
  await openStories(page);
  const first = page.locator('#story-s1');
  const second = page.locator('#story-s2');
  await first.getByRole('button', { name: /Rehearse/ }).click();
  await page.clock.runFor(10_000);
  await second.getByRole('button', { name: /Rehearse/ }).click();
  await expect(first.getByRole('status')).toHaveText('0:10, 110 seconds under two minutes');
  await expect(first.getByRole('button', { name: /Rehearse/ })).toBeVisible();
  await page.clock.runFor(20_000);
  await expect(first.getByRole('timer')).toHaveText('01:50');
  await expect(second.getByRole('timer')).toHaveText('01:40');
  await page.goto('#/library');
  await page.clock.runFor(60_000);
  await page.goto('#/labs/stories');
  await expect(first.getByRole('timer')).toHaveText('02:00');
  await expect(second.getByRole('timer')).toHaveText('02:00');
  await expect(first.getByRole('status')).toBeEmpty();
  await expect(second.getByRole('status')).toBeEmpty();
  await second.getByRole('button', { name: /Rehearse/ }).click();
  await page.clock.runFor(10_000);
  await page.reload();
  await expect(second.getByRole('timer')).toHaveText('02:00');
  await expect(second.getByRole('button', { name: /Rehearse/ })).toBeVisible();
});

test('editing during a rehearsal keeps caret and draft status stops the clock', async ({ page }) => {
  await openStories(page);
  const first = page.locator('#story-s1');
  const notes = first.locator('textarea').first();
  await first.getByRole('button', { name: /Rehearse/ }).click();
  await notes.focus();
  await notes.evaluate(el => el.setSelectionRange(5, 5));
  await page.clock.runFor(30_000);
  await expect(notes).toBeFocused();
  expect(await notes.evaluate(el => el.selectionStart)).toBe(5);
  await expect(first.getByRole('timer')).toHaveText('01:30');
  await notes.fill('draft');
  await expect(first.getByRole('button', { name: /Rehearse/ })).toBeDisabled();
  await page.clock.runFor(20_000);
  await expect(first.getByRole('timer')).toHaveText('01:30');
  await notes.fill(completeStory.situation);
  await expect(first.getByRole('button', { name: /Rehearse/ })).toBeEnabled();
});

for (const theme of ['light', 'dark']) {
  test(`rehearsal fits 320 px in ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ colorScheme: theme });
    await openStories(page);
    const first = page.locator('#story-s1');
    await first.getByRole('button', { name: /Rehearse/ }).click();
    await page.clock.runFor(140_000);
    await first.getByRole('button', { name: /Stop/ }).click();
    await expect(first.getByRole('status')).toHaveText('2:20, 20 seconds over');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const button = first.getByRole('button', { name: /Rehearse/ });
    const box = await button.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
}
