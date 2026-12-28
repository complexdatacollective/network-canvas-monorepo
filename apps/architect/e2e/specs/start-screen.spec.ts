import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';

const NAME = 'Care & Support Networks';

/** Every template, in the order of the cards. */
const TEMPLATES = [
  'Transnational Networks',
  'Mental Health Networks',
  'Social Connection & Isolation',
  'Behavioural Influence Networks',
  NAME,
  'Sexual & Injection Risk Networks',
  'Help-Seeking After Intimate Partner Violence',
  'Life Transitions & Turning Points',
  'Colored Eco-Genetic Relationship Map (CEGRM)',
];

const startsWith = (name: string) =>
  new RegExp(`^${name.replaceAll(/[()]/g, String.raw`\$&`)}`);

const tab = (page: Page, name: 'Your protocols' | 'Templates') =>
  page.getByRole('tab', { name });

const wall = (page: Page) =>
  page.getByRole('list', { name: 'Protocol templates' });

/** The button of a card that is closed, and that no open card covers. */
const template = (page: Page, name: string) =>
  wall(page).getByRole('button', { name: startsWith(name) });

const openTemplate = (page: Page, name: string) =>
  page.getByRole('region', { name });

const filter = (page: Page) =>
  page.getByRole('combobox', { name: 'Filter by feature' });

/** The names of the buttons on the wall that Tab stops at, from the filter. */
const tabStopsOnWall = async (page: Page) => {
  await filter(page).focus();
  const stops: string[] = [];
  // More than there can be on the page, so that a trap ends the loop too.
  for (let press = 0; press < 40; press += 1) {
    await page.keyboard.press('Tab');
    // The name of the button, '' for anything else on the wall, such as a
    // description that scrolls, and null outside the wall.
    const name = await wall(page).evaluate((list) => {
      const { activeElement } = document;
      if (!activeElement || !list.contains(activeElement)) return null;
      if (!(activeElement instanceof HTMLButtonElement)) return '';
      return activeElement.ariaLabel ?? activeElement.textContent;
    });
    if (name === null && stops.length > 0) return stops;
    if (!name) continue;
    stops.push(TEMPLATES.find((known) => name.startsWith(known)) ?? name);
  }
  throw new Error(`Tab does not leave the wall: ${stops.join(', ')}`);
};

test('opens the templates on a first visit, with an empty list of protocols beside them', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  await expect(tab(page, 'Templates')).toHaveAttribute('aria-selected', 'true');
  await expect(wall(page).getByRole('button')).toHaveCount(TEMPLATES.length);

  await tab(page, 'Your protocols').click();
  const panel = page.getByRole('tabpanel', { name: 'Your protocols' });
  await expect(
    panel.getByRole('heading', { name: 'You have no saved protocols yet' }),
  ).toBeVisible();
  // There is nothing to clear, and nothing to filter.
  await expect(panel.getByRole('button')).toHaveCount(0);
  await expect(wall(page)).toHaveCount(0);
  await expect(filter(page)).toHaveCount(0);
});

test('opens the protocols when there are any, lists every one, and filters only the templates', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol } = loadAllInterfacesFixture();
  const names = Array.from({ length: 7 }, (_, index) => `Study ${index + 1}`);
  for (const name of names) {
    await seed(
      { ...protocol, description: `The description of ${name}` },
      { id: name, name },
    );
  }
  await page.goto('/');

  await expect(tab(page, 'Your protocols')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const panel = page.getByRole('tabpanel', { name: 'Your protocols' });
  const rows = panel.getByRole('gridcell');
  await expect(rows).toHaveCount(names.length);
  for (const name of names) {
    await expect(rows.filter({ hasText: name })).toContainText(
      `The description of ${name}`,
    );
  }
  await expect(
    panel.getByText('Your protocols are saved only on this device.'),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    panel.getByRole('link', { name: 'saving and backing up your work' }),
  ).toBeInViewport({ ratio: 1 });
  await expect(
    panel.getByRole('button', { name: 'Clear all locally saved protocols' }),
  ).toBeInViewport({ ratio: 1 });
  await expect(filter(page)).toHaveCount(0);

  await tab(page, 'Templates').click();
  await expect(rows).toHaveCount(0);
  await filter(page).click();
  await page.getByRole('option', { name: 'Family pedigree' }).click();
  const count = page.getByText('1 of 9 templates');
  await expect(count).toBeVisible();
  await expect(
    wall(page).getByRole('button', { name: /Matches the filter$/ }),
  ).toHaveAccessibleName(/^Colored Eco-Genetic Relationship Map/);

  await tab(page, 'Your protocols').click();
  await expect(rows).toHaveCount(names.length);
  await expect(count).toHaveCount(0);
  await expect(filter(page)).toHaveCount(0);
});

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1366, height: 650 },
]) {
  for (const notice of ['with', 'without'] as const) {
    test(`an open template fits a window of ${viewport.width} by ${viewport.height} ${notice} the notice about installing Architect`, async ({
      architectPage: page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      const install = page.getByRole('status', { name: 'Install Architect' });
      await expect(install).toBeVisible();
      if (notice === 'without') {
        await install.getByRole('button', { name: 'Dismiss' }).click();
        await expect(install).toHaveCount(0);
      }

      for (const name of TEMPLATES) {
        await template(page, name).click();
        const card = openTemplate(page, name);
        await expect(card.getByRole('heading', { name })).toBeFocused();
        // Neither the window nor an area that scrolls cuts any of them off.
        for (const part of [
          card.getByRole('heading', { name }),
          card.getByRole('button', { name: 'Close the preview' }),
          card.getByRole('button', { name: 'Use this template' }),
        ]) {
          await expect
            .soft(part, `${name}: ${part.toString()}`)
            .toBeInViewport({ ratio: 1, timeout: 1000 });
        }
        await card.getByRole('button', { name: 'Close the preview' }).click();
        await expect(template(page, name)).toBeFocused();
      }
    });
  }
}

test('an open template covers three of the others, and any of the rest opens directly', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const cards = wall(page).locator('> li');
  await expect(cards).toHaveCount(TEMPLATES.length);
  const boxes = () =>
    cards.evaluateAll((all) =>
      all.map((card) => {
        const paper = card.querySelector('[data-paper]');
        if (!paper) throw new Error('A card has no paper');
        const { x, y, width, height } = paper.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
  const closed = await boxes();

  await template(page, NAME).click();
  await expect(openTemplate(page, NAME)).toBeVisible();
  // It grows from the middle of the wall downwards and to the end.
  const beside = [
    'Transnational Networks',
    'Mental Health Networks',
    'Social Connection & Isolation',
    'Behavioural Influence Networks',
    'Help-Seeking After Intimate Partner Violence',
  ];
  await expect(wall(page).getByRole('button', { expanded: false })).toHaveCount(
    beside.length,
  );
  expect(await tabStopsOnWall(page)).toEqual([
    ...beside.slice(0, 4),
    'Close the preview',
    'Use this template',
    ...beside.slice(4),
  ]);

  // The cards beside it stay where they were, and the open one takes the place
  // of four cards and the spaces between them.
  const open = await boxes();
  const at = (list: typeof closed, name: string) => {
    const box = list[TEMPLATES.indexOf(name)];
    if (!box) throw new Error(`${name} has no card`);
    return box;
  };
  for (const name of beside) expect(at(open, name)).toEqual(at(closed, name));
  const first = at(closed, NAME);
  const last = at(closed, 'Colored Eco-Genetic Relationship Map (CEGRM)');
  const card = at(open, NAME);
  expect(card.x).toBeCloseTo(first.x, 0);
  expect(card.y).toBeCloseTo(first.y, 0);
  expect(card.width).toBeCloseTo(last.x + last.width - first.x, 0);
  expect(card.height).toBeCloseTo(last.y + last.height - first.y, 0);

  await template(page, 'Transnational Networks').click();
  await expect(
    openTemplate(page, 'Transnational Networks').getByRole('heading'),
  ).toBeFocused();
  await expect(openTemplate(page, NAME)).toHaveCount(0);
  // It covers the card that was open, and no longer the last one.
  await expect(template(page, NAME)).toHaveCount(0);
  await expect(
    template(page, 'Colored Eco-Genetic Relationship Map (CEGRM)'),
  ).toBeVisible();
});

test('in a low window an open template takes the whole height of two columns', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await template(page, NAME).click();
  await expect(openTemplate(page, NAME)).toBeVisible();
  expect(await tabStopsOnWall(page)).toEqual([
    'Transnational Networks',
    'Behavioural Influence Networks',
    'Close the preview',
    'Use this template',
    'Help-Seeking After Intimate Partner Violence',
  ]);

  // The arrow keys also lead to the templates that it covers.
  await page.getByRole('button', { name: 'Close the preview' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(
    page.getByRole('heading', { name: 'Sexual & Injection Risk Networks' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(
    template(page, 'Sexual & Injection Risk Networks'),
  ).toBeFocused();
  await expect(wall(page).getByRole('button', { expanded: false })).toHaveCount(
    TEMPLATES.length,
  );
});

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

test('the drawings have the same size after a change of the language as after a fresh start in it', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const cards = wall(page).getByRole('listitem');
  const drawingHeights = () =>
    cards.evaluateAll((items) =>
      items.map((item) => {
        const drawing = item.querySelector('.paper-art svg');
        return drawing ? Math.round(drawing.clientHeight) : null;
      }),
    );
  await expect(cards).toHaveCount(TEMPLATES.length);
  await expect.poll(drawingHeights).not.toContain(0);
  const leftToRight = await drawingHeights();
  expect(leftToRight).not.toContain(null);

  await page.getByRole('combobox', { name: /^Interface language:/ }).click();
  await page.getByRole('option', { name: /^العربية/ }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  // The CEGRM drawing is not mirrored, so it has another height in Arabic.
  await expect.poll(drawingHeights).not.toEqual(leftToRight);
  const switched = await drawingHeights();

  await page.reload();
  await expect(cards).toHaveCount(TEMPLATES.length);
  await expect.poll(drawingHeights).toEqual(switched);
});

test('the content is as wide as the window, beside a navigation bar that is not', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  const templates = await wall(page).boundingBox();
  const bar = await page
    .getByRole('banner')
    .locator('> div')
    .first()
    .boundingBox();
  const feedback = await page
    .getByRole('button', { name: 'Feedback' })
    .boundingBox();
  if (!templates || !bar || !feedback) throw new Error('Nothing is drawn');

  expect(bar.width).toBeLessThanOrEqual(1280);
  // Only the padding of the page and of the container is outside the cards.
  expect(1920 - templates.x - templates.width).toBeLessThan(50);
  expect(feedback.x).toBeLessThan(50);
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
  // The closed card can be reached again, but does not take the focus.
  await expect(template(page, NAME)).toBeVisible();
  await expect(create).toBeFocused();
});

test('a closed template takes the focus back when a click left it on no control', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);
  await expect(card.getByRole('heading', { name: NAME })).toBeFocused();

  // A click on plain text puts the focus on the panel around the templates.
  // Safari does the same for a click on any button, also the one that closes.
  await card.getByRole('paragraph').first().click();
  await expect(page.getByRole('tabpanel', { name: 'Templates' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(template(page, NAME)).toBeFocused();
});

test.describe('for a researcher who has not asked for less motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('the artwork of a card moves with the cursor, and its ground does not', async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const card = wall(page)
      .getByRole('listitem')
      .filter({ has: page.getByRole('button', { name: startsWith(NAME) }) });
    const ground = card.locator('[data-paper]');

    const place = () =>
      ground.evaluate((paper) => {
        const box = (element: Element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return [x, y, width, height];
        };
        return {
          ground: box(paper),
          artwork: Array.from(paper.querySelectorAll('svg'), box),
        };
      });

    // The entrance is over when a card is where it was a moment ago, and none
    // of its pieces is still on its way.
    let resting = await place();
    await expect(async () => {
      const before = resting;
      resting = await place();
      expect(resting).toEqual(before);
      expect(
        await card.evaluate(
          (element) =>
            element
              .getAnimations({ subtree: true })
              .filter(({ playState }) => playState !== 'finished').length,
        ),
      ).toBe(0);
      expect(await card.evaluate((element) => element.style.opacity)).toBe('1');
    }).toPass();
    expect(resting.artwork.length).toBeGreaterThan(0);

    // Every place that the ground takes, in each frame from now on.
    await ground.evaluate((paper) => {
      const places = new Set<string>();
      window.__groundPlaces = places;
      const look = () => {
        const { x, y, width, height } = paper.getBoundingClientRect();
        places.add([x, y, width, height].join());
        requestAnimationFrame(look);
      };
      look();
    });

    const [x = 0, y = 0, width = 0, height = 0] = resting.ground;
    /** The furthest that any part of the artwork is from where it rested. */
    const furthest = async () => {
      const { artwork } = await place();
      return Math.max(
        ...artwork.map(([left = 0, top = 0], index) =>
          Math.hypot(
            left - (resting.artwork[index]?.[0] ?? 0),
            top - (resting.artwork[index]?.[1] ?? 0),
          ),
        ),
      );
    };
    for (const [across, down] of [
      [0.1, 0.1],
      [0.9, 0.9],
    ] as const) {
      await page.mouse.move(x + width * across, y + height * down);
      await expect.poll(furthest).toBeGreaterThan(5);
    }
    await page.mouse.move(0, 0);
    await expect.poll(furthest).toBeLessThan(0.01);

    expect(
      await page.evaluate(() => Array.from(window.__groundPlaces ?? [])),
    ).toEqual([resting.ground.join()]);
  });
});

for (const width of [1440, 1000]) {
  test(`the shadow of the container is not cut off at ${width} px`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const sides = await page
      .getByRole('tabpanel', { name: 'Templates' })
      .evaluate((panel) => {
        let container = panel.parentElement;
        while (container && getComputedStyle(container).boxShadow === 'none') {
          container = container.parentElement;
        }
        if (!container) throw new Error('The container has no shadow');
        // How far the visible part of the shadow reaches beyond each side of
        // the container: half of the blur, beyond which it is too faint to be
        // seen.
        const shadows = Array.from(
          getComputedStyle(container).boxShadow.matchAll(
            /(-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px (-?[\d.]+)px/g,
          ),
          ([, x, y, blur, spread]) => {
            const size = Number(spread) + Number(blur) / 2;
            return {
              below: size + Number(y),
              left: size - Number(x),
              right: size + Number(x),
            };
          },
        );
        const clearance = {
          below: Number.POSITIVE_INFINITY,
          left: Number.POSITIVE_INFINITY,
          right: Number.POSITIVE_INFINITY,
        };
        for (let box = container.parentElement; box; box = box.parentElement) {
          if (getComputedStyle(box).overflowY === 'visible') continue;
          box.scrollTop = box.scrollHeight;
          const outer = box.getBoundingClientRect();
          const inner = container.getBoundingClientRect();
          clearance.below = Math.min(
            clearance.below,
            outer.bottom - inner.bottom,
          );
          clearance.left = Math.min(clearance.left, inner.left - outer.left);
          clearance.right = Math.min(
            clearance.right,
            outer.right - inner.right,
          );
        }
        return (['below', 'left', 'right'] as const).map((side) => ({
          side,
          reach: Math.max(...shadows.map((shadow) => shadow[side])),
          clearance: clearance[side],
        }));
      });
    expect(sides).toHaveLength(3);
    for (const { side, reach, clearance } of sides) {
      expect(reach, side).toBeGreaterThan(0);
      expect(clearance, side).toBeGreaterThanOrEqual(reach);
    }
  });
}

test('a template asks for a name before it starts a protocol', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);
  await expect(card.getByRole('heading', { name: NAME })).toBeFocused();
  await card.getByRole('button', { name: 'Use this template' }).click();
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

  const rows = page
    .getByRole('grid', { name: 'Your protocols' })
    .getByRole('gridcell');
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
    // Its button is just in view, and the end of the row is not.
    const row = options[index];
    const button = row?.querySelector('button')?.getBoundingClientRect();
    if (!row || !button) throw new Error('No row is cut off');
    area.scrollTop += button.bottom + 1 - bottom;
    if (row.getBoundingClientRect().bottom < bottom + 8) {
      throw new Error('The end of the row is in view');
    }
    return index;
  });

  // At its lower edge, which a small movement of the row would take away from
  // under the pointer.
  const button = rows.nth(cut).getByRole('button');
  const box = await button.boundingBox();
  if (!box) throw new Error('The button is not shown');
  await button.click({ position: { x: box.width / 2, y: box.height - 4 } });
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
