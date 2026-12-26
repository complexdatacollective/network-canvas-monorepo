import type { Locator } from 'playwright/test';

import { expect, test } from '../fixtures/app';
import { createDraft, stageNames } from '../fixtures/db';
import { SMALL_STUDY } from '../fixtures/protocols';
import { boxOf } from '../pageobjects/StageEditor';

// Much of the interface is still in English in this language until the
// translation pass before a release, so names of controls are not used here.
test('a protocol can be edited in Arabic, with the menu on the right', async ({
  page,
  db,
}) => {
  const lineageId = await createDraft(db, SMALL_STUDY);
  await page.goto(`/dashboard/protocols/${lineageId}/draft/stages`);
  await page.getByRole('combobox', { name: /^Interface language/u }).click();
  await page.getByRole('option', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  const menu = page.getByRole('complementary');
  const card = page
    .getByRole('main')
    .getByRole('button', { name: /^\u2068?Welcome/u });
  const expectMirrored = async (content: Locator) => {
    const [menuBox, contentBox] = [await boxOf(menu), await boxOf(content)];
    expect(menuBox.x).toBeGreaterThan(contentBox.x + contentBox.width);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  };
  await expect(card).toBeVisible();
  await expectMirrored(card);

  await card.focus();
  await page.keyboard.press('Enter');
  const name = page
    .getByRole('main')
    .getByRole('textbox')
    .and(page.locator('[name="label"]'));
  await expect(name).toHaveValue('Welcome');
  await expectMirrored(name);
  await name.fill('مرحبا');
  await page.getByRole('toolbar').locator('button[type="submit"]').click();
  await expect(name).toBeHidden();
  await expect
    .poll(() => stageNames(db, lineageId))
    .toEqual(['Consent', 'Finish Interview', 'مرحبا']);
  await page.reload();
  await expect(
    page.getByRole('main').getByRole('button', { name: /^\u2068?مرحبا/u }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});
