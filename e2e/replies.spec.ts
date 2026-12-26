import type { Page } from '@playwright/test';
import { CARD, expect, pinOn, test } from './canvas';
import { type FakeIssue, GITHUB, GITLAB, pinIssue, useReplies, useTracker } from './tracker';

const PIN = pinOn('[data-comment-id="save"]');
const PROVIDER = { github: 'GitHub', gitlab: 'GitLab' };

const comment = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const replies = (page: Page) => page.getByRole('list', { name: 'Replies' }).getByRole('listitem');

for (const tracker of [GITHUB, GITLAB]) {
  test(`${tracker.provider}: replies show up under a selected comment`, async ({ canvas, page }) => {
    const issues: FakeIssue[] = [
      {
        ...pinIssue(1, 'Too tight', PIN),
        replies: [
          { author: 'bob', text: 'Use 12px\nor 16px' },
          { author: 'carol', text: '<img src=x onerror="window.hacked = true"> **12px**' },
        ],
      },
      pinIssue(2, 'No answer yet', pinOn('h2')),
    ];
    await useTracker(page, tracker, issues);
    const requested = await useReplies(page, tracker, issues);
    await canvas.open(CARD);

    const pin = canvas.frame.getByRole('button', { name: 'Comment 1: Too tight, 2 replies' });
    await expect(pin).toHaveAttribute('data-replies', '2');
    await expect(canvas.frame.getByRole('button', { name: 'Comment 2:' })).not.toHaveAttribute(
      'data-replies',
    );
    expect(requested).toEqual([]);

    await pin.click();
    await expect(replies(page)).toHaveCount(2);
    await expect(replies(page).first()).toContainText('bob');
    await expect(replies(page).first()).toContainText('Use 12px\nor 16px', { useInnerText: true });
    await expect(replies(page).last()).toContainText('**12px**');
    expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
    await expect(
      page.getByRole('link', { name: `Reply on ${PROVIDER[tracker.provider]}` }),
    ).toHaveAttribute('href', /\/issues\/1$/);

    const before = requested.length;
    await comment(page, 'No answer yet').click();
    await expect(replies(page)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Reply on' })).toHaveAttribute('href', /\/2$/);
    await comment(page, 'Too tight').click();
    await expect(replies(page)).toHaveCount(2);
    expect(requested.length).toBe(before);
  });
}

test('a new reply shows up on return', async ({ canvas, page }) => {
  const issue: FakeIssue = {
    ...pinIssue(1, 'Too tight', PIN),
    replies: [{ author: 'bob', text: 'Use 12px' }],
  };
  await useTracker(page, GITHUB, [issue]);
  await useReplies(page, GITHUB, [issue]);
  await canvas.open(CARD, PIN);
  await page.getByRole('tab', { name: 'Comments' }).click();
  await expect(replies(page)).toHaveCount(1);

  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'Reply on GitHub' }).click();
  await (await popup).close();
  issue.replies!.push({ author: 'alice', text: 'Done' });
  // Headless tabs always count as visible, so announce the return.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

  await expect(replies(page).last()).toContainText('Done');
  await expect(canvas.pin).toHaveAttribute('data-replies', '2');
});

test('replies that failed to load can be loaded again', async ({ canvas, page }) => {
  const issue: FakeIssue = {
    ...pinIssue(1, 'Too tight', PIN),
    replies: [{ author: 'bob', text: 'Use 12px' }],
  };
  await useTracker(page, GITHUB, [issue]);
  await page.context().route(/\/comments\?/, (route) =>
    route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, json: {} }),
  );
  await canvas.open(CARD, PIN);
  await page.getByRole('tab', { name: 'Comments' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Could not load replies: too many requests, try again later.',
  );
  await expect(page.getByRole('link', { name: 'Reply on GitHub' })).toBeVisible();

  await useReplies(page, GITHUB, [issue]);
  await page.getByRole('button', { name: 'Refresh comments' }).click();
  await expect(replies(page)).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
