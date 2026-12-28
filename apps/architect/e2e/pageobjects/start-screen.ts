import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The start screen, whose pages slide over one another: the first page, the
 * page on which a researcher chooses how to create a protocol, the templates,
 * and the saved protocols.
 *
 * Its buttons are found by their place and not by their name, because specs
 * open it in several languages. `start-screen.spec.ts` checks the names, and
 * that the buttons are in this order.
 */
export class StartScreen {
  /** The header that the websites share. It is as wide as what is below it. */
  readonly header: Locator;
  /** The page that is shown, without the one that is on its way out. */
  readonly current: Locator;
  /** The title of the page that is shown. */
  readonly title: Locator;
  /** The buttons of the first page: create, open and the Sample Protocol. */
  readonly choices: Locator;
  /** The list of the saved protocols, on the page for opening one. */
  readonly protocols: Locator;
  /** The list of the templates, whose name is in English in every language. */
  readonly templates: Locator;

  constructor(page: Page) {
    this.header = page.getByRole('banner');
    this.current = page.getByRole('main').locator('> :not([inert])');
    this.title = this.current.getByRole('heading', { level: 1 });
    this.choices = this.current.getByRole('button');
    this.protocols = this.current.getByRole('grid');
    this.templates = this.current.getByRole('list', {
      name: 'Protocol templates',
    });
  }

  /** From the first page to the choice between scratch and a template. */
  async openCreate() {
    await expect(this.choices).toHaveCount(3);
    await this.choices.first().click();
    await expect(this.title).toBeFocused();
  }

  /** From the first page to the templates. */
  async openTemplates() {
    await this.openCreate();
    await this.choices.last().click();
    await expect(this.templates).toBeVisible();
  }

  /** From the first page to the saved protocols, of which there is at least one. */
  async openProtocols() {
    await expect(this.choices).toHaveCount(3);
    await this.choices.nth(1).click();
    await expect(this.protocols).toBeVisible();
  }
}
