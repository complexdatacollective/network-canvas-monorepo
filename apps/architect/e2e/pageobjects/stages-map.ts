import { expect, type Locator, type Page } from '@playwright/test';
import { escapeRegExp } from 'es-toolkit';

type Point = { x: number; y: number };

/** How far a place without a line of its own is from the nearest item. */
const BESIDE = 30;

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox({ timeout: 1_000 });
  if (box === null) throw new Error('the element is not on the screen');
  return box;
};

const middleOf = async (locator: Locator): Promise<Point> => {
  const { x, y, width, height } = await boxOf(locator);
  return { x: x + width / 2, y: y + height / 2 };
};

const scrollToMiddle = (locator: Locator) =>
  locator.evaluate((element) =>
    element.scrollIntoView({ block: 'center', behavior: 'instant' }),
  );

/** The map of the stages on the Stages page. */
export class StagesMap {
  /** The frame of the map. A wide drawing scrolls sideways inside it. */
  readonly region: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.region = page.getByRole('region', { name: 'Map of the stages' });
  }

  private button(name: string) {
    return this.region.getByRole('button', { name, exact: true });
  }

  /**
   * The card of a stage, whose name continues with the type of the stage. The
   * comma keeps "Name Generator" apart from "Name Generator Roster".
   */
  card(stage: string) {
    return this.region.getByRole('button', {
      name: new RegExp(`^${escapeRegExp(stage)}, `, 'u'),
    });
  }

  /** The point before a stage with skip logic, where the path divides. */
  decision(stage: string) {
    return this.button(`Skip logic of “${stage}”`);
  }

  menuButton(stage: string) {
    return this.button(`More actions for “${stage}”`);
  }

  addAtStart() {
    return this.button('Add a stage at the start');
  }

  addAfter(stage: string) {
    return this.button(`Add a stage after “${stage}”`);
  }

  /** Every button on the lines that adds a stage. */
  addButtons() {
    return this.region.getByRole('button', { name: /^Add a stage /u });
  }

  /** A place where the stage that is being moved can go. */
  place(name: string) {
    return this.button(name);
  }

  /** The map shows exactly these stages, in this order. */
  async expectStages(stages: readonly string[]) {
    await expect
      .poll(() =>
        this.region
          .getByRole('button', { name: /^More actions for “/u })
          .evaluateAll((buttons) =>
            buttons.map((button) => button.getAttribute('aria-label')),
          ),
      )
      .toEqual(stages.map((stage) => `More actions for “${stage}”`));
  }

  /**
   * Waits until every item has its full size. On the first visit in a session
   * they appear one after another, unless the browser asks for less motion.
   */
  async waitUntilRevealed() {
    await expect
      .poll(() =>
        this.region.getByRole('listitem').evaluateAll((items) => {
          const isRevealed = (item: Element) => {
            if (!(item instanceof HTMLElement)) return false;
            const { opacity, transform } = item.style;
            return (
              ['', '1'].includes(opacity) && ['', 'none'].includes(transform)
            );
          };
          return items.length > 0 && items.every(isRevealed);
        }),
      )
      .toBe(true);
  }

  async openStage(stage: string) {
    await this.waitUntilRevealed();
    await this.card(stage).click();
    await this.page.waitForURL(/\/protocol\/stage\//);
  }

  /** Chooses an item in the menu of a stage. */
  async choose(stage: string, item: string) {
    await this.waitUntilRevealed();
    await this.menuButton(stage).click();
    await this.page.getByRole('menuitem', { name: item, exact: true }).click();
  }

  /** Asks to delete a stage. A dialog follows, which the caller answers. */
  async deleteStage(stage: string) {
    await this.choose(stage, 'Delete stage');
  }

  /** The dialog that asks whether to delete a stage. */
  deleteDialog(stage: string) {
    return this.page.getByRole('dialog', { name: `Delete “${stage}”?` });
  }

  async confirmDelete(stage: string) {
    await this.deleteDialog(stage)
      .getByRole('button', { name: 'Delete stage' })
      .click();
  }

  chooser() {
    return this.page.getByRole('dialog', { name: 'Select an Interface Type' });
  }

  /** Chooses the interface of a stage that is being added. */
  async chooseInterface(name: string) {
    const chooser = this.chooser();
    await chooser
      .getByRole('searchbox', { name: 'Search interfaces' })
      .fill(name);
    await chooser.getByRole('button', { name, exact: true }).press('Enter');
  }

  /** Drags a stage to a place that accepts it, such as "Before “Welcome”". */
  async drag(stage: string, name: string) {
    const place = this.place(name);
    await this.carry(
      stage,
      // The mark takes the place of the button when the place is chosen.
      async () => ((await place.count()) > 0 ? place : this.chosenPlace()),
      ({ y, height }) => y + height / 2,
    );
  }

  /** Drops a stage before the skip logic of another one, which refuses it. */
  async dropBeforeDecision(stage: string, guarded: string) {
    await this.carry(
      stage,
      async () => this.decision(guarded),
      ({ y }) => y - BESIDE,
    );
  }

  /** Drops a stage after the last one, which refuses it. */
  async dropAfterLast(stage: string, last: string) {
    await this.carry(
      stage,
      async () => this.card(last),
      ({ y, height }) => y + height + BESIDE,
    );
  }

  /** The mark on the line where the stage goes when it is dropped now. */
  private chosenPlace() {
    return this.region.locator('[data-map-place]');
  }

  /**
   * Drags a card until the place at the target is marked, and releases it. The
   * target is at the middle of the element that `nextTo` finds, at the height
   * that `heightAt` gives.
   *
   * The page scrolls while the pointer is near its edge, and on a slow machine
   * it goes far past the target before the pointer moves away again. The edge
   * is therefore used only to bring the target into view. Then the target is
   * put in the middle of the page, where the pointer can reach it without any
   * more scrolling.
   */
  private async carry(
    stage: string,
    nextTo: () => Promise<Locator>,
    heightAt: (box: Point & { height: number }) => number,
  ) {
    const target = async (): Promise<Point> => {
      const box = await boxOf(await nextTo());
      return { x: box.x + box.width / 2, y: heightAt(box) };
    };
    await this.waitUntilRevealed();
    const card = this.card(stage);
    await scrollToMiddle(card);
    // Also waits until the card has stopped moving.
    await card.hover();
    const from = await middleOf(card);
    await this.page.mouse.down();
    await this.page.mouse.move(from.x, from.y + 12, { steps: 3 });
    await expect(this.chosenPlace()).toBeAttached();

    const lowest = await this.page.evaluate(() => window.innerHeight - 1);
    const { x, y } = await target();
    if (y < 0 || y > lowest) {
      await this.page.mouse.move(x, y < 0 ? 1 : lowest, { steps: 10 });
      await expect(await nextTo()).toBeInViewport();
      await this.page.mouse.move(x, lowest / 2);
    }
    await expect(async () => {
      await scrollToMiddle(await nextTo());
      const to = await target();
      await this.page.mouse.move(to.x, to.y, { steps: 10 });
      const wanted = await target();
      const chosen = await middleOf(this.chosenPlace());
      expect(Math.abs(chosen.x - wanted.x)).toBeLessThan(5);
      expect(Math.abs(chosen.y - wanted.y)).toBeLessThan(5);
    }).toPass({ timeout: 10_000 });
    await this.page.mouse.up();
  }
}
