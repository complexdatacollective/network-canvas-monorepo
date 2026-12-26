import { expect, type Locator, type Page } from 'playwright/test';

import { StageEditor } from './StageEditor';

/** The branching map of the stages. */
export class StagesMap {
  readonly #page: Page;
  readonly #map: Locator;

  constructor(page: Page) {
    this.#page = page;
    this.#map = page.getByRole('region', { name: 'Map of the stages' });
  }

  card(stage: string) {
    return this.#map.getByRole('button', {
      name: new RegExp(
        `^${stage.replaceAll(/[()]/gu, String.raw`\$&`)}, `,
        'u',
      ),
    });
  }

  /** The point before a stage with skip logic, where the path divides. */
  decision(stage: string) {
    return this.#map.getByRole('button', {
      name: `Skip logic of “${stage}”`,
      exact: true,
    });
  }

  addAfter(stage: string) {
    return this.#map.getByRole('button', {
      name: `Add a stage after “${stage}”`,
    });
  }

  /** The names of the stages, in the order of the map. */
  async expectStages(...names: string[]) {
    await expect(
      this.#map.getByRole('button', { name: /^More actions for “/u }),
    ).toHaveCount(names.length);
    for (const [index, name] of names.entries()) {
      await expect(
        this.#map
          .getByRole('button', { name: /^More actions for “/u })
          .nth(index),
      ).toHaveAccessibleName(`More actions for “${name}”`);
    }
  }

  async openStage(stage: string) {
    await this.card(stage).focus();
    await this.#page.keyboard.press('Enter');
    const editor = new StageEditor(this.#page);
    await expect(editor.name).toBeVisible();
    return editor;
  }

  /** Chooses an item in the menu of a stage, with the pointer. */
  async choose(stage: string, item: string | RegExp) {
    await this.#map
      .getByRole('button', { name: `More actions for “${stage}”` })
      .click();
    await this.#page.getByRole('menuitem', { name: item }).click();
  }

  /** Chooses an item in the menu of the stage that has the focus. */
  async chooseWithKeyboard(item: string) {
    await this.#page.keyboard.press('Shift+F10');
    const entry = this.#page.getByRole('menuitem', { name: item });
    await expect(entry).toBeVisible();
    await expect(async () => {
      await this.#page.keyboard.press('ArrowDown');
      await expect(entry).toBeFocused({ timeout: 100 });
    }).toPass();
    await this.#page.keyboard.press('Enter');
  }

  /** Chooses the interface of a stage that is being added. */
  async chooseInterface(name: string) {
    await this.#page
      .getByRole('dialog', { name: 'Select an Interface Type' })
      .getByRole('button', { name })
      .click();
    const editor = new StageEditor(this.#page);
    await expect(editor.name).toBeVisible();
    return editor;
  }

  /** A place where the stage that is being moved can go. */
  place(name: string) {
    return this.#map.getByRole('button', { name, exact: true });
  }

  async deleteStage(stage: string) {
    await this.choose(stage, 'Delete stage');
    await this.#page
      .getByRole('dialog', { name: `Delete “${stage}”?` })
      .getByRole('button', { name: 'Delete stage' })
      .click();
  }
}
