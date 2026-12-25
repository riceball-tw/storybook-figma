import { test as base, expect } from '@playwright/test';
import { type Anchor, encodeAnchor } from '../.storybook/pins/anchor';
import { Canvas, boxOf } from './canvas';

const CARD = 'fixture--card';
const TALL = 'fixture--tall';

const test = base.extend<{ canvas: Canvas }>({
  canvas: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await use(new Canvas(page));
    expect(errors, 'uncaught page errors').toEqual([]);
  },
});

const pinOn = (selector: string, overrides: Partial<Anchor> = {}) =>
  encodeAnchor({
    type: 'pin',
    storyId: CARD,
    selector,
    x: 0.5,
    y: 0.5,
    viewport: [1280, 720],
    ...overrides,
  } as Anchor);

test.describe('placing', () => {
  test('click drops a pin on the clicked element', async ({ canvas }) => {
    await canvas.open(CARD);
    const save = await boxOf(canvas.saveButton);
    await canvas.dropPin(save.x + 10, save.y + 5);

    const pin = await boxOf(canvas.pin);
    expect(pin.x).toBeCloseTo(save.x + 10, 0);
    expect(pin.bottom).toBeCloseTo(save.y + 5, 0);
    await canvas.expectCommenting(false);
    await expect.poll(() => canvas.linkedAnchor()).toMatchObject({
      type: 'pin',
      storyId: CARD,
      selector: '[data-comment-id="save"]',
    });
  });

  test('drag around one element marks a section that follows it', async ({ canvas }) => {
    await canvas.open(CARD);
    const save = await boxOf(canvas.saveButton);
    await canvas.dragSection([save.x - 8, save.y - 8], [save.right + 8, save.bottom + 8]);

    const section = await boxOf(canvas.section);
    expect(section.x).toBeCloseTo(save.x - 8, 0);
    expect(section.width).toBeCloseTo(save.width + 16, 0);
    await expect.poll(() => canvas.linkedAnchor()).toMatchObject({
      type: 'section',
      selector: '[data-comment-id="save"]',
    });
  });

  test('a new section does not flicker', async ({ canvas, page }) => {
    await canvas.open(CARD);
    const save = await boxOf(canvas.saveButton);
    await canvas.startCommenting();
    await page.mouse.move(save.x - 8, save.y - 8);
    await page.mouse.down();
    await page.mouse.move(save.right + 8, save.bottom + 8, { steps: 5 });
    await expect(canvas.section).toBeVisible();
    await canvas.section.evaluate((section) => {
      new MutationObserver(() => {
        if ((section as HTMLElement).hidden) section.setAttribute('data-flickered', '');
      }).observe(section, { attributeFilter: ['hidden'] });
    });
    await page.mouse.up();

    await expect(page).toHaveURL(/pin=/);
    await canvas.expectCommenting(false);
    await expect(canvas.section).toBeVisible();
    await expect(canvas.section).not.toHaveAttribute('data-flickered');
  });

  test('empty canvas can be pinned', async ({ canvas }) => {
    await canvas.open(CARD);
    const body = await boxOf(canvas.frame.locator('body'));
    await canvas.dropPin(body.right - 40, body.y + 30);

    expect((await boxOf(canvas.pin)).x).toBeCloseTo(body.right - 40, 0);
  });

  test('commenting does not trigger the story', async ({ canvas }) => {
    await canvas.open(CARD);
    await canvas.saveButton.evaluate((button) => {
      button.addEventListener('click', () => button.setAttribute('data-clicked', ''));
    });
    const save = await boxOf(canvas.saveButton);
    await canvas.dropPin(save.x + 10, save.y + 5);
    await expect(canvas.saveButton).not.toHaveAttribute('data-clicked');

    await canvas.saveButton.click();
    await expect(canvas.saveButton).toHaveAttribute('data-clicked');
  });

  test('shortcut starts and Escape cancels, from toolbar or canvas', async ({ canvas, page }) => {
    await canvas.open(CARD);
    await page.keyboard.press('Alt+KeyC');
    await canvas.expectCommenting(true);
    await page.keyboard.press('Escape');
    await canvas.expectCommenting(false);

    await canvas.startCommenting();
    await canvas.frame.locator('body').evaluate(() => window.focus());
    await page.keyboard.press('Escape');
    await canvas.expectCommenting(false);
    expect(canvas.linkedAnchor()).toBeNull();
  });
});

test.describe('sharing', () => {
  test('copied link shows the same pin', async ({ canvas, page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await canvas.open(CARD);
    const save = await boxOf(canvas.saveButton);
    await canvas.dropPin(save.x + 10, save.y + 5);
    const placed = await boxOf(canvas.pin);

    await page.getByRole('button', { name: 'Copy pin link' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain('/repo/?path=/story/');

    const visitor = new Canvas(await context.newPage());
    await visitor.goto(link);
    await expect(visitor.pin).toBeVisible();
    const shared = await boxOf(visitor.pin);
    expect(shared.x).toBeCloseTo(placed.x, 0);
    expect(shared.y).toBeCloseTo(placed.y, 0);
  });

  test('link scrolls to a pin outside the view', async ({ canvas }) => {
    await canvas.open(TALL, pinOn('[data-comment-id="save"]', { storyId: TALL }));
    await expect(canvas.pin).toBeInViewport();
  });

  test('pin follows its element when the canvas resizes', async ({ canvas, page }) => {
    await canvas.open(CARD, pinOn('article', { x: 1, y: 0.5 }));
    await expect(canvas.pin).toBeVisible();
    const before = await boxOf(canvas.pin);

    await page.setViewportSize({ width: 900, height: 720 });
    await expect
      .poll(async () => {
        const [pin, article] = [canvas.pin, canvas.frame.locator('article')].map(boxOf);
        return Math.abs((await pin).x - (await article).right);
      })
      .toBeLessThan(2);
    expect((await boxOf(canvas.pin)).x).toBeLessThan(before.x - 50);
  });

  test('a pin whose element is gone is reported', async ({ canvas, page }) => {
    await canvas.open(CARD, pinOn('#removed'));
    await expect(page.getByText('Pinned element not found')).toBeVisible();
    await expect(canvas.pin).toBeHidden();
  });

  for (const [name, token] of [
    ['malformed', btoa('{oops').replaceAll('=', '')],
    ['wrong types', pinOn('body', { x: '1' as unknown as number })],
    ['another story', pinOn('body', { storyId: 'other--story' })],
  ]) {
    test(`invalid link is dropped: ${name}`, async ({ canvas, page }) => {
      await canvas.open(CARD, token);
      await expect(page).not.toHaveURL(/pin=/);
      await expect(canvas.pin).toBeHidden();
    });
  }
});

test.describe('clearing', () => {
  test('remove button clears the pin and the URL', async ({ canvas, page }) => {
    await canvas.open(CARD, pinOn('article'));
    await expect(canvas.pin).toBeVisible();
    await page.getByRole('button', { name: 'Remove pin' }).click();
    await expect(canvas.pin).toBeHidden();
    await expect(page).not.toHaveURL(/pin=/);
  });

  test('a pin stays with its story', async ({ canvas, page }) => {
    await canvas.open(CARD, pinOn('article'));
    await expect(canvas.pin).toBeVisible();

    await page.locator(`[data-item-id="${TALL}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${TALL}$`));
    await expect(canvas.pin).toBeHidden();

    await page.goBack();
    await expect(canvas.pin).toBeVisible();
  });
});
