import { expect, type Locator, type Page } from '@playwright/test';

import { ruleDialog } from './editor-sections/rule-builder.js';

/**
 * The dialog that creates or changes a dynamic attribute: its name, its type,
 * and the value that is chosen from one list or by rules. It is named after
 * the owner of the attribute, such as "the ego" or "Person nodes".
 */
export class DynamicAttributeEditor {
  readonly dialog: Locator;
  private readonly page: Page;

  constructor(page: Page, owner: string) {
    this.page = page;
    this.dialog = page.getByRole('dialog', {
      name: `Dynamic attribute for ${owner}`,
      exact: true,
    });
  }

  name(): Locator {
    return this.dialog.getByRole('textbox', { name: /^Name/ });
  }

  async describe(name: string, type: string): Promise<void> {
    await this.name().fill(name);
    await this.dialog
      .getByRole('combobox', { name: /^Type/ })
      .selectOption({ label: type });
  }

  async dependOnRules(): Promise<void> {
    await this.dialog
      .getByRole('switch', { name: 'This value depends on rules' })
      .click();
  }

  /** The controls that choose a value, in order, once there are `count`. */
  async values(count: 1): Promise<[Locator]>;
  async values(count: 2): Promise<[Locator, Locator]>;
  async values(count: number): Promise<Locator[]> {
    const controls = this.dialog.getByRole('combobox', { name: /^Value/ });
    await expect(controls).toHaveCount(count);
    return Array.from({ length: count }, (_, index) => controls.nth(index));
  }

  async choose(control: Locator, option: string | RegExp): Promise<void> {
    await control.click();
    await this.page.getByRole('option', { name: option }).click();
  }

  async enterNumber(number: string): Promise<void> {
    await this.dialog.getByRole('textbox', { name: /^Value/ }).fill(number);
  }

  /** Starts the first rule of a case, or of a Boolean. */
  async addRule(): Promise<Locator> {
    await this.dialog.getByRole('button', { name: 'Add a rule' }).click();
    const rule = ruleDialog(this.page);
    await expect(rule).toBeVisible();
    return rule;
  }

  saveButton(): Locator {
    return this.dialog.getByRole('button', { name: 'Save', exact: true });
  }

  cancelButton(): Locator {
    return this.dialog.getByRole('button', { name: 'Cancel', exact: true });
  }

  async save(): Promise<void> {
    await this.saveButton().click();
    await expect(this.dialog).toBeHidden();
  }
}
