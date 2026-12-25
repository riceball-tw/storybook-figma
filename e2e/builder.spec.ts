import { readFile, rm } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { boxOf, expect, test as base } from './canvas';
import { DEV_URL } from './urls';

const DEMOS = 'e2e/storybook/demos';

class Builder {
  readonly frame;
  readonly canvas: Locator;
  readonly properties: Locator;

  constructor(readonly page: Page) {
    this.frame = page.frameLocator('#storybook-preview-iframe');
    this.canvas = this.frame.getByTestId('canvas');
    this.properties = this.frame.getByRole('complementary', { name: 'Properties' });
  }

  async open(base = '') {
    await this.page.goto(`${base}?path=/story/builder--default`);
    await expect(this.palette('Box')).toBeVisible();
  }

  palette(name: string) {
    return this.frame.getByRole('complementary', { name: 'Components' }).locator('[draggable]', {
      hasText: name,
    });
  }

  button(name: string) {
    return this.frame.getByRole('button', { name, exact: true });
  }

  /** The components in the demo from top to bottom, however deep they are. */
  layers() {
    return this.frame.locator('.demo-builder__layers button');
  }

  /** The nth component on the canvas, in the same order as the layers. */
  node(index: number) {
    return this.frame.locator('[data-node] > *:first-child').nth(index);
  }

  /** Drags to a point relative to the top left of the canvas's page area. */
  async drag(source: Locator, to: { x: number; y: number }) {
    const canvas = await boxOf(this.canvas);
    await source.dragTo(this.canvas, {
      targetPosition: { x: to.x - canvas.x, y: to.y - canvas.y },
    });
  }

  /** Drags a component that is on the canvas already. */
  async dragNode(from: { x: number; y: number }, to: { x: number; y: number }) {
    await this.page.mouse.move(from.x, from.y);
    await expect(this.frame.locator('.demo-builder__outline[draggable]')).toBeVisible();
    await this.page.mouse.down();
    await this.page.mouse.move(to.x - 1, to.y, { steps: 5 });
    await this.page.mouse.move(to.x, to.y);
    await this.page.mouse.up();
  }

  async code() {
    await this.button('Copy code').click();
    await expect(this.button('Copied')).toBeVisible();
    return this.page.evaluate(() => navigator.clipboard.readText());
  }
}

const test = base.extend<{ builder: Builder }>({
  // `canvas` fails the test on page errors.
  builder: async ({ canvas, context }, use) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await use(new Builder(canvas.page));
  },
});

test('building a demo by clicking gives a story file', async ({ builder }) => {
  await builder.open();
  await expect(builder.frame.locator('[draggable]')).toHaveText(['Box', 'Tag']);

  await builder.palette('Box').click();
  await builder.palette('Tag').click();
  await builder.properties.getByLabel('text').fill('Say "hi"');
  await builder.properties.getByLabel('tone').selectOption('danger');
  await builder.properties.getByLabel('count').fill('2');
  // Next to the selected tag, inside the box.
  await builder.palette('Tag').click();

  await expect(builder.layers()).toHaveText(['Box', 'Tag Say "hi"', 'Tag Tag']);
  expect(await builder.code()).toBe(`import type { Meta, StoryObj } from '@storybook/react-vite';
import { Box } from '../components/Box';
import Tag from '../components/Tag';

export default {} satisfies Meta;

export const Default: StoryObj = {
  render: () => (
    <Box>
      <Tag tone="danger" count={2}>Say "hi"</Tag>
      <Tag>Tag</Tag>
    </Box>
  ),
};
`);
});

test('components on the canvas look as they do in a story', async ({ builder }) => {
  await builder.open();
  await builder.frame.getByLabel('Open demo').selectOption('Existing');
  await expect(builder.layers()).toHaveCount(5);
  const inBuilder = await boxOf(builder.node(0));

  await builder.page.goto('?path=/story/demos-existing--default');
  const box = builder.frame.locator('#storybook-root > div').first();
  await expect(box).toBeVisible();
  expect((await boxOf(box)).height).toBe(inBuilder.height);
});

test('dragging from the palette drops between components', async ({ builder }) => {
  await builder.open();
  await builder.palette('Box').click();
  await builder.properties.getByLabel('row').check();
  await builder.palette('Tag').click();
  await builder.properties.getByLabel('text').fill('First');
  await builder.palette('Tag').click();
  await builder.properties.getByLabel('text').fill('Last');

  const last = await boxOf(builder.node(2));
  await builder.drag(builder.palette('Tag'), { x: last.x + 10, y: last.y + 20 });
  await expect(builder.layers()).toHaveText(['Box', 'Tag First', 'Tag Tag', 'Tag Last']);

  // Below the box, outside of it.
  const box = await boxOf(builder.node(0));
  await builder.drag(builder.palette('Tag'), { x: box.x + 20, y: box.bottom + 10 });
  await expect(builder.layers()).toHaveCount(5);
  await builder.button('Move up').click();
  await expect(builder.layers().first()).toHaveText('Tag Tag');
});

test('dragging on the canvas moves components', async ({ builder }) => {
  await builder.open();
  await builder.palette('Tag').click();
  await builder.properties.getByLabel('text').fill('Moves');
  await builder.page.keyboard.press('Tab');
  await builder.canvas.click({ position: { x: 400, y: 250 } });
  await builder.palette('Box').click();
  await expect(builder.layers()).toHaveText(['Tag Moves', 'Box']);

  const tag = await boxOf(builder.node(0));
  const box = await boxOf(builder.node(1));
  const inBox = { x: box.x + 60, y: box.y + 40 };
  await builder.dragNode({ x: tag.x + 10, y: tag.y + 10 }, inBox);
  await expect(builder.layers()).toHaveText(['Box', 'Tag Moves']);
  await expect(builder.frame.locator('[data-node] [data-node]')).toHaveCount(1);

  // A box cannot move into itself.
  const moved = await boxOf(builder.node(0));
  const edge = { x: moved.x + 4, y: moved.y + 4 };
  const inside = await boxOf(builder.node(1));
  await builder.dragNode(edge, { x: inside.x + 10, y: inside.y + 10 });
  await expect(builder.layers()).toHaveText(['Box', 'Tag Moves']);
});

test('changes can be undone, with typing as one step', async ({ builder }) => {
  await builder.open();
  await builder.palette('Tag').click();
  await builder.properties.getByLabel('text').fill('Tag m');
  await builder.properties.getByLabel('text').fill('Tag more');
  await expect(builder.layers()).toHaveText(['Tag Tag more']);

  await builder.button('Undo').click();
  await expect(builder.layers()).toHaveText(['Tag Tag']);
  await builder.button('Redo').click();
  await expect(builder.layers()).toHaveText(['Tag Tag more']);

  await builder.layers().first().click();
  await builder.button('Duplicate').click();
  await expect(builder.layers()).toHaveCount(2);
  await builder.layers().first().click();
  await builder.page.keyboard.press('Delete');
  await expect(builder.layers()).toHaveCount(1);
  await builder.page.keyboard.press('ControlOrMeta+z');
  await expect(builder.layers()).toHaveCount(2);
});

test('an optional property can be cleared again', async ({ builder }) => {
  await builder.open();
  await builder.palette('Tag').click();
  const tone = builder.properties.getByLabel('tone');
  await expect(tone.locator('option')).toHaveText(['Default (info)', 'info', 'danger']);
  await tone.selectOption('danger');
  await tone.selectOption('Default (info)');
  await builder.properties.getByLabel('count').fill('5');
  await builder.properties.getByLabel('count').fill('');
  expect(await builder.code()).toContain('    <Tag>Tag</Tag>\n');
});

test('opening and copying a demo gives back the same file', async ({ builder }) => {
  await builder.open();
  await builder.frame.getByLabel('Open demo').selectOption('Existing');
  await expect(builder.layers()).toHaveCount(5);
  expect(await builder.code()).toBe(await readFile(`${DEMOS}/Existing.stories.tsx`, 'utf8'));
});

test('a demo with code the builder would lose is not opened', async ({ builder }) => {
  await builder.open();
  await builder.palette('Tag').click();
  await builder.frame.getByLabel('Open demo').selectOption('Custom');
  await expect(builder.frame.getByRole('alert')).toHaveText(
    'Custom can only be edited as code: it sets "onRemove" on Tag, which cannot be edited here.',
  );
  await expect(builder.layers()).toHaveCount(1);
});

// Without the `builder` fixture, because React logs the error.
test('a component that throws does not take the builder down', async ({ page }) => {
  const builder = new Builder(page);
  await builder.open();
  await builder.palette('Tag').click();
  await builder.properties.getByLabel('broken').check();
  await expect(builder.frame.getByText('Tag cannot show these properties')).toBeVisible();
  await builder.properties.getByLabel('broken').uncheck();
  await expect(builder.node(0)).toHaveText('Tag');
});

test('unsaved work survives a reload', async ({ builder }) => {
  await builder.open();
  await builder.frame.getByLabel('Demo name').fill('draft');
  await builder.palette('Tag').click();
  await expect(builder.layers()).toHaveCount(1);
  await builder.open();
  await expect(builder.layers()).toHaveText(['Tag Tag']);
  await expect(builder.frame.getByLabel('Demo name')).toHaveValue('draft');
});

test('a published Storybook proposes the file on GitHub', async ({ builder }) => {
  await builder.open();
  await builder.palette('Tag').click();
  await expect(builder.button('Propose')).toBeDisabled();
  await builder.frame.getByLabel('Demo name').fill('sign-up form');

  const propose = builder.frame.getByRole('link', { name: 'Propose' });
  const url = new URL((await propose.getAttribute('href'))!);
  expect(url.origin + url.pathname).toBe('https://github.test/org/repo/new/main');
  expect(url.searchParams.get('filename')).toBe(`${DEMOS}/SignUpForm.stories.tsx`);
  expect(url.searchParams.get('value')).toBe(await builder.code());

  await builder.frame.getByLabel('Open demo').selectOption('Existing');
  await expect(propose).toHaveAttribute(
    'href',
    `https://github.test/org/repo/edit/main/${DEMOS}/Existing.stories.tsx`,
  );
  await expect(builder.frame.getByText('Copy the code')).toBeVisible();
});

test.describe('in the dev server', () => {
  const file = `${DEMOS}/SavedByTest.stories.tsx`;

  test.beforeEach(() => rm(file, { force: true }));
  test.afterEach(() => rm(file, { force: true }));

  test('a demo is saved as a story', async ({ builder, page }) => {
    await builder.open(DEV_URL);
    await builder.palette('Tag').click();
    await builder.frame.getByLabel('Demo name').fill('saved by test');
    await builder.button('Save').click();
    await expect(builder.frame.getByRole('status')).toHaveText(`Saved to ${file}`);
    expect(await readFile(file, 'utf8')).toContain('<Tag>Tag</Tag>');
    await page.goto(`${DEV_URL}?path=/story/demos-savedbytest--default`);
    await expect(builder.frame.locator('#storybook-root')).toHaveText('Tag');

    // Saving again replaces it, also after the reload that a new file causes.
    await builder.open(DEV_URL);
    await builder.layers().first().click();
    await builder.properties.getByLabel('text').fill('Changed');
    await builder.button('Save').click();
    await expect.poll(() => readFile(file, 'utf8')).toContain('<Tag>Changed</Tag>');

    // Another demo with the same name does not.
    await builder.open(DEV_URL);
    await builder.button('New').click();
    await builder.palette('Box').click();
    await builder.frame.getByLabel('Demo name').fill('saved by test');
    await builder.button('Save').click();
    await expect(builder.frame.getByRole('alert')).toContainText('a demo with this name exists');
    expect(await readFile(file, 'utf8')).toContain('<Tag>Changed</Tag>');
  });
});
