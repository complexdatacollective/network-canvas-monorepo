import { env } from 'node:process';

import type { Page } from 'playwright/test';

import { expect } from './app';

const WITHOUT_FOCUS_RINGS = `
  *:focus-visible, *:has(:focus-visible) { outline: none !important; }
  *:focus-visible { box-shadow: none !important; }
`;

/**
 * Compares the page with the committed picture. Pictures are drawn by the
 * pinned Playwright image on linux/amd64, so other computers do not compare
 * them. Tests that call this have the tag `@visual`.
 */
export async function expectPicture(page: Page, name: string) {
  if (env.E2E_PIXEL_LANE === 'native') {
    throw new Error(`The test of the picture "${name}" needs the tag @visual`);
  }
  if (!env.CI || process.arch !== 'x64') return;
  await page.addStyleTag({ content: WITHOUT_FOCUS_RINGS });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await expect(page).toHaveScreenshot(`${name}.png`);
}
