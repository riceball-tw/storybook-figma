import type { Page } from '@playwright/test';
import type { IssueTracker } from '../.storybook/pins/issue';
import { CARD, Canvas, TALL, boxOf, expect, pinOn, test } from './canvas';

const GITHUB: IssueTracker = { provider: 'github', repository: 'https://github.test/org/repo' };
const GITLAB: IssueTracker = {
  provider: 'gitlab',
  repository: 'https://gitlab.test/tools/group/repo.git/',
};

const commentBox = (page: Page) => page.getByRole('textbox', { name: 'Comment' });

async function useTracker(page: Page, tracker: IssueTracker) {
  await page.addInitScript((issues) => {
    window.E2E_ISSUES = issues;
  }, tracker);
  // Never leave the test machine.
  await page.context().route(/\.test\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'New issue' }),
  );
}

async function openIssue(page: Page, name: string) {
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name }).click();
  const issuePage = await popup;
  await issuePage.waitForURL(/\.test\//);
  return new URL(issuePage.url());
}

for (const { tracker, button, path, title, body } of [
  {
    tracker: GITHUB,
    button: 'Create GitHub issue',
    path: 'https://github.test/org/repo/issues/new',
    title: 'title',
    body: 'body',
  },
  {
    tracker: GITLAB,
    button: 'Create GitLab issue',
    path: 'https://gitlab.test/tools/group/repo/-/issues/new',
    title: 'issue[title]',
    body: 'issue[description]',
  },
]) {
  test(`${tracker.provider}: a comment becomes a prefilled issue`, async ({ canvas, page, context }) => {
    await useTracker(page, tracker);
    await canvas.open(CARD);
    const save = await boxOf(canvas.saveButton);
    await canvas.dropPin(save.x + 10, save.y + 5);

    // Ready to type as soon as the pin is placed.
    await expect(commentBox(page)).toBeFocused();
    await page.keyboard.type('Padding & 間距 too tight #1\nUse 12px');

    const url = await openIssue(page, button);
    expect(url.origin + url.pathname).toBe(path);
    expect([...url.searchParams.keys()]).toEqual([title, body]);
    expect(url.searchParams.get(title)).toBe('[Fixture / Card] Padding & 間距 too tight #1');

    const description = url.searchParams.get(body)!;
    expect(description).toMatch(/^Padding & 間距 too tight #1\nUse 12px\n\n---\n/);

    // The link in the issue leads back to the pin.
    const link = description.match(/\[Open pin in Storybook\]\(<(.+)>\)/)![1];
    const teammate = new Canvas(await context.newPage());
    await teammate.goto(link);
    await expect(teammate.pin).toBeVisible();
  });
}

test('an empty comment cannot be submitted', async ({ canvas, page }) => {
  await useTracker(page, GITHUB);
  await canvas.open(CARD, pinOn('article'));
  await page.getByRole('tab', { name: 'Comments' }).click();
  await commentBox(page).fill('  \n ');

  await expect(page.getByRole('link', { name: 'Create GitHub issue' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create GitHub issue' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Copy as Markdown' })).toBeDisabled();
});

test('a comment too long for a URL is copied instead', async ({ canvas, page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await useTracker(page, GITHUB);
  await canvas.open(CARD, pinOn('article'));
  await page.getByRole('tab', { name: 'Comments' }).click();
  // Each of these characters takes 9 in a URL.
  await commentBox(page).fill('間'.repeat(250));
  await expect(page.getByText('too long to prefill')).toHaveCount(0);

  const comment = '間'.repeat(500);
  await commentBox(page).fill(comment);
  await expect(page.getByText('too long to prefill')).toBeVisible();

  await page.getByRole('button', { name: 'Copy as Markdown' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(comment);
  expect(copied).toContain('pin=');

  const url = await openIssue(page, 'Create GitHub issue');
  expect([...url.searchParams.keys()]).toEqual(['title']);
});

test('without a tracker, comments can still be copied', async ({ canvas, page }) => {
  await canvas.open(CARD, pinOn('article'));
  await page.getByRole('tab', { name: 'Comments' }).click();
  await commentBox(page).fill('Too tight');

  await expect(page.getByText('.storybook/pins.config.ts')).toBeVisible();
  await expect(page.getByText(/^Create .* issue$/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy as Markdown' })).toBeEnabled();
});

test('a draft survives until its issue is opened and a new pin is placed', async ({ canvas, page }) => {
  await useTracker(page, GITHUB);
  await canvas.open(CARD);
  const save = await boxOf(canvas.saveButton);
  await canvas.dropPin(save.x + 10, save.y + 5);
  await commentBox(page).fill('First');

  // Moving the pin and visiting another story keep the draft.
  await canvas.dropPin(save.x + 20, save.y + 5);
  await expect(commentBox(page)).toHaveValue('First');
  await page.locator(`[data-item-id="${TALL}"]`).click();
  await expect(page.getByText('No pin selected')).toBeVisible();
  await page.goBack();
  await expect(commentBox(page)).toHaveValue('First');

  await openIssue(page, 'Create GitHub issue');
  await expect(commentBox(page)).toHaveValue('First');
  await canvas.dropPin(save.x + 10, save.y + 5);
  await expect(commentBox(page)).toHaveValue('');
});
