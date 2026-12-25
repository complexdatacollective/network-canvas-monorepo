import { expect, type Locator, type Page } from 'playwright/test';

/** The page on which one stage is edited. */
export class StageEditor {
  readonly name: Locator;
  /** The text of an Information stage. */
  readonly content: Locator;
  readonly finish: Locator;
  readonly cancel: Locator;
  /** The question about changes that are not saved. */
  readonly question: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.name = page.getByRole('textbox', { name: 'Stage name' });
    this.content = page.getByRole('textbox', {
      name: 'Create or edit content',
    });
    this.finish = page.getByRole('button', { name: 'Finished Editing' });
    this.cancel = page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Cancel' });
    this.question = page.getByRole('dialog', {
      name: 'Discard unsaved stage changes?',
    });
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
