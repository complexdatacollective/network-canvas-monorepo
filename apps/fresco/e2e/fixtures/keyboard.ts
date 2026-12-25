import { expect, type Locator } from 'playwright/test';

const MOST_STOPS = 150;

/** Presses Tab until an element has the focus, as a person without a mouse does. */
export async function tabTo(target: Locator) {
  await expect(target).toBeVisible();
  const { keyboard } = target.page();
  for (let stop = 0; stop < MOST_STOPS; stop += 1) {
    if (await target.evaluate((element) => element.matches(':focus'))) return;
    await keyboard.press('Tab');
  }
  throw new Error(`Tab does not reach ${target.toString()}`);
}
