import type { Page } from '@playwright/test';

import { auditArabicPage } from '@codaco/e2e-helpers/arabic-page-audit';
import { pendingTranslations } from '@codaco/e2e-helpers/pending-translations';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { StagesMap } from '../pageobjects/stages-map.js';

/**
 * Every page of Architect, shown in Arabic with a protocol that uses every
 * interface, checked by `auditArabicPage`: the page is marked Arabic and laid
 * out right to left, no box runs off the window, and no Latin text is left
 * untranslated or shown without its own direction. A message that has no
 * Arabic yet (`pendingTranslations`) is not a fault.
 *
 * The Storybook direction audit checks each component mirrors; this checks
 * the pages as composed, in the translation Architect ships with. The build
 * served here is the production one, where the pseudo-locale `ar-XB` does not
 * exist, so the run is in real Arabic.
 */
test.use({ locale: 'ar' });

/** Latin words Architect shows as they are in every language. */
const UNTRANSLATED = [
  'Network Canvas',
  'Architect',
  'Interviewer',
  'GitHub',
  'Mapbox',
  'API',
  'GeoJSON',
  'Bennett et al',
];

/** The stage editor's name field, as the Arabic catalog names it. */
const STAGE_NAME = 'اسم المرحلة';

const { protocol, assets } = loadAllInterfacesFixture();

type PageCase = {
  name: string;
  /** Whether the researcher has no protocols. */
  firstVisit?: boolean;
  /** Opens the page and waits until everything it shows has loaded. */
  open: (page: Page) => Promise<void>;
};

/** Opens the start screen, whose two tabs are the protocols and the templates. */
const openStartScreen = async (page: Page) => {
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(2);
};

const openTemplates = async (page: Page) => {
  await openStartScreen(page);
  await page.getByRole('tab').last().click();
  // The name of the list is only for screen readers, so it is in English.
  await expect(
    page
      .getByRole('list', { name: 'Protocol templates' })
      .getByRole('button', { expanded: false }),
  ).toHaveCount(9);
};

const PAGES: PageCase[] = [
  {
    name: 'home',
    open: async (page) => {
      await openStartScreen(page);
      await expect(
        page.getByRole('gridcell').filter({ hasText: protocol.name }),
      ).toBeVisible();
    },
  },
  {
    name: 'empty list of protocols',
    firstVisit: true,
    open: async (page) => {
      await openStartScreen(page);
      await page.getByRole('tab').first().click();
      await expect(
        page.getByRole('tabpanel').getByRole('heading', { level: 2 }),
      ).toBeVisible();
    },
  },
  { name: 'templates', open: openTemplates },
  {
    name: 'open template',
    open: async (page) => {
      await openTemplates(page);
      // The template's name is in English in every language.
      await page
        .getByRole('button', { name: /^Care & Support Networks/ })
        .click();
      await expect(
        page.getByRole('region', { name: 'Care & Support Networks' }),
      ).toBeVisible();
    },
  },
  {
    name: 'protocol',
    open: async (page) => {
      await gotoProtocol(page);
      const map = new StagesMap(page);
      await map.expectStages(protocol.stages.map(({ label }) => label));
      await map.waitUntilRevealed();
    },
  },
  {
    name: 'codebook',
    open: async (page) => {
      await page.goto('/protocol/codebook');
      for (const type of Object.values(protocol.codebook.node ?? {})) {
        await expect(
          page.getByRole('heading', { level: 2, name: type.name, exact: true }),
        ).toBeVisible();
      }
    },
  },
  {
    name: 'resource library',
    open: async (page) => {
      await page.goto('/protocol/assets');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      for (const asset of Object.values(protocol.assetManifest ?? {})) {
        await expect(
          page.getByText(asset.name, { exact: true }).first(),
        ).toBeVisible();
      }
    },
  },
  {
    name: 'languages',
    open: async (page) => {
      await page.goto('/protocol/localization');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    },
  },
  {
    name: 'summary',
    open: async (page) => {
      await page.goto('/protocol/summary');
      // The network asset's table renders once its file has been read.
      await expect(page.locator('#asset-roster_data table')).toBeVisible();
    },
  },
  ...protocol.stages.map((stage): PageCase => ({
    name: `${stage.type} stage editor`,
    open: async (page) => {
      await page.goto(`/protocol/stage/${stage.id}`);
      await expect(page.getByRole('textbox', { name: STAGE_NAME })).toHaveValue(
        stage.label,
      );
    },
  })),
];

for (const { name, firstVisit = false, open } of PAGES) {
  test(`the ${name} page reads right to left in Arabic`, async ({
    architectPage: page,
    seed,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (!firstVisit) await seed(protocol, { assets });

    await open(page);
    // Boxes are measured in the Arabic typeface, not a fallback.
    await page.evaluate(() => document.fonts.ready);

    expect(
      await page.evaluate(auditArabicPage, {
        untranslated: UNTRANSLATED,
        pending: pendingTranslations('ar'),
      }),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
}
