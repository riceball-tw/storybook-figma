import type { Page } from '@playwright/test';
import { CARD, type Canvas, TALL, boxOf, expect, pinOn, test } from './canvas';
import { type FakeIssue, GITHUB, GITLAB, pinIssue, pinLink, useTracker } from './tracker';

const SAVE = '[data-comment-id="save"]';

const marker = (canvas: Canvas, id: number) =>
  canvas.frame.getByRole('button', { name: `Comment ${id}:` });
const tab = (page: Page) => page.getByRole('tab', { name: 'Comments' });
const list = (page: Page) => page.getByRole('list', { name: 'Comments on this story' });

for (const tracker of [GITHUB, GITLAB]) {
  test(`${tracker.provider}: open issues show up as pins`, async ({ canvas, page }) => {
    await useTracker(page, tracker, [
      { ...pinIssue(12, 'Too tight', pinOn(SAVE)), comments: 2 },
      // Pasted into an issue that was not created from Storybook.
      { number: 13, title: 'Title is off', body: `See ${pinLink(pinOn('h2'))} please` },
      pinIssue(14, 'Elsewhere', pinOn(SAVE, { storyId: TALL })),
      { number: 15, title: 'Unrelated', body: null },
    ]);
    await canvas.open(CARD);

    await expect(canvas.pin).toHaveText(['12', '13']);
    const save = await boxOf(canvas.saveButton);
    const pin = await boxOf(marker(canvas, 12));
    expect(pin.x).toBeCloseTo(save.x + save.width / 2, 0);

    await expect(tab(page)).toHaveText('Comments 2');
    await tab(page).click();
    await expect(list(page).getByRole('button')).toHaveText(['Too tight', 'Title is off']);
    await expect(list(page).getByRole('listitem').first()).toContainText('alice');
    await expect(list(page).getByRole('link', { name: '#12, 2 replies' })).toHaveAttribute(
      'href',
      /\/issues\/12$/,
    );
  });
}

test('GitHub pull requests are left out', async ({ canvas, page }) => {
  await useTracker(page, GITHUB, [
    { ...pinIssue(1, 'Fixes it', pinOn(SAVE)), isPullRequest: true },
    pinIssue(2, 'Too tight', pinOn(SAVE)),
  ]);
  await canvas.open(CARD);
  await expect(canvas.pin).toHaveText(['2']);
});

test('issues beyond the first page are found', async ({ canvas, page }) => {
  const others = Array.from(
    { length: 100 },
    (_, index): FakeIssue => ({ number: index + 1, title: 'Other', body: '' }),
  );
  await useTracker(page, GITHUB, [...others, pinIssue(101, 'Too tight', pinOn(SAVE))]);
  await canvas.open(CARD);
  await expect(canvas.pin).toHaveText(['101']);
});

test('a comment is selected from the canvas or the list', async ({ canvas, page }) => {
  const section = pinOn('h2', { type: 'section', x: 0, y: 0, w: 1, h: 1 });
  await useTracker(page, GITHUB, [
    pinIssue(1, 'On the button', pinOn(SAVE)),
    pinIssue(2, 'On the title', section),
  ]);
  await canvas.open(CARD);
  await expect(canvas.section).toBeHidden();

  await marker(canvas, 1).click();
  const onButton = list(page).getByRole('button', { name: 'On the button' });
  const onTitle = list(page).getByRole('button', { name: 'On the title' });
  await expect(onButton).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(new RegExp(`pin=${pinOn(SAVE)}`));
  await expect(canvas.pin).toHaveCount(2);

  await onTitle.click();
  await expect(onButton).toHaveAttribute('aria-pressed', 'false');
  await expect(marker(canvas, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas.section).toBeVisible();

  await onTitle.click();
  await expect(canvas.section).toBeHidden();
  await expect(page).not.toHaveURL(/pin=/);
  await expect(canvas.pin).toHaveCount(2);
});

test('a link to an existing comment opens that comment', async ({ canvas, page }) => {
  await useTracker(page, GITHUB, [pinIssue(1, 'Too tight', pinOn(SAVE))]);
  await canvas.open(CARD, pinOn(SAVE));
  await expect(marker(canvas, 1)).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas.pin).toHaveCount(1);

  await tab(page).click();
  await expect(list(page).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('textbox', { name: 'Comment' })).toHaveCount(0);
});

test('a new pin can be placed on top of an existing one', async ({ canvas, page }) => {
  await useTracker(page, GITHUB, [pinIssue(1, 'Too tight', pinOn(SAVE))]);
  await canvas.open(CARD);
  const existing = await boxOf(marker(canvas, 1));
  await canvas.startCommenting();
  await page.mouse.click(existing.x + 12, existing.y + 12);

  await expect(canvas.frame.getByRole('button', { name: 'New comment' })).toBeVisible();
  await expect(marker(canvas, 1)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('textbox', { name: 'Comment' })).toBeFocused();
});

/** Drops a pin, writes a comment, and returns the link that leads to the issue page. */
async function writeComment(canvas: Canvas) {
  await canvas.open(CARD);
  const save = await boxOf(canvas.saveButton);
  await canvas.dropPin(save.x + 10, save.y + 5);
  await canvas.page.getByRole('textbox', { name: 'Comment' }).fill('Too tight');
  return canvas.page.getByRole('link', { name: 'Create GitHub issue' });
}

/** What GitHub does when someone submits the prefilled page. */
async function submitIssue(issuePage: Page, issues: FakeIssue[]) {
  await issuePage.waitForURL(/\/issues\/new/);
  const submitted = new URL(issuePage.url()).searchParams;
  issues.push({ number: 7, title: submitted.get('title')!, body: submitted.get('body') });
}

async function expectSubmitted(canvas: Canvas) {
  await expect(canvas.pin).toHaveText(['7']);
  await expect(list(canvas.page).getByRole('button', { name: 'Too tight' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(canvas.page.getByRole('textbox', { name: 'Comment' })).toHaveCount(0);
}

test('a submitted issue replaces the draft once the popup closes', async ({ canvas, page }) => {
  const issues: FakeIssue[] = [];
  await useTracker(page, GITHUB, issues);
  const link = await writeComment(canvas);

  const popup = page.waitForEvent('popup');
  await link.click();
  const issuePage = await popup;
  await issuePage.waitForURL(/\/issues\/new/);
  // Narrower than the 1280 of a tab, and unable to navigate Storybook.
  expect(await issuePage.evaluate(() => [window.innerWidth, window.opener])).toEqual([760, null]);

  // Coming back too early changes nothing.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('button', { name: 'Refresh comments' })).toBeEnabled();
  await expect(canvas.pin).toHaveText(['']);

  await submitIssue(issuePage, issues);
  await issuePage.close();
  await expectSubmitted(canvas);
});

for (const reason of ['is asked for', 'replaces a blocked popup']) {
  test(`a tab that ${reason} works as well`, async ({ canvas, page, context }) => {
    const issues: FakeIssue[] = [];
    await useTracker(page, GITHUB, issues);
    const link = await writeComment(canvas);

    const tab = context.waitForEvent('page');
    if (reason === 'is asked for') {
      await link.click({ modifiers: ['ControlOrMeta'] });
    } else {
      await page.evaluate(() => {
        window.open = () => null;
      });
      await link.click();
    }
    const issuePage = await tab;
    await issuePage.waitForURL(/\/issues\/new/);
    expect(await issuePage.evaluate(() => window.innerWidth)).toBe(1280);

    await submitIssue(issuePage, issues);
    await issuePage.close();
    // Headless tabs always count as visible, so announce the return.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expectSubmitted(canvas);
  });
}

test('markup in issues is shown as text', async ({ canvas, page }) => {
  const markup = '<img src=x onerror="window.hacked = true"> **bold**';
  await useTracker(page, GITHUB, [pinIssue(1, markup, pinOn(SAVE))]);
  await canvas.open(CARD);
  await tab(page).click();
  await expect(list(page).getByRole('button')).toHaveText(markup);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
});

test('pins can be hidden', async ({ canvas, page }) => {
  await useTracker(page, GITHUB, [
    pinIssue(1, 'One', pinOn(SAVE)),
    pinIssue(2, 'Two', pinOn('h2')),
  ]);
  await canvas.open(CARD);
  await expect(canvas.pin).toHaveCount(2);
  await page.getByRole('switch', { name: 'Hide comment pins' }).click();
  await expect(canvas.pin).toHaveCount(0);

  // The selected one stays, as someone asked to see it.
  await tab(page).click();
  await list(page).getByRole('button', { name: 'Two' }).click();
  await expect(canvas.pin).toHaveText(['2']);
});

test('a comment whose element is gone stays in the list', async ({ canvas, page }) => {
  await useTracker(page, GITHUB, [pinIssue(1, 'Too tight', pinOn('#removed'))]);
  await canvas.open(CARD);
  await tab(page).click();
  await expect(list(page).getByRole('listitem')).toContainText('Pinned element not found');
  await expect(canvas.pin).toBeHidden();
});

for (const [status, message] of [
  [404, 'does not exist or is private'],
  [403, 'too many requests'],
] as const) {
  test(`commenting still works when loading fails: ${status}`, async ({ canvas, page }) => {
    await useTracker(page, GITHUB);
    await page.context().route(/api\/v3/, (route) =>
      route.fulfill({ status, headers: { 'access-control-allow-origin': '*' }, json: {} }),
    );
    await canvas.open(CARD);
    await tab(page).click();
    await expect(page.getByText(message)).toBeVisible();

    const save = await boxOf(canvas.saveButton);
    await canvas.dropPin(save.x + 10, save.y + 5);
    await page.getByRole('textbox', { name: 'Comment' }).fill('Too tight');
    await expect(page.getByRole('link', { name: 'Create GitHub issue' })).toBeVisible();
  });
}
