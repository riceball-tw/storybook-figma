import { type FrameLocator, type Locator, type Page, expect } from '@playwright/test';
import { type Anchor, decodeAnchor } from '../.storybook/pins/anchor';

/** A story opened in Storybook, with the comment pin controls around it. */
export class Canvas {
  readonly frame: FrameLocator;
  readonly saveButton: Locator;
  readonly pin: Locator;
  readonly section: Locator;
  readonly commentToggle: Locator;

  constructor(readonly page: Page) {
    this.frame = page.frameLocator('#storybook-preview-iframe');
    this.saveButton = this.frame.getByRole('button', { name: 'Save' });
    this.pin = this.frame.locator('#storybook-pins-overlay .pin');
    this.section = this.frame.locator('#storybook-pins-overlay .section');
    this.commentToggle = page.getByRole('switch', { name: 'Add comment pin' });
  }

  async open(story: string, pinToken?: string) {
    const pin = pinToken ? `&pin=${pinToken}` : '';
    await this.goto(`?path=/story/${story}${pin}`);
  }

  async goto(url: string) {
    await this.page.goto(url);
    await expect(this.saveButton).toBeVisible();
    await expect(this.commentToggle).toBeVisible();
  }

  async startCommenting() {
    await this.commentToggle.click();
    await this.expectCommenting(true);
  }

  /** The toggle reaches the canvas asynchronously, so check both sides. */
  async expectCommenting(commenting: boolean) {
    await expect(this.commentToggle).toHaveAttribute('aria-checked', String(commenting));
    await expect(this.frame.locator('#storybook-pins-overlay[data-commenting]')).toHaveCount(
      commenting ? 1 : 0,
    );
  }

  async dropPin(x: number, y: number) {
    await this.startCommenting();
    await this.page.mouse.click(x, y);
    await expect(this.pin).toBeVisible();
  }

  async dragSection(from: [number, number], to: [number, number]) {
    await this.startCommenting();
    await this.page.mouse.move(...from);
    await this.page.mouse.down();
    await this.page.mouse.move(...to, { steps: 5 });
    await this.page.mouse.up();
    await expect(this.section).toBeVisible();
  }

  linkedAnchor(): Anchor | null {
    return decodeAnchor(new URL(this.page.url()).searchParams.get('pin'));
  }
}

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Not visible: ${locator}`);
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}
