import { expect, type Locator, type Page } from 'playwright/test';

import type { netcanvas } from '../fixtures/protocols';
import { ProtocolShell } from './ProtocolShell';

type ProtocolFile = Awaited<ReturnType<typeof netcanvas>>;

/** The list of protocols. */
export class ProtocolsPage {
  readonly #page: Page;
  readonly #main: Locator;

  constructor(page: Page) {
    this.#page = page;
    this.#main = page.getByRole('main');
  }

  async open() {
    await this.#page.goto('/dashboard/protocols');
    await expect(
      this.#page.getByRole('heading', { level: 1, name: 'Protocols' }),
    ).toBeVisible();
  }

  /** Chooses a file with the button "Import". */
  async import(file: ProtocolFile) {
    const waiting = this.#page.waitForEvent('filechooser');
    await this.#main.getByRole('button', { name: 'Import' }).last().click();
    await (await waiting).setFiles(file);
  }

  /** The notice about the last import. */
  notice(title: string) {
    return this.#page.getByRole('dialog', { name: title });
  }

  /** Opens a protocol with its name in the list. */
  async openByName(name: string) {
    await this.#main.getByRole('link', { name, exact: true }).click();
  }

  async choose(name: string, item: string | RegExp) {
    await this.openMenu(name);
    await this.#page.getByRole('menuitem', { name: item }).click();
  }

  async openMenu(name: string) {
    await this.#main
      .getByRole('button', { name: `Actions for ${name}` })
      .click();
  }

  /** Opens the draft of a protocol from the list, and edits it. */
  async openDraft(name: string) {
    await this.choose(name, 'Edit draft');
    const shell = new ProtocolShell(this.#page);
    await expect(shell.menu.getByText(name, { exact: true })).toBeVisible();
    await shell.expectEditing();
    return shell;
  }
}
