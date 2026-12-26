import { expect, type Locator, type Page } from 'playwright/test';

import { ProtocolShell } from './ProtocolShell';

/** The dialog that publishes the draft. */
export class PublishDialog {
  readonly note: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.note = page.getByRole('textbox', { name: /Version note/u });
  }

  async open() {
    await new ProtocolShell(this.#page).publish.click();
  }

  async expectReady(version: number) {
    await expect(
      this.#page
        .getByRole('dialog')
        .getByRole('button', { name: `Publish version ${version}` }),
    ).toBeEnabled();
  }

  async confirm(version: number) {
    await this.#page
      .getByRole('dialog')
      .getByRole('button', { name: `Publish version ${version}` })
      .click();
  }

  async publish(version: number) {
    await this.open();
    await this.confirm(version);
    await this.expectLive(version);
  }

  async expectLive(version: number) {
    await expect(
      this.#page.getByText(`Version ${version} is live`).first(),
    ).toBeVisible();
    await expect(
      this.#page.getByRole('dialog', { name: /^Publish/u }),
    ).toBeHidden();
    await this.#page.waitForURL(`**/v${version}/overview`);
  }
}
