import type { Locator, Page } from '@playwright/test';

import { COLOR_THEME_KEY } from '../../src/utils/storageNames.js';
import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { informationProtocol } from '../fixtures/information-page.js';
import { emptyProtocol } from '../fixtures/seed.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { StagePreview } from '../pageobjects/preview.js';
import { StagesMap } from '../pageobjects/stages-map.js';

type Theme = 'light' | 'dark';

/** The button in the header, which says what is chosen now. */
const switcher = (page: Page, choice: Theme | 'system') =>
  page.getByRole('button', { name: `Color theme: ${choice}`, exact: true });

const choose = async (
  page: Page,
  from: Theme | 'system',
  to: 'Light' | 'Dark' | 'System',
) => {
  await switcher(page, from).click();
  await page.getByRole('menuitemradio', { name: to, exact: true }).click();
};

/** Architect's colors, and what it says about them to the browser. */
const expectTheme = async (page: Page, theme: Theme) => {
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', theme);
  // “Only”, because Safari recolors a light page on a dark device otherwise.
  await expect(root).toHaveCSS(
    'color-scheme',
    theme === 'dark' ? 'dark' : /^(?:light only|only light)$/,
  );
};

/** The color of the words, and of the first thing behind them that has one. */
const colorsOf = (locator: Locator) =>
  locator.evaluate((element) => {
    for (
      let behind: Element | null = element;
      behind;
      behind = behind.parentElement
    ) {
      const background = getComputedStyle(behind).backgroundColor;
      if (background !== 'rgba(0, 0, 0, 0)') {
        return { words: getComputedStyle(element).color, background };
      }
    }
    throw new Error('Nothing behind the words has a color');
  });

/** Every value that the attribute has had since the document was created. */
const recordThemes = (page: Page) =>
  page.addInitScript(() => {
    const themes: (string | null)[] = [];
    window.__colorThemes = themes;
    new MutationObserver(() => {
      themes.push(document.documentElement.getAttribute('data-theme'));
    }).observe(document, {
      attributes: true,
      attributeFilter: ['data-theme'],
      subtree: true,
    });
  });

test.describe('on a light device', () => {
  test.use({ colorScheme: 'light' });

  test('keeps a choice of dark, and is dark before the app starts', async ({
    architectPage: page,
  }) => {
    await page.goto('/');
    await expectTheme(page, 'light');
    await choose(page, 'system', 'Dark');
    await expectTheme(page, 'dark');
    await expect(switcher(page, 'dark')).toBeVisible();

    let releaseModule: () => void = () => {
      throw new Error('The module gate was not initialized');
    };
    const moduleGate = new Promise<void>((resolve) => {
      releaseModule = resolve;
    });
    let heldModuleRequests = 0;
    await page.route('**/assets/main-*.js', async (route) => {
      heldModuleRequests += 1;
      await moduleGate;
      await route.continue();
    });
    await recordThemes(page);
    try {
      await page.reload({ waitUntil: 'commit' });
      await expect.poll(() => heldModuleRequests).toBe(1);
      const loading = page.locator('#boot-loader');
      await expect(loading).toBeVisible();
      await expect(page.locator('#root')).toBeEmpty();
      await expectTheme(page, 'dark');
      await expect(loading).toHaveCSS('background-color', 'rgb(19, 19, 46)');
    } finally {
      releaseModule();
      await page.unrouteAll({ behavior: 'wait' });
    }

    await expect(switcher(page, 'dark')).toBeVisible();
    await expectTheme(page, 'dark');
    const themes = await page.evaluate(() => window.__colorThemes ?? []);
    expect(themes.length).toBeGreaterThan(0);
    expect(new Set(themes)).toEqual(new Set(['dark']));
  });

  test('follows the device until a theme is chosen, and again with System', async ({
    architectPage: page,
  }) => {
    await page.goto('/');
    await expect(switcher(page, 'system')).toBeVisible();
    await expectTheme(page, 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expectTheme(page, 'dark');

    await choose(page, 'system', 'Light');
    await expectTheme(page, 'light');
    // A change of the device no longer matters, also after a reload.
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.reload();
    await expect(switcher(page, 'light')).toBeVisible();
    await expectTheme(page, 'light');

    await choose(page, 'light', 'System');
    await expectTheme(page, 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expectTheme(page, 'light');
    expect(
      await page.evaluate((key) => localStorage.getItem(key), COLOR_THEME_KEY),
    ).toBeNull();
  });

  test('changes in every open tab', async ({ architectPage: page }) => {
    await page.goto('/');
    await expect(switcher(page, 'system')).toBeVisible();
    const other = await page.context().newPage();
    await other.goto('/');
    await expect(switcher(other, 'system')).toBeVisible();

    await choose(page, 'system', 'Dark');
    await expectTheme(other, 'dark');
    await expect(switcher(other, 'dark')).toBeVisible();
    await choose(other, 'dark', 'System');
    await expectTheme(page, 'light');
    await expect(switcher(page, 'system')).toBeVisible();
  });
});

test('can be reached in the header of a protocol at every width', async ({
  architectPage: page,
  seed,
}) => {
  await seed(emptyProtocol(), { name: 'Narrow' });
  // The narrowest window that shows the tabs in the bar itself.
  await page.setViewportSize({ width: 1024, height: 700 });
  await gotoProtocol(page);
  const button = switcher(page, 'system');
  await expect(button).toBeVisible();
  const bar = page.locator('header > div').first();
  await expect
    .poll(async () => {
      const [inside, outside] = [
        await button.boundingBox(),
        await bar.boundingBox(),
      ];
      if (!inside || !outside) return null;
      return (
        inside.x > outside.x &&
        inside.x + inside.width < outside.x + outside.width
      );
    })
    .toBe(true);

  // Below that width it is in the menu, with the tabs.
  await page.setViewportSize({ width: 1023, height: 700 });
  await expect(button).toBeHidden();
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await choose(page, 'system', 'Dark');
  await expectTheme(page, 'dark');
});

test.describe('on a dark device', () => {
  test.use({ colorScheme: 'dark' });

  test('is dark, and can be changed, where the browser refuses storage', async ({
    architectPage: page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('Storage is blocked', 'SecurityError');
        },
      });
    });
    await page.goto('/');
    await expect(switcher(page, 'system')).toBeVisible();
    await expectTheme(page, 'dark');
    await choose(page, 'system', 'Light');
    await expectTheme(page, 'light');
    await expect(switcher(page, 'light')).toBeVisible();
  });

  test('keeps the summary on light paper', async ({
    architectPage: page,
    seed,
  }) => {
    const { protocol, assets } = loadAllInterfacesFixture();
    await seed(protocol, { name: 'On paper', assets });
    await page.goto('/protocol/summary');
    const title = page.getByRole('heading', {
      name: 'Protocol Summary',
      level: 1,
    });
    // The table of the roster is the last thing that is read from a file.
    await expect(
      page.locator('#asset-roster_data').getByText('Attributes'),
    ).toBeVisible();

    // What every element of the paper is painted with. A correction for the
    // dark theme must not reach any of them.
    const paint = () =>
      page.locator('.page-break-marker').evaluateAll((pages) =>
        pages
          .flatMap((one) => [one, ...one.querySelectorAll('*')])
          .map((element) => {
            const style = getComputedStyle(element);
            return [
              element.tagName,
              style.color,
              style.backgroundColor,
              style.backgroundImage,
              style.borderTopColor,
              style.borderInlineEndColor,
              style.fill,
              style.stroke,
              style.opacity,
              style.colorScheme,
            ].join(' | ');
          }),
      );
    await expectTheme(page, 'dark');
    const dark = { paper: await paint(), page: await colorsOf(title) };

    await page.emulateMedia({ colorScheme: 'light' });
    await expectTheme(page, 'light');
    expect(dark.paper.length).toBeGreaterThan(1000);
    expect(await paint()).toEqual(dark.paper);
    // The page around the paper does change, so the comparison means something.
    expect(await colorsOf(title)).not.toEqual(dark.page);
  });

  test('shows a preview of the interview as on a light device', async ({
    architectPage: page,
    seed,
  }) => {
    test.slow();
    await seed(informationProtocol('# Welcome\n\nThank you for taking part.'));
    await gotoProtocol(page);
    await new StagesMap(page).openStage('About This Study');
    await expectTheme(page, 'dark');

    const look = async (preview: Page, theme: Theme) => {
      const heading = preview.getByRole('heading', { name: 'Welcome' });
      await expect(heading).toBeVisible();
      // The page around the interview follows the theme, for what is shown
      // before and after it. The interview has colors of its own.
      await expect(preview.locator('html')).toHaveAttribute(
        'data-theme',
        theme,
      );
      const colors = {
        heading: await colorsOf(heading),
        next: await colorsOf(
          preview.getByRole('button', { name: 'Next Step', exact: true }),
        ),
        scheme: await heading.evaluate(
          (element) => getComputedStyle(element).colorScheme,
        ),
      };
      return colors;
    };

    const first = await new StagePreview(page).open();
    const dark = await look(first, 'dark');
    expect(dark.scheme).toBe('dark');
    // Chosen in the menu, because the window that opens has the device's setting.
    await choose(page, 'system', 'Light');
    await expectTheme(page, 'light');
    // A preview that is already open follows the choice too.
    expect(await look(first, 'light')).toEqual(dark);
    await first.close();
    const second = await new StagePreview(page).open();
    expect(await look(second, 'light')).toEqual(dark);
  });
});
