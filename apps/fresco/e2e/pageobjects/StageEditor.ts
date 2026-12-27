import { expect, type Locator, type Page } from 'playwright/test';

import { ProtocolShell } from './ProtocolShell';

type Box = Readonly<{ x: number; y: number; width: number; height: number }>;

export const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('The element is not shown');
  return box;
};

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/** How far outside the section that it marks the ring is drawn. */
const RING_INSET = 8;

/** The page on which one stage is edited. */
export class StageEditor {
  readonly name: Locator;
  /** The text of an Information stage. */
  readonly content: Locator;
  /** Not in the bar while there is nothing to save. */
  readonly finish: Locator;
  readonly cancel: Locator;
  /** The question about changes that are not saved. */
  readonly question: Locator;
  /** Opens the guide to the stage. */
  readonly walkthrough: Locator;
  /** The panel of the guide. */
  readonly guide: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.name = page.getByRole('textbox', { name: 'Stage name' });
    this.content = page.getByRole('textbox', {
      name: 'Create or edit content',
    });
    const { editing } = new ProtocolShell(page);
    this.finish = editing.getByRole('button', { name: 'Finished Editing' });
    this.cancel = editing.getByRole('button', { name: 'Cancel' });
    this.question = page.getByRole('dialog', {
      name: 'Discard unsaved stage changes?',
    });
    this.walkthrough = page.getByRole('button', {
      name: 'Walkthrough',
      exact: true,
    });
    this.guide = page.getByRole('region').filter({
      has: page.getByRole('button', { name: 'Hide the walkthrough for now' }),
    });
  }

  /** The whole section of the form with this title. */
  section(title: string) {
    return this.#page
      .getByRole('main')
      .locator('[data-section-key]')
      .filter({ has: this.#page.getByRole('heading', { name: title }) });
  }

  /** The part of a section with this field. */
  field(name: string) {
    return this.#page
      .getByRole('main')
      .locator(`[data-field-name="${name}"]`)
      .filter({ visible: true });
  }

  /**
   * The guide is at this step, can be read and used, and marks `target`, or
   * nothing.
   */
  async expectGuideAt(title: string, target: Locator | null) {
    await expect(
      this.guide.getByRole('heading', { name: title }),
    ).toBeVisible();
    const viewport = this.#page.viewportSize();
    if (viewport === null) throw new Error('The page has no fixed size');
    const forward = this.guide.getByRole('button', {
      name: /^(Next|Finish)$/u,
    });
    const menu = this.#page.getByRole('complementary');
    const ring = this.#page.locator('[data-walkthrough-ring]');
    await expect(async () => {
      const panel = await boxOf(this.guide);
      for (const box of [panel, await boxOf(forward)]) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
      }
      if (await menu.isVisible()) {
        expect(overlap(panel, await boxOf(menu))).toBe(false);
      }
      await expect(ring).toHaveCSS('opacity', target === null ? '0' : '1', {
        timeout: 100,
      });
      if (target === null) return;
      const marked = await boxOf(target);
      const drawn = await boxOf(ring);
      expect(drawn.x).toBeCloseTo(marked.x - RING_INSET, 0);
      expect(drawn.y).toBeCloseTo(marked.y - RING_INSET, 0);
      expect(drawn.width).toBeCloseTo(marked.width + 2 * RING_INSET, 0);
      expect(drawn.height).toBeCloseTo(marked.height + 2 * RING_INSET, 0);
      expect(drawn.y).toBeLessThan(viewport.height);
      expect(drawn.y + drawn.height).toBeGreaterThan(0);
    }).toPass({ timeout: 10_000 });
    // Nothing else, such as a toolbar, is drawn over the button.
    await forward.click({ trial: true });
  }

  async guideNext() {
    await this.guide.getByRole('button', { name: 'Next' }).click();
  }

  async guideBack() {
    await this.guide.getByRole('button', { name: 'Back' }).click();
  }

  /** Types a name for the stage, which is then not saved yet. */
  async rename(name: string) {
    await this.name.fill(name);
    await expect(this.finish).toBeVisible();
  }

  async save() {
    await this.finish.click();
    await expect(this.name).toBeHidden();
  }

  async keepEditing() {
    await expect(this.question).toHaveCount(1);
    await this.question.getByRole('button', { name: 'Keep editing' }).click();
    await expect(this.question).toBeHidden();
  }

  async discardAndLeave() {
    await expect(this.question).toHaveCount(1);
    await this.question
      .getByRole('button', { name: 'Discard changes and leave' })
      .click();
  }

  async expectNoQuestion() {
    await expect(this.#page.getByRole('dialog')).toHaveCount(0);
  }
}
