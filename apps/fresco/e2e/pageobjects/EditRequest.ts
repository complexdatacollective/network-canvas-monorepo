import type { Locator, Page } from 'playwright/test';

/** The question of another person who wants to edit the protocol. */
export class EditRequest {
  readonly question: Locator;

  constructor(page: Page, username: string) {
    this.question = page.getByRole('alertdialog', {
      name: `${username} would like to edit`,
    });
  }

  async handOver() {
    await this.question
      .getByRole('button', { name: 'Save and hand over' })
      .click();
  }

  async keepEditing() {
    await this.question.getByRole('button', { name: 'Keep editing' }).click();
  }
}
