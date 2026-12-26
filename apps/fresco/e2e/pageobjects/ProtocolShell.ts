import { expect, type Locator, type Page } from 'playwright/test';

/** The frame around every page of a protocol: its menu and its bottom bar. */
export class ProtocolShell {
  readonly menu: Locator;
  /** Leaves the protocol. */
  readonly allProtocols: Locator;
  /** The toolbar at the start of the bottom bar. */
  readonly actions: Locator;
  /** The toolbar at the end of the bottom bar. */
  readonly editing: Locator;
  /** Only on the Stages page of the draft. */
  readonly publish: Locator;
  readonly preview: Locator;
  readonly askToEdit: Locator;
  readonly startEditing: Locator;
  readonly editHere: Locator;
  /** Not in the bar while there is nothing to undo or redo. */
  readonly undo: Locator;
  readonly redo: Locator;
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
    this.menu = page.getByRole('complementary');
    this.allProtocols = this.menu.getByRole('link', { name: 'All protocols' });
    this.actions = page.getByRole('toolbar', {
      name: 'Protocol actions',
      exact: true,
    });
    this.editing = page.getByRole('toolbar', { name: 'Editing', exact: true });
    this.publish = this.actions.getByRole('button', { name: 'Publish' });
    this.preview = this.actions.getByRole('button', {
      name: /^Preview( this stage)?$/u,
    });
    this.askToEdit = this.editing.getByRole('button', { name: 'Ask to edit' });
    this.startEditing = this.editing.getByRole('button', {
      name: 'Start editing',
    });
    this.editHere = this.editing.getByRole('button', {
      name: 'Edit here instead',
    });
    this.undo = this.editing.getByRole('button', { name: 'Undo', exact: true });
    this.redo = this.editing.getByRole('button', { name: 'Redo', exact: true });
  }

  async open(lineageId: string, place = 'draft/stages') {
    await this.#page.goto(`/dashboard/protocols/${lineageId}/${place}`);
    await expect(this.menu).toBeVisible();
  }

  /** Opens the Stages page of the draft, for a person who can change it. */
  async openForEditing(lineageId: string) {
    await this.open(lineageId);
    await this.expectEditing();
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

  /** This person can change the draft, whose Stages page is open. */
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
    await expect(
      this.#page.getByRole('status').getByText('Saved', { exact: true }),
    ).toBeVisible();
  }
}
