import type { Locator, Page } from '@playwright/test';

/**
 * The dialog that the screen has opened, such as a form, a confirmation or an
 * error. Every such dialog has a title, which names it. The interview's
 * toasts and the hints on the Back and Next buttons are dialogs too, but have
 * no title, so they are left out: they can be on screen at the same time.
 */
export function titledDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: /\S/ });
}
