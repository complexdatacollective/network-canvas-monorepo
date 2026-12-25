import { expect, type Locator, type Page } from 'playwright/test';

/** The frame around every page of a protocol: its menu and its toolbars. */
export class ProtocolShell {
  readonly menu: Locator;
  /** Leaves the protocol. */
  readonly allProtocols: Locator;
  readonly publish: Locator;
  readonly preview: Locator;
  readonly askToEdit: Locator;
  readonly startEditing: Locator;
  readonly editHere: Locator;
  readonly undo: Locator;
  readonly redo: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.menu = page.getByRole('complementary');
    this.allProtocols = this.menu.getByRole('link', { name: 'All protocols' });
    this.publish = this.menu.getByRole('button', { name: 'Publish' });
    this.preview = this.menu.getByRole('button', {
      name: /^Preview( this stage)?$/u,
    });
    this.askToEdit = this.menu.getByRole('button', { name: 'Ask to edit' });
    this.startEditing = this.menu.getByRole('button', {
      name: 'Start editing',
    });
    this.editHere = this.menu.getByRole('button', {
      name: 'Edit here instead',
    });
    this.undo = page.getByRole('button', { name: 'Undo', exact: true });
    this.redo = page.getByRole('button', { name: 'Redo', exact: true });
  }

  async open(lineageId: string, place = 'draft/stages') {
    await this.#page.goto(`/dashboard/protocols/${lineageId}/${place}`);
    await expect(this.menu).toBeVisible();
  }

  /** Opens a page of the protocol with its link in the menu. */
  async choose(
    name:
      | 'Overview'
      | 'Stages'
      | 'Codebook'
      | 'Resources'
      | 'Languages'
      | 'Summary'
      | 'Details',
  ) {
    await this.menu
      .getByRole('link', { name: new RegExp(`^${name}`, 'u') })
      .click();
    await expect(
      this.#page.getByRole('heading', { level: 1, name, exact: true }),
    ).toBeVisible();
  }

  async expectEditing() {
    await expect(this.publish).toBeVisible();
    await expect(this.publish).not.toHaveAttribute('aria-disabled', 'true');
  }

  /** Another person edits, so this one can only view the draft. */
  async expectFollowing(username: string) {
    await expect(
      this.menu.getByText(`${username} is editing, so you can only view`),
    ).toBeVisible();
  }

  async expectSaved() {
    await expect(this.menu.getByText('Saved', { exact: true })).toBeVisible();
  }
}
