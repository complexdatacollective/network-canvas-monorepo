import { expect, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';

const NAME = 'Care & Support Networks';

test('an opened template fits a small laptop window, and asks for a name before it starts a protocol', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');

  await page.getByRole('button', { name: new RegExp(`^${NAME}`) }).click();
  const card = page.getByRole('region', { name: NAME });
  const use = card.getByRole('button', { name: 'Use this template' });
  await expect(card.getByRole('heading', { name: NAME })).toBeFocused();
  // Only the description and the stages scroll: the button stays in view.
  await expect(use).toBeInViewport({ ratio: 1 });
  const lastStage = card.getByRole('listitem').last();
  await expect(lastStage).not.toBeInViewport();
  await lastStage.scrollIntoViewIfNeeded();
  await expect(lastStage).toBeInViewport();
  await expect(use).toBeInViewport({ ratio: 1 });

  await use.click();
  const dialog = page.getByRole('dialog', { name: 'Name your protocol' });
  await expect(dialog.getByRole('textbox')).toHaveValue(NAME);
  await expect(page).toHaveURL(/\/$/);
  await dialog.getByRole('textbox').fill('My care study');
  await dialog.getByRole('button', { name: 'Create Protocol' }).click();
  await expect(page).toHaveURL(/\/protocol$/);
  expect((await readProtocolJson(page)).name).toBe('My care study');
});

test('the button of a row that is partly out of view opens its menu, not the protocol', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  const names = Array.from({ length: 8 }, (_, index) => `Study ${index + 1}`);
  for (const name of names) {
    await seed(protocol, { id: name, name });
  }
  await page.goto('/');
  await page.getByRole('button', { name: 'See all 8 protocols' }).click();

  const dialog = page.getByRole('dialog', { name: 'Your protocols' });
  const rows = dialog.getByRole('option');
  await expect(rows).toHaveCount(names.length);
  // The first row that the bottom of the scrolled area cuts off.
  const cut = await rows.evaluateAll((options) => {
    let area = options[0]?.parentElement;
    while (area && area.scrollHeight <= area.clientHeight) {
      area = area.parentElement;
    }
    if (!area) throw new Error('The list does not scroll');
    const { bottom } = area.getBoundingClientRect();
    const index = options.findIndex(
      (option) => option.getBoundingClientRect().bottom > bottom,
    );
    // Its button is in view, and the end of the row is not.
    const row = options[index]?.getBoundingClientRect();
    if (!row) throw new Error('No row is cut off');
    area.scrollTop += row.top + row.height * 0.75 - bottom;
    return index;
  });

  await rows.nth(cut).getByRole('button').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
