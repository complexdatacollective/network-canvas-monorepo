import type { Locator, Page } from '@playwright/test';
import JSZip from 'jszip';

import { expect, test } from '../fixtures/architect-test.js';
import { emptyProtocol } from '../fixtures/seed.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import { StartScreen } from '../pageobjects/start-screen.js';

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

/** Opens the start screen, and from its first page the templates. */
const gotoTemplates = async (page: Page) => {
  await page.goto('/');
  await new StartScreen(page).openTemplates();
};

/** One of the buttons of the start screen, by how its name begins. */
const choice = (page: Page, name: string) =>
  page.getByRole('main').getByRole('button', { name: startsWith(name) });

const FILE_NAME = 'From a file';

/**
 * A protocol file without resources, because WebKit under Playwright cannot
 * store those.
 */
const protocolFile = async () => {
  const zip = new JSZip();
  zip.file(
    'protocol.json',
    JSON.stringify({ ...emptyProtocol(), name: FILE_NAME }),
  );
  return {
    name: `${FILE_NAME}.netcanvas`,
    mimeType: 'application/octet-stream',
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
  };
};

const expectFileOpened = async (page: Page) => {
  await expect(page).toHaveURL(/\/protocol$/);
  await expect(
    page.getByRole('textbox', { name: 'Protocol name' }),
  ).toHaveValue(FILE_NAME);
};

const title = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true });

const back = (page: Page) =>
  page.getByRole('button', { name: 'Back', exact: true });

const wall = (page: Page) =>
  page.getByRole('list', { name: 'Protocol templates' });

/** The button of a card that is closed, and that no open card covers. */
const template = (page: Page, name: string) =>
  wall(page).getByRole('button', { name: startsWith(name) });

// While the card grows its text can scroll, and is then a region of that name too.
const openTemplate = (page: Page, name: string) =>
  page.getByRole('region', { name }).and(page.locator('[data-open-text]'));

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

test('the first page offers three ways into a protocol', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading')).toHaveText([
    'Design your network interview',
  ]);
  // The order that `StartScreen` relies on.
  await expect(new StartScreen(page).choices).toHaveText([
    /^Create a new protocol/,
    /^Open an existing protocol/,
    /^Open the Sample Protocol/,
  ]);
  await expect(filter(page)).toHaveCount(0);
  await expect(wall(page)).toHaveCount(0);
});

test('the header has a way past it, and the menus of the websites in new tabs', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  await choice(page, 'Create a new protocol').click();
  await expect(title(page, 'How do you want to start?')).toBeFocused();
  const { header } = new StartScreen(page);
  await expect(header).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);

  // The page stays, although its place is in the browser's history.
  const address = page.url();
  await header.getByRole('link', { name: 'Skip to main content' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(title(page, 'How do you want to start?')).toBeVisible();
  expect(page.url()).toBe(address);
  await page.keyboard.press('Tab');
  await expect(back(page)).toBeFocused();

  const software = header.getByRole('button', { name: 'Software' });
  await software.click();
  await expect(
    page.getByRole('link', { name: 'Interviewer', exact: true }),
  ).toHaveAttribute('target', '_blank');
  // Architect is there too, but it does not open another Architect: its only
  // link is the logo, which leads to the first page.
  const logo = page.getByRole('link', { name: 'Architect', exact: true });
  await expect(logo).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(software).toHaveAttribute('aria-expanded', 'false');
  await header.getByRole('button', { name: 'Resources' }).click();
  await expect(
    page.getByRole('link', { name: 'Documentation', exact: true }),
  ).toHaveAttribute('target', '_blank');
  await page.keyboard.press('Escape');

  await logo.click();
  await expect(title(page, 'Design your network interview')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(title(page, 'How do you want to start?')).toBeVisible();
});

for (const notice of ['with', 'without'] as const) {
  test(`all of the menu of the header can be reached in a low window ${notice} the notice about installing Architect`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await page.goto('/');
    const install = page.getByRole('status', { name: 'Install Architect' });
    await expect(install).toBeVisible();
    if (notice === 'without') {
      await install.getByRole('button', { name: 'Dismiss' }).click();
      await expect(install).toHaveCount(0);
    }
    const { header } = new StartScreen(page);
    await header.getByRole('button', { name: 'Open site navigation' }).click();
    const menu = header.getByRole('navigation');
    await expect(menu.getByRole('link').first()).toBeVisible();
    // The language is in the last row. With the menu scrolled to its end, and
    // nothing else scrolled, all of the control is in the window and nothing
    // covers it.
    const language = menu.getByRole('combobox', {
      name: /^Interface language:/,
    });
    await expect(language).toHaveText('English');
    const inReach = await menu.evaluate((links) => {
      const box = links.parentElement;
      const control = links.querySelector('[role="combobox"]');
      if (!box || !control) throw new Error('The menu has no language control');
      box.scrollTop = box.scrollHeight;
      const { left, right, top, bottom } = control.getBoundingClientRect();
      const [middle, centre] = [(top + bottom) / 2, (left + right) / 2];
      // Its corners are round, so these are the middles of its edges.
      return [
        [left + 8, middle],
        [right - 8, middle],
        [centre, top + 4],
        [centre, bottom - 4],
      ].map(([x = 0, y = 0]) =>
        control.contains(document.elementFromPoint(x, y)),
      );
    });
    expect(inReach).toEqual([true, true, true, true]);
    await language.click();
    await expect(
      page.getByRole('dialog', { name: 'Interface language' }),
    ).toBeVisible();
  });
}

test('each page takes the focus, and Back gives it to the button that opened the page', async ({
  architectPage: page,
  seed,
}) => {
  await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
  await page.goto('/');

  await choice(page, 'Create a new protocol').click();
  await expect(title(page, 'How do you want to start?')).toBeFocused();
  // One page at a time: the one before it is gone.
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  const { choices } = new StartScreen(page);
  await expect(choices).toHaveCount(3);
  await expect(choices.nth(0)).toHaveAccessibleName('Back');
  await expect(choices.nth(1)).toHaveText(/^Start from scratch/);
  await expect(choices.nth(2)).toHaveText(/^Use a template/);
  await choice(page, 'Use a template').click();
  await expect(title(page, 'Choose a template')).toBeFocused();

  await back(page).click();
  await expect(choice(page, 'Use a template')).toBeFocused();
  await expect(title(page, 'How do you want to start?')).toBeVisible();
  await back(page).click();
  await expect(choice(page, 'Create a new protocol')).toBeFocused();
  await expect(title(page, 'Design your network interview')).toBeVisible();

  // The same with the keyboard, on the way to the saved protocols.
  await choice(page, 'Open an existing protocol').focus();
  await page.keyboard.press('Enter');
  await expect(title(page, 'Open a protocol')).toBeFocused();
  await back(page).focus();
  await page.keyboard.press('Enter');
  await expect(choice(page, 'Open an existing protocol')).toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

test('the buttons of the browser turn the pages, and lead back to the one that a protocol was opened from', async ({
  architectPage: page,
  seed,
}) => {
  await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
  await page.goto('/');
  await new StartScreen(page).openTemplates();
  await page.goBack();
  await expect(choice(page, 'Use a template')).toBeFocused();
  await page.goBack();
  await expect(choice(page, 'Create a new protocol')).toBeFocused();
  await page.goForward();
  await expect(title(page, 'How do you want to start?')).toBeFocused();
  await expect(page).toHaveURL(/\/new$/);
  await page.goForward();
  await expect(title(page, 'Choose a template')).toBeFocused();
  await expect(page).toHaveURL(/\/new\/template$/);
  await back(page).click();
  await back(page).click();
  await expect(choice(page, 'Create a new protocol')).toBeFocused();
  await expect(page).toHaveURL(/:\d+\/$/);

  await choice(page, 'Open an existing protocol').click();
  await page.getByRole('gridcell', { name: /Study/ }).click();
  await expect(page).toHaveURL(/\/protocol$/);
  // Leaving a protocol leads to the first page, and the page before the
  // protocol is one step further back.
  await page.goBack();
  await page.getByTestId('dialog-primary').click();
  await expect(title(page, 'Design your network interview')).toBeVisible();
  await page.goBack();
  await expect(title(page, 'Open a protocol')).toBeVisible();
  await expect(page).toHaveURL(/\/open$/);
});

test('every page can be opened by its address, and leads back to the first page', async ({
  architectPage: page,
}) => {
  await page.goto('/new/template');
  await expect(title(page, 'Choose a template')).toBeVisible();
  await page.reload();
  await expect(title(page, 'Choose a template')).toBeVisible();
  await back(page).click();
  await expect(title(page, 'How do you want to start?')).toBeVisible();
  await expect(page).toHaveURL(/\/new$/);
  await back(page).click();
  await expect(title(page, 'Design your network interview')).toBeVisible();
  await page.goto('/open');
  await expect(title(page, 'Open a protocol')).toBeVisible();
});

test('the protocol that was edited last opens from the first page', async ({
  architectPage: page,
  seed,
}) => {
  await seed(emptyProtocol(), { name: 'Rural Carers Study' });
  await page.goto('/');
  const recent = choice(page, 'Continue editing');
  await expect(recent).toContainText('Rural Carers Study');
  // As wide as the three choices above it.
  const [first, last, card] = await Promise.all([
    boxOf(choice(page, 'Create a new protocol')),
    boxOf(choice(page, 'Open the Sample Protocol')),
    boxOf(recent),
  ]);
  expect(card.y).toBeGreaterThan(first.y + first.height);
  expect(card.x).toBeCloseTo(first.x, 0);
  expect(card.x + card.width).toBeCloseTo(last.x + last.width, 0);
  await recent.click();
  await expect(page).toHaveURL(/\/protocol$/);
  await expect(
    page.getByRole('textbox', { name: 'Protocol name' }),
  ).toHaveValue('Rural Carers Study');
});

test('the second half of a double click does nothing on the page that the first half opened', async ({
  architectPage: page,
  seed,
}) => {
  await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
  // The page counts how often it opens the file picker. The event of the
  // browser comes too late to show that nothing has opened it.
  await page.addInitScript(() => {
    HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
      if (this.type === 'file') {
        const { dataset } = document.documentElement;
        dataset.pickers = String(Number(dataset.pickers ?? 0) + 1);
      }
      HTMLElement.prototype.click.call(this);
    };
  });
  const pickers = () =>
    page.evaluate(() => Number(document.documentElement.dataset.pickers ?? 0));
  await page.goto('/');
  const tile = await boxOf(choice(page, 'Open an existing protocol'));
  const at = { x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 };
  await page.mouse.click(at.x, at.y);
  await expect(title(page, 'Open a protocol')).toBeFocused();
  // The card that opens the file picker is under the cursor now.
  await expect(
    choice(page, 'Choose a file').and(page.locator(':hover')),
  ).toHaveCount(1);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(title(page, 'Open a protocol')).toBeVisible();
  expect(await pickers()).toBe(0);
  // The same click works when it is the first of its own.
  await Promise.all([
    page.waitForEvent('filechooser'),
    page.mouse.click(at.x, at.y),
  ]);
  expect(await pickers()).toBe(1);
});

test('with nothing saved, opening an existing protocol goes straight to the file picker', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    choice(page, 'Open an existing protocol').click(),
  ]);
  await expect(title(page, 'Design your network interview')).toBeVisible();
  await picker.setFiles(await protocolFile());
  await expectFileOpened(page);
});

test('lists every saved protocol, and opens another from a file', async ({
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
  await choice(page, 'Open an existing protocol').click();

  const rows = page
    .getByRole('grid', { name: 'Your protocols' })
    .getByRole('gridcell');
  await expect(rows).toHaveCount(names.length);
  for (const name of names) {
    await expect(rows.filter({ hasText: name })).toContainText(
      `The description of ${name}`,
    );
  }
  for (const part of [
    page.getByText('Your protocols are saved only on this device.'),
    page.getByRole('button', { name: 'Clear all locally saved protocols' }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  // The longer explanation follows the last protocol.
  const guide = page.getByRole('link', {
    name: 'saving and backing up your work',
  });
  await guide.scrollIntoViewIfNeeded();
  await expect(guide).toBeInViewport({ ratio: 1 });
  await expect(filter(page)).toHaveCount(0);

  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    choice(page, 'Choose a file').click(),
  ]);
  await picker.setFiles(await protocolFile());
  await expectFileOpened(page);
});

test('the page of the saved protocols stays, and keeps the focus, when the last one is deleted', async ({
  architectPage: page,
  seed,
}) => {
  await seed(loadAllInterfacesFixture().protocol, { name: 'Only Study' });
  await page.goto('/');
  await choice(page, 'Open an existing protocol').click();
  await page.getByRole('button', { name: 'Actions for Only Study' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click();

  await expect(
    page.getByRole('heading', { name: 'You have no saved protocols yet' }),
  ).toBeVisible();
  await expect(page.getByRole('grid')).toHaveCount(0);
  // There is nothing left to clear.
  await expect(
    page.getByRole('button', { name: 'Clear all locally saved protocols' }),
  ).toHaveCount(0);
  await expect(title(page, 'Open a protocol')).toBeFocused();
});

test('a file that is dropped on any page of the start screen opens', async ({
  architectPage: page,
}) => {
  const { name, buffer } = await protocolFile();
  const file = { name, base64: buffer.toString('base64') };
  const start = new StartScreen(page);
  for (const open of [
    async () => {},
    () => start.openCreate(),
    () => start.openTemplates(),
  ]) {
    await page.goto('/');
    await expect(title(page, 'Design your network interview')).toBeVisible();
    await open();
    const dataTransfer = await page.evaluateHandle((dropped) => {
      const bytes = Uint8Array.from(atob(dropped.base64), (character) =>
        character.charCodeAt(0),
      );
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], dropped.name));
      return transfer;
    }, file);
    for (const type of ['dragenter', 'dragover', 'drop']) {
      await start.title.dispatchEvent(type, { dataTransfer });
    }
    await expectFileOpened(page);
  }
});

test('filters the templates, and only on their own page', async ({
  architectPage: page,
}) => {
  await gotoTemplates(page);
  await expect(wall(page).getByRole('button')).toHaveCount(TEMPLATES.length);
  const count = page.getByText(/of 9 templates$/);
  await expect(count).toHaveCount(0);
  await filter(page).click();
  await page.getByRole('option', { name: 'Family pedigree' }).click();
  await expect(count).toHaveText('1 of 9 templates');
  await expect(
    wall(page).getByRole('button', { name: /Matches the filter$/ }),
  ).toHaveAccessibleName(/^Colored Eco-Genetic Relationship Map/);

  await back(page).click();
  await expect(count).toHaveCount(0);
  await expect(filter(page)).toHaveCount(0);
});

/** Where an element is drawn, in pixels of the window. */
const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${locator.toString()} is not drawn`);
  return box;
};

/** Pixels between the compasses and the words beside them. */
const CLEAR_OF_WORDS = 24;

for (const locale of ['en', 'ar']) {
  test.describe(`the first page in the language ${locale}`, () => {
    test.use({ locale });

    for (const [width, height] of [
      [1024, 768],
      [1180, 820],
      [1280, 720],
      [1440, 900],
      [820, 1180],
    ] as const) {
      for (const saved of ['with', 'without'] as const)
        test(`fits a window of ${width} by ${height} ${saved} a saved protocol, with the drawing beside or below the words`, async ({
          architectPage: page,
          seed,
        }) => {
          if (saved === 'with') {
            await seed(emptyProtocol(), { name: 'Rural Carers Study' });
          }
          await page.setViewportSize({ width, height });
          await page.goto('/');
          await expect(page.locator('html')).toHaveAttribute('lang', locale);
          const {
            header,
            current,
            title: headline,
            choices,
          } = new StartScreen(page);
          await expect(choices).toHaveCount(saved === 'with' ? 4 : 3);
          await page.evaluate(() => document.fonts.ready);

          // Everything is in the window, clear of the header above it and of the
          // toolbar below it.
          const bar = await boxOf(header);
          const toolbar = await boxOf(page.getByRole('toolbar'));
          const words = [
            headline,
            ...(await choices.all()),
            // The hint gives way to the card of the saved protocol.
            ...(saved === 'without' ? [current.getByRole('paragraph')] : []),
          ];
          for (const part of words) {
            await expect(part).toBeInViewport({ ratio: 1 });
            const box = await boxOf(part);
            expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
            expect(box.y + box.height).toBeLessThanOrEqual(toolbar.y);
          }

          // Letters of an Arabic line reach further above and below it.
          if (locale === 'ar') {
            for (const part of [
              headline,
              choices.first().locator('span').nth(1),
            ]) {
              const spacing = await part.evaluate((element) => {
                const { lineHeight, fontSize } = getComputedStyle(element);
                return (
                  Number.parseFloat(lineHeight) / Number.parseFloat(fontSize)
                );
              });
              expect(spacing).toBeGreaterThan(1.3);
            }
          }

          // Nothing scrolls: neither the window nor anything in it.
          expect(
            await page.evaluate(() =>
              Array.from(document.querySelectorAll('html, main, main *'))
                .filter((element) => {
                  const { overflowX, overflowY } = getComputedStyle(element);
                  const root = element === document.documentElement;
                  const scrolls = (overflow: string) =>
                    root || overflow === 'auto' || overflow === 'scroll';
                  return (
                    (scrolls(overflowY) &&
                      element.scrollHeight > element.clientHeight) ||
                    (scrolls(overflowX) &&
                      element.scrollWidth > element.clientWidth)
                  );
                })
                .map(({ outerHTML }) => outerHTML.slice(0, 200)),
            ),
          ).toEqual([]);

          // The compasses stay clear of the words, They
          // are the last two of the eight levels of the drawing, each
          // of which is on a canvas of its own.
          const levels = current.locator('.paper-level > canvas');
          await expect(levels).toHaveCount(8);
          const compasses = await levels.evaluateAll((canvases) =>
            canvases.slice(-2).map((canvas) => {
              const box = canvas.getBoundingClientRect();
              // The canvas is 8 of the 600 units of the drawing larger than the
              // drawing on it, on each side.
              const level = canvas.parentElement?.getBoundingClientRect();
              const room = ((level?.width ?? 0) * 8) / 600;
              return {
                x: box.x + room,
                y: box.y + room,
                width: box.width - 2 * room,
                height: box.height - 2 * room,
              };
            }),
          );
          for (const part of words) {
            const box = await boxOf(part);
            const nearest = Math.min(
              ...compasses.map((piece) =>
                Math.max(
                  piece.x - box.x - box.width,
                  box.x - piece.x - piece.width,
                  piece.y - box.y - box.height,
                  box.y - piece.y - piece.height,
                ),
              ),
            );
            expect(nearest, part.toString()).toBeGreaterThan(CLEAR_OF_WORDS);
          }
        });
    }
  });
}

test('the small drawings stay clear of the words and the picture when the language turns the page round, or the window changes', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto('/');
  await expect(title(page, 'Design your network interview')).toBeVisible();
  /** The pixels drawn in all, and those on the title or on the picture. */
  const drawn = () =>
    page.evaluate(() => {
      const heading = document.querySelector('h1')?.getBoundingClientRect();
      const level = document.querySelector('.paper-level');
      const canvas = document.querySelector<HTMLCanvasElement>(
        '.paper-scene canvas:not(.paper-level *)',
      );
      const ctx = canvas?.getContext('2d');
      if (!heading || !level || !canvas || !ctx) throw new Error('No page');
      const own = canvas.getBoundingClientRect();
      const box = level.getBoundingClientRect();
      const isRtl = getComputedStyle(canvas).direction === 'rtl';
      const [x, y, r] = [
        box.x + box.width * (isRtl ? 1 - 384 / 600 : 384 / 600),
        box.y + (box.height * 356) / 510,
        (box.width * 287) / 600,
      ];
      const { data, width } = ctx.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const scale = canvas.width / own.width;
      const count = { all: 0, covering: 0 };
      for (let index = 3; index < data.length; index += 4) {
        if (!data[index]) continue;
        const pixel = (index - 3) / 4;
        const left = own.x + (pixel % width) / scale;
        const top = own.y + Math.floor(pixel / width) / scale;
        count.all += 1;
        if (
          Math.hypot(left - x, top - y) < r ||
          (left > heading.left &&
            left < heading.right &&
            top > heading.top &&
            top < heading.bottom)
        ) {
          count.covering += 1;
        }
      }
      return { isDrawn: count.all > 100, covering: count.covering };
    });
  const clear = { isDrawn: true, covering: 0 };
  await expect.poll(drawn).toEqual(clear);

  await page.getByRole('combobox', { name: /^Interface language:/ }).click();
  await page
    .getByRole('dialog', { name: 'Interface language' })
    .getByRole('option', { name: /^العربية/ })
    .click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect.poll(drawn).toEqual(clear);

  await page.setViewportSize({ width: 1900, height: 1200 });
  await expect.poll(drawn).toEqual(clear);
});

test('in a window that is too low for a page, every control can still be reached', async ({
  architectPage: page,
  seed,
}) => {
  await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  // A click scrolls to the control, and fails if anything covers it there. It
  // also scrolls what a researcher cannot scroll, which is ruled out here.
  const reachAll = async (names: readonly string[]) => {
    for (const name of names) {
      const control = choice(page, name);
      await control.click({ trial: true });
      const outOfReach = await control.evaluate((element) => {
        for (let box = element.parentElement; box; box = box.parentElement) {
          const { overflowY } = getComputedStyle(box);
          if (box.scrollTop > 0 && overflowY === 'hidden') return box.outerHTML;
        }
        return null;
      });
      expect(outOfReach, name).toBeNull();
    }
  };
  await reachAll(['Open the Sample Protocol', 'Create a new protocol']);
  await choice(page, 'Open an existing protocol').click();
  await expect(title(page, 'Open a protocol')).toBeFocused();
  await reachAll([
    'Clear all locally saved protocols',
    'Actions for Study',
    'Choose a file',
  ]);
  await back(page).click();
  await choice(page, 'Create a new protocol').click();
  await expect(title(page, 'How do you want to start?')).toBeFocused();
  await reachAll(['Start from scratch']);
  await choice(page, 'Use a template').click();
  await expect(title(page, 'Choose a template')).toBeFocused();
  await reachAll(TEMPLATES.toReversed());
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);
  await card.getByRole('button', { name: 'Use this template' }).click({
    trial: true,
  });
  await card.getByRole('button', { name: 'Close the preview' }).click();
  await expect(template(page, NAME)).toBeFocused();
  await back(page).click();
  await expect(title(page, 'How do you want to start?')).toBeVisible();
});

/** The words that are broken over two lines, without a hyphen. */
const brokenWords = (locator: Locator) =>
  locator.evaluate((element) => {
    const broken: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const { 0: word, index } of (node.textContent ?? '').matchAll(
        /\S+/g,
      )) {
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        const lines = new Set(
          Array.from(range.getClientRects(), ({ top }) => Math.round(top)),
        );
        if (lines.size > 1) broken.push(word);
      }
    }
    return broken;
  });

/** How much wider the content of an element is than the element. */
const overflow = (locator: Locator) =>
  locator.evaluate((element) => element.scrollWidth - element.clientWidth);

for (const [width, height] of [
  [320, 256],
  [427, 267],
  [512, 320],
  [320, 640],
  [390, 844],
] as const) {
  test(`the words of the first page fit their tiles in a window of ${width} by ${height}`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const { title: headline, choices } = new StartScreen(page);
    await expect(choices).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready);
    expect(await brokenWords(headline)).toEqual([]);
    for (const tile of await choices.all()) {
      expect(await overflow(tile), await tile.innerText()).toBe(0);
      expect(await brokenWords(tile)).toEqual([]);
      // A longer word, as other languages have, does not run out of the tile.
      const label = tile.locator('span').nth(1);
      await label.evaluate((element) => {
        element.textContent = 'Voorbeeldprotocolverzameling openen';
      });
      expect(await overflow(tile)).toBe(0);
    }
  });
}

for (const [width, height, language] of [
  [768, 1024, 'en'],
  [820, 1180, 'en'],
  [768, 1024, 'fr'],
  [1024, 768, 'ar'],
] as const) {
  test.describe(`a window of ${width} by ${height} in the language ${language}`, () => {
    test.use({ locale: language });
    test('has Back at the start of the line of the title on every page', async ({
      architectPage: page,
      seed,
    }) => {
      await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
      await page.setViewportSize({ width, height });
      await page.goto('/');
      const start = new StartScreen(page);
      const bar = await boxOf(start.header);
      const goBack = start.current
        .getByRole('button')
        .filter({ has: page.locator('.lucide-arrow-left') });
      const isOnTheLine = async () => {
        const button = await boxOf(goBack);
        const heading = await boxOf(start.title);
        expect(button.y + button.height / 2).toBeCloseTo(
          heading.y + heading.height / 2,
          0,
        );
        const [edge, barEdge] =
          language === 'ar'
            ? [button.x + button.width, bar.x + bar.width]
            : [button.x, bar.x];
        expect(edge).toBeCloseTo(barEdge, 0);
        expect(await brokenWords(start.title)).toEqual([]);
      };
      await start.openProtocols();
      await isOnTheLine();
      await goBack.click();
      await start.openTemplates();
      await isOnTheLine();
      // The number of matching templates takes room as well.
      await start.current.getByRole('combobox').click();
      await page.getByRole('option').nth(3).click();
      await expect(start.current.locator('[data-dimmed]')).toHaveCount(8);
      await isOnTheLine();
      await goBack.click();
      await expect(start.choices).toHaveCount(3);
      await isOnTheLine();
    });
  });
}

for (const [width, height] of [
  [320, 640],
  [427, 267],
  [390, 844],
  [700, 800],
  [768, 1024],
  [1280, 540],
  [1440, 900],
] as const) {
  test(`the drawings on the two large cards are clear of the text in a window of ${width} by ${height}`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    if (height < 600) {
      // It leaves no room for anything else in so low a window.
      await page
        .getByRole('status', { name: 'Install Architect' })
        .getByRole('button', { name: 'Dismiss' })
        .click();
    }
    await new StartScreen(page).openCreate();
    const card = choice(page, 'Use a template');
    const [text, drawings] = await card.evaluate((element) => {
      const words = Array.from(element.children).at(-1);
      if (!words) throw new Error('The card has no text');
      const range = document.createRange();
      range.selectNodeContents(words);
      return [
        Math.max(...Array.from(range.getClientRects(), ({ bottom }) => bottom)),
        Array.from(element.querySelectorAll('[data-template]'), (drawing) =>
          drawing.getBoundingClientRect(),
        )
          .filter(({ height: drawn }) => drawn > 0)
          .map(({ top }) => top),
      ] as const;
    });
    for (const top of drawings) expect(top).toBeGreaterThanOrEqual(text);
    // They give way only on a card that is low for the size of its text.
    const box = await boxOf(card);
    const em = await card.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
    const isLow = box.height < (box.width < 24 * em ? 22 : 19) * em;
    expect(drawings).toHaveLength(isLow ? 0 : 3);
  });
}

for (const [width, height, visible] of [
  [960, 540, 2],
  [768, 700, 2],
  // Beside the card, where the list scrolls sooner than the page does.
  [1024, 600, 1],
] as const) {
  test(`at least ${visible} of the saved protocols can be read at once in a window of ${width} by ${height}`, async ({
    architectPage: page,
    seed,
  }) => {
    const { protocol } = loadAllInterfacesFixture();
    for (const name of ['Study 1', 'Study 2', 'Study 3', 'Study 4']) {
      await seed(protocol, { id: name, name });
    }
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const start = new StartScreen(page);
    await start.openProtocols();
    const rows = start.protocols.getByRole('gridcell');
    await expect(rows).toHaveCount(4);
    // To the end of the page, which leaves the list where it was.
    await page
      .getByRole('button', { name: 'Clear all locally saved protocols' })
      .scrollIntoViewIfNeeded();
    for (let index = 0; index < visible; index += 1) {
      await expect(rows.nth(index)).toBeInViewport({ ratio: 0.9 });
    }
  });
}

test.describe('on a phone', () => {
  test.use({ locale: 'fr' });

  for (const [width, height] of [
    [390, 844],
    [320, 640],
  ] as const) {
    test(`the page of the saved protocols scrolls, and shows all of it, at ${width} by ${height}`, async ({
      architectPage: page,
      seed,
    }) => {
      const { protocol } = loadAllInterfacesFixture();
      const names = ['Study 1', 'Study 2', 'Study 3'];
      for (const name of names) await seed(protocol, { id: name, name });
      await page.setViewportSize({ width, height });
      await page.goto('/');
      const start = new StartScreen(page);
      await start.openProtocols();
      const rows = start.protocols.getByRole('gridcell');
      await expect(rows).toHaveCount(names.length);
      // Nothing between the list and the page scrolls or cuts the list off.
      const cutOff = await start.protocols.evaluate((list) => {
        const inner: string[] = [];
        for (
          let box = list.parentElement;
          box && !box.parentElement?.parentElement?.matches('main');
          box = box.parentElement
        ) {
          if (box.scrollHeight > box.clientHeight + 1) {
            inner.push(`${box.scrollHeight} px in ${box.clientHeight} px`);
          }
        }
        return inner;
      });
      expect(cutOff).toEqual([]);
      const guide = start.current.getByRole('paragraph').getByRole('link');
      await guide.scrollIntoViewIfNeeded();
      await expect(guide).toBeInViewport({ ratio: 1 });

      // The button is the last thing on the page.
      const clear = start.current.getByRole('button').last();
      await clear.scrollIntoViewIfNeeded();
      await expect(clear).toBeInViewport({ ratio: 1 });
      await expect(clear).toHaveCSS('white-space', 'normal');
      expect(await overflow(clear)).toBe(0);
    });
  }
});

test('the name of a template is never smaller than its description', async ({
  architectPage: page,
}) => {
  await gotoTemplates(page);
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    const sizes = await wall(page)
      .locator('.paper-text')
      .evaluateAll((texts) =>
        texts.map((text) =>
          Array.from(
            text.querySelectorAll('[lang="en"], [lang="en"] + span'),
            (part) => Number.parseFloat(getComputedStyle(part).fontSize),
          ),
        ),
      );
    expect(sizes).toHaveLength(TEMPLATES.length);
    for (const [index, [name = 0, description = 0]] of sizes.entries()) {
      expect(description).toBeGreaterThan(0);
      expect(name, `${TEMPLATES[index]} at ${width}`).toBeGreaterThan(
        description,
      );
    }
  }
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
      await gotoTemplates(page);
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
  await gotoTemplates(page);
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
  await expect
    .poll(() => tabStopsOnWall(page))
    .toEqual([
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
  await gotoTemplates(page);
  await template(page, NAME).click();
  await expect(openTemplate(page, NAME)).toBeVisible();
  await expect
    .poll(() => tabStopsOnWall(page))
    .toEqual([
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
  await gotoTemplates(page);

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
  await gotoTemplates(page);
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
  // At this size the text of a card is close enough to a drawing to limit it.
  await page.setViewportSize({ width: 1280, height: 720 });
  await gotoTemplates(page);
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

  // The page is still the one with the templates.
  await page.reload();
  await expect(cards).toHaveCount(TEMPLATES.length);
  await expect.poll(drawingHeights).toEqual(switched);
});

test('the content of every page is as wide as the header', async ({
  architectPage: page,
  seed,
}) => {
  await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  const start = new StartScreen(page);
  const bar = await boxOf(start.header);
  expect(bar.width).toBeCloseTo(1600, 0);
  expect(bar.x).toBeCloseTo(160, 0);
  const end = bar.x + bar.width;
  // The header has no edges of its own: the logo and the version are at them.
  const logo = await boxOf(
    start.header.getByRole('link', { name: 'Architect', exact: true }),
  );
  expect(logo.x).toBeCloseTo(bar.x, 0);
  const links = await boxOf(start.header.getByRole('navigation'));
  expect(links.x + links.width).toBeCloseTo(end, 0);

  // The first page only begins there, because the drawing is beside it.
  expect((await boxOf(start.title)).x).toBeCloseTo(bar.x, 0);
  await start.openCreate();
  expect((await boxOf(back(page))).x).toBeCloseTo(bar.x, 0);
  expect((await boxOf(choice(page, 'Start from scratch'))).x).toBeCloseTo(
    bar.x,
    0,
  );
  const useATemplate = await boxOf(choice(page, 'Use a template'));
  expect(useATemplate.x + useATemplate.width).toBeCloseTo(end, 0);
  await choice(page, 'Use a template').click();
  const cards = await boxOf(wall(page));
  expect(cards.x).toBeCloseTo(bar.x, 0);
  expect(cards.x + cards.width).toBeCloseTo(end, 0);
});

test('Escape closes a template from the other side of the page, but not from under a dialog or a list', async ({
  architectPage: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoTemplates(page);
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);

  const use = card.getByRole('button', { name: 'Use this template' });
  await use.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Name your protocol' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeVisible();
  await expect(use).toBeFocused();

  await filter(page).click();
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(card).toBeVisible();

  await expect(filter(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  // The closed card can be reached again, but does not take the focus.
  await expect(template(page, NAME)).toBeVisible();
  await expect(filter(page)).toBeFocused();
});

for (const { menu, link, width } of [
  { menu: 'Open site navigation', link: 'Documentation', width: 390 },
  { menu: 'Software', link: 'Interviewer', width: 1440 },
]) {
  test(`Escape closes the menu “${menu}” of the header, and not the template behind it`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoTemplates(page);
    await template(page, NAME).click();
    const card = openTemplate(page, NAME);
    await expect(card).toBeVisible();

    await page.getByRole('button', { name: menu, exact: true }).click();
    const item = page.getByRole('link', { name: link }).first();
    await expect(item).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(item).toBeHidden();
    await expect(card).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
  });
}

test('a closed template takes the focus back when a click left it on no control', async ({
  architectPage: page,
}) => {
  await gotoTemplates(page);
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);
  await expect(card.getByRole('heading', { name: NAME })).toBeFocused();

  // A click on plain text takes the focus from the heading and gives it to no
  // control. Safari does the same for a click on any button, also the one that
  // closes.
  await card.getByRole('paragraph').first().click();
  await expect(page.locator(':focus')).toHaveCount(0);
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
    await gotoTemplates(page);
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

/**
 * Expects that nothing cuts off the shadow of the nearest element around this
 * one that has a shadow, or of this one.
 */
const expectWholeShadow = async (locator: Locator) => {
  const sides = await locator.evaluate((element) => {
    let container: Element | null = element;
    while (container && getComputedStyle(container).boxShadow === 'none') {
      container = container.parentElement;
    }
    if (!container) throw new Error('The container has no shadow');
    // How far the visible part of the shadow reaches beyond each side of the
    // container: half of the blur, beyond which it is too faint to be seen.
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
      clearance.below = Math.min(clearance.below, outer.bottom - inner.bottom);
      clearance.left = Math.min(clearance.left, inner.left - outer.left);
      clearance.right = Math.min(clearance.right, outer.right - inner.right);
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
};

for (const width of [1440, 1000]) {
  test(`the shadow of the container of the saved protocols is not cut off at ${width} px`, async ({
    architectPage: page,
    seed,
  }) => {
    await seed(loadAllInterfacesFixture().protocol, { name: 'Study' });
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await new StartScreen(page).openProtocols();
    await expectWholeShadow(page.getByRole('grid', { name: 'Your protocols' }));
  });
}

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [1000, 900],
  [390, 844],
] as const) {
  test(`the shadow of an open template in the last corner is not cut off in a window of ${width} by ${height}`, async ({
    architectPage: page,
  }) => {
    await page.setViewportSize({ width, height });
    await gotoTemplates(page);
    const last = 'Colored Eco-Genetic Relationship Map (CEGRM)';
    await template(page, last).click();
    await expect(page.getByRole('heading', { name: last })).toBeFocused();
    await expectWholeShadow(
      wall(page).locator('li[data-open] .paper-ground-shadow'),
    );
  });
}

test('the Sample Protocol asks for a name before it opens', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  await choice(page, 'Open the Sample Protocol').click();
  const dialog = page.getByRole('dialog', { name: 'Name your protocol' });
  await expect(dialog.getByRole('textbox')).toHaveValue('Sample Protocol');
  await expect(page).toHaveURL(/\/$/);
  await dialog.getByRole('textbox').fill('My sample');
  await dialog.getByRole('button', { name: 'Create Protocol' }).click();
  await expect(page).toHaveURL(/\/protocol$/);
  expect((await readProtocolJson(page)).name).toBe('My sample');
});

test('a template asks for a name before it starts a protocol', async ({
  architectPage: page,
}) => {
  await gotoTemplates(page);
  await template(page, NAME).click();
  const card = openTemplate(page, NAME);
  await expect(card.getByRole('heading', { name: NAME })).toBeFocused();
  await card.getByRole('button', { name: 'Use this template' }).click();
  const dialog = page.getByRole('dialog', { name: 'Name your protocol' });
  await expect(dialog.getByRole('textbox')).toHaveValue(NAME);
  await expect(page).toHaveURL(/\/new\/template$/);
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
  await new StartScreen(page).openProtocols();

  const rows = page
    .getByRole('grid', { name: 'Your protocols' })
    .getByRole('gridcell');
  await expect(rows).toHaveCount(names.length);
  // The first row whose button is not in view yet, whatever the height of the
  // list is.
  const cut = await rows.evaluateAll((options) => {
    let area = options[0]?.parentElement;
    while (area && area.scrollHeight <= area.clientHeight) {
      area = area.parentElement;
    }
    if (!area) throw new Error('The list does not scroll');
    const { bottom } = area.getBoundingClientRect();
    const index = options.findIndex(
      (option) =>
        (option.querySelector('button')?.getBoundingClientRect().bottom ?? 0) >
        bottom,
    );
    // It is scrolled until its button is just in view, and its end is not.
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
  await expect(page).toHaveURL(/\/open$/);
});
