import { expect, type Locator, type Page } from 'playwright/test';

/**
 * The page of a stage whose unsaved changes are kept, because the person cannot
 * edit it now.
 */
export class KeptChanges {
  readonly restore: Locator;
  readonly copy: Locator;
  readonly downloadStage: Locator;
  readonly downloadProtocol: Locator;
  readonly discard: Locator;
  readonly #page: Page;
  readonly #changes: Locator;

  constructor(page: Page) {
    this.#page = page;
    this.#changes = page.getByRole('region', { name: 'Your unsaved changes' });
    this.restore = page.getByRole('button', { name: 'Restore my changes' });
    this.copy = page.getByRole('button', { name: 'Copy the stage' });
    this.downloadStage = page.getByRole('button', {
      name: 'Download the stage',
    });
    this.downloadProtocol = page.getByRole('button', {
      name: 'Download the protocol',
    });
    this.discard = page.getByRole('button', { name: 'Discard my changes' });
  }

  async expectReason(reason: string) {
    await expect(
      this.#page.getByRole('alert', {
        name: `${reason}, and your unsaved changes are kept`,
      }),
    ).toBeVisible();
  }

  async expectChange(setting: string, change: string) {
    await expect(
      this.#changes
        .getByRole('row')
        .filter({ hasText: setting })
        .getByRole('cell')
        .last(),
    ).toHaveText(change);
  }

  async discardAll() {
    await this.discard.click();
    await this.#page
      .getByRole('dialog', { name: 'Discard your changes?' })
      .getByRole('button', { name: 'Discard my changes' })
      .click();
  }
}
