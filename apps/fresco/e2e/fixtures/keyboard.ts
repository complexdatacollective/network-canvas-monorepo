import { expect, type Locator } from 'playwright/test';

const MOST_STOPS = 150;

/** Presses Tab until an element has the focus, as a person without a mouse does. */
export async function tabTo(target: Locator, focused = ':focus') {
  await expect(target).toBeVisible();
  const { keyboard } = target.page();
  for (let stop = 0; stop < MOST_STOPS; stop += 1) {
    if (
      await target.evaluate(
        (element, selector) => element.matches(selector),
        focused,
      )
    ) {
      return;
    }
    await keyboard.press('Tab');
  }
  throw new Error(`Tab does not reach ${target.toString()}`);
}

/**
 * Moves the focus to a button of a toolbar. Tab reaches only one button of a
 * toolbar, and the arrow keys reach the others.
 */
export async function moveInToolbar(toolbar: Locator, target: Locator) {
  await tabTo(toolbar, ':focus-within');
  await expect(target).toBeVisible();
  const { keyboard } = target.page();
  const count = await toolbar.getByRole('button').count();
  for (let stop = 0; stop < count; stop += 1) {
    if (await target.evaluate((element) => element.matches(':focus'))) return;
    await keyboard.press('ArrowRight');
  }
  throw new Error(`The arrow keys do not reach ${target.toString()}`);
}
