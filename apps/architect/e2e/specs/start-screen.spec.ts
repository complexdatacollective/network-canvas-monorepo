import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';

const NAME = 'Care & Support Networks';

const template = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}`) });

const openTemplate = (page: Page, name: string) =>
  page.getByRole('region', { name });

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1366, height: 650 },
]) {
  test(`an opened template fills a wall that is only ${viewport.height} px of window high`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await template(page, NAME).click();

    const card = openTemplate(page, NAME);
    // The area that scrolls, which contains the description and the stages.
    const visibleHeight = await card
      .getByRole('list', { name: 'Stages' })
      .evaluate((list) => {
        let area = list.parentElement;
        while (area && getComputedStyle(area).overflowY === 'visible') {
          area = area.parentElement;
        }
        if (!area) throw new Error('The stages do not scroll');
        return area.clientHeight;
      });
    expect(visibleHeight).toBeGreaterThanOrEqual(240);

    // The other cards are out of the accessibility tree and the tab order.
    const wall = page.getByRole('list', { name: 'Protocol templates' });
    await expect(wall.getByRole('button', { expanded: false })).toHaveCount(0);
    await card.getByRole('button', { name: 'Close the preview' }).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(
      page.getByRole('combobox', { name: 'Filter by feature' }),
    ).toBeFocused();

    // The arrow keys open the templates beside it, as they do on a higher wall.
    await card.getByRole('button', { name: 'Close the preview' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(
      page.getByRole('heading', { name: 'Sexual & Injection Risk Networks' }),
    ).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(
      template(page, 'Sexual & Injection Risk Networks'),
    ).toBeFocused();
    await expect(wall.getByRole('button', { expanded: false })).toHaveCount(9);
  });
}

test('the arrow keys move between the templates in the direction of the key', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  // With no card open they move the focus, in three columns.
  await template(page, 'Transnational Networks').focus();
  for (const [key, name] of [
    ['ArrowRight', 'Mental Health Networks'],
    ['ArrowDown', NAME],
    ['ArrowLeft', 'Behavioural Influence Networks'],
    ['ArrowLeft', 'Behavioural Influence Networks'],
    ['ArrowUp', 'Transnational Networks'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(template(page, name)).toBeFocused();
  }
  await expect(
    page.getByRole('button', { name: 'Close the preview' }),
  ).toHaveCount(0);

  // With a card open they open the card beside it.
  await page.keyboard.press('Enter');
  for (const [key, name] of [
    ['ArrowRight', 'Mental Health Networks'],
    ['ArrowDown', NAME],
    ['ArrowLeft', 'Behavioural Influence Networks'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(page.getByRole('heading', { name })).toBeFocused();
    await expect(
      page.getByRole('button', { name: 'Close the preview' }),
    ).toHaveCount(1);
  }
});

test('in two columns the arrow keys go to the card that is drawn there', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto('/');
  const cards = page
    .getByRole('list', { name: 'Protocol templates' })
    .locator('> li');
  await expect(cards).toHaveCount(9);

  // The ninth card has a row of its own, below the eighth.
  await cards.nth(7).getByRole('button').focus();
  await page.keyboard.press('ArrowDown');
  await expect(cards.nth(8).getByRole('button')).toBeFocused();

  // An open card has a row of its own too, and a later card takes its place.
  for (let open = 0; open < 9; open += 1) {
    await cards.nth(open).getByRole('button', { expanded: false }).click();
    const from = open === 0 ? 1 : 0;
    const beside = await cards.evaluateAll((all, index) => {
      const boxes = all.map((card) =>
        card instanceof HTMLElement
          ? { left: card.offsetLeft, top: card.offsetTop }
          : { left: 0, top: 0 },
      );
      return boxes.findIndex(
        ({ left, top }) =>
          top === boxes[index]?.top && left > (boxes[index]?.left ?? 0),
      );
    }, from);
    expect(beside).toBeGreaterThan(0);

    await cards.nth(from).getByRole('button').focus();
    await page.keyboard.press('ArrowRight');
    await expect(cards.nth(beside).getByRole('heading')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(cards.nth(beside).getByRole('button')).toBeFocused();
  }
});

test('Escape closes a template from the other side of the page, but not from under a dialog', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);

  const create = page.getByRole('button', { name: 'Create a blank protocol' });
  await create.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeVisible();

  await expect(create).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
});

for (const width of [1440, 1000]) {
  test(`the shadow of the templates’ container is not cut off at ${width} px`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const room = await page
      .getByRole('region', { name: 'Templates', exact: true })
      .evaluate((container) => {
        // How far the visible part of the shadow reaches below the container:
        // half of the blur, beyond which it is too faint to be seen.
        const lengths = getComputedStyle(container).boxShadow.matchAll(
          /(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/g,
        );
        const reach = Math.max(
          ...Array.from(
            lengths,
            ([, , y, blur, spread]) =>
              Number(y) + Number(spread) + Number(blur) / 2,
          ),
        );
        let clearance = Number.POSITIVE_INFINITY;
        for (let box = container.parentElement; box; box = box.parentElement) {
          if (getComputedStyle(box).overflowY === 'visible') continue;
          box.scrollTop = box.scrollHeight;
          clearance = Math.min(
            clearance,
            box.getBoundingClientRect().bottom -
              container.getBoundingClientRect().bottom,
          );
        }
        return { reach, clearance };
      });
    expect(room.reach).toBeGreaterThan(0);
    expect(room.clearance).toBeGreaterThanOrEqual(room.reach);
  });
}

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
  const rows = dialog.getByRole('gridcell');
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
