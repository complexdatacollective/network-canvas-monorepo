import type { Locator, Page } from '@playwright/test';

/**
 * The dialog that the screen has opened, such as a form, a confirmation or an
 * error. Every such dialog has a title, which names it. The interview's
 * toasts and the hints on the Back and Next buttons are dialogs too, named by
 * their words, and can be on screen at the same time, so they are left out:
 * each carries `data-interview-notice`.
 */
export function titledDialog(page: Page): Locator {
  return page
    .getByRole('dialog', { name: /\S/ })
    .and(page.locator(':not([data-interview-notice])'));
}
