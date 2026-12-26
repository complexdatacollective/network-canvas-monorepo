import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import type { Page } from 'playwright/test';

import { expect } from './app';

// Storybook's accessibility addon brings axe with it.
const addon = createRequire(import.meta.url).resolve(
  '@storybook/addon-a11y/package.json',
);
const SOURCE = createRequire(addon).resolve('axe-core/axe.min.js');

// A colour is measured only after what appeared has stopped fading in.
const AUDIT = `
  Promise.allSettled(
    document.getAnimations()
      .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)
      .map(({ finished }) => finished),
  ).then(() => axe.run(document, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
  })).then(({ violations }) =>
    violations.flatMap(({ id, nodes }) =>
      nodes.map(({ html, failureSummary }) =>
        [id, html, failureSummary].join(' '),
      ),
    ),
  )`;

/** Checks the page as it is now against WCAG 2.2, levels A and AA. */
export async function expectAccessible(page: Page, name: string) {
  await page.evaluate(await readFile(SOURCE, 'utf8'));
  const violations = await page.evaluate<string[]>(AUDIT);
  expect.soft(violations, name).toEqual([]);
}
