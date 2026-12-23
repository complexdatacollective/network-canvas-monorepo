import { expect, type Locator, type Page } from '@playwright/test';

import { chooseFromInsertMenu, placeCaretAtEnd } from './rich-text.js';

/**
 * The attributes in a text that participants read: Attribute
 * in the Insert menu and the `{` key, which open the "Insert an attribute"
 * list of the values the text can show, and the pills of the values that
 * it shows.
 *
 * A text is found by the name of its rich text box, within the field that
 * contains it, so the toolbar and pills belong to that text and
 * no other on the page.
 */
export class TextAttributes {
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  field(label: string): Locator {
    return this.page.locator('[data-field-name]').filter({
      has: this.page.getByRole('textbox', { name: label, exact: true }),
    });
  }

  textbox(label: string): Locator {
    return this.field(label).getByRole('textbox', { name: label, exact: true });
  }

  /** Puts the caret at the end of the text. */
  async focusEnd(label: string): Promise<void> {
    await placeCaretAtEnd(this.textbox(label));
  }

  insertButton(label: string): Locator {
    return this.field(label).getByRole('button', {
      name: 'Insert',
      exact: true,
    });
  }

  menu(): Locator {
    return this.page.getByRole('dialog', {
      name: 'Insert an attribute',
      exact: true,
    });
  }

  menuOptions(): Locator {
    return this.menu().getByRole('option');
  }

  /**
   * One group of the menu, such as "Participant, Functions": an entity's
   * attributes, dynamic attributes or functions, the interview's attributes,
   * or the functions that are about no entity.
   */
  menuGroup(name: string | RegExp): Locator {
    return this.menu().getByRole('group', { name, exact: true });
  }

  /** Narrows the open menu to the entries matching `text`. */
  async search(text: string): Promise<void> {
    await this.menu()
      .getByRole('combobox', { name: 'Find an attribute' })
      .fill(text);
  }

  async openMenu(label: string): Promise<void> {
    await chooseFromInsertMenu(this.field(label), /^Attribute/);
    await expect(this.menu()).toBeVisible();
  }

  /** Inserts an entry of the menu at the caret, chosen by click. */
  async insert(label: string, entry: string | RegExp): Promise<void> {
    await this.openMenu(label);
    await this.menu().getByRole('option', { name: entry }).click();
    await expect(this.menu()).toBeHidden();
  }

  /** The pills in the text, one for each value it shows. */
  pills(label: string): Locator {
    return this.textbox(label).locator('[data-inline-value]');
  }

  /**
   * The name that each pill in the text shows, in order. The pill's text
   * also carries a description for screen readers, so the name is read from
   * the pill's own `value`.
   */
  async expectPills(label: string, names: readonly string[]): Promise<void> {
    const pills = this.pills(label).locator('data.variable-pill');
    await expect(pills).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      await expect(pills.nth(index)).toHaveAttribute('value', name);
    }
  }

  /** Chooses the logic of a logic block, in `within`. */
  async chooseLogic(within: Locator, logic: string): Promise<void> {
    await within.getByRole('combobox', { name: 'Logic' }).click();
    await this.page.getByRole('option', { name: logic, exact: true }).click();
    await expect(within.getByRole('combobox', { name: 'Logic' })).toHaveText(
      logic,
    );
  }

  /**
   * Chooses another kind of logic for logic whose versions have wording,
   * confirming that the wording is deleted.
   */
  async chooseLogicDiscardingWording(
    within: Locator,
    logic: string,
  ): Promise<void> {
    await within.getByRole('combobox', { name: 'Logic' }).click();
    await this.page.getByRole('option', { name: logic, exact: true }).click();
    const confirm = this.page.getByRole('dialog', { name: 'Delete wording?' });
    await confirm.getByRole('button', { name: 'Delete wording' }).click();
    await expect(confirm).toBeHidden();
    await expect(within.getByRole('combobox', { name: 'Logic' })).toHaveText(
      logic,
    );
  }

  /** Inserts inline logic at the caret, from the Insert menu. */
  async insertLogic(label: string): Promise<void> {
    await chooseFromInsertMenu(this.field(label), /^Logic Changes/);
  }

  /** The popover that sets up inline logic. */
  logicPopover(): Locator {
    return this.page.getByRole('dialog', { name: 'Logic', exact: true });
  }

  /**
   * The pills of the inline logic in the text. Each is named by its kind
   * and its versions ("Different wording for each answer: happy / sad").
   */
  logicPills(label: string, kind: string): Locator {
    return this.textbox(label).getByRole('button', {
      name: new RegExp(`^${kind}: `),
    });
  }
}
