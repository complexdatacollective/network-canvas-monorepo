import type { Page } from '@playwright/test';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';
import {
  createProtocolObjectId,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { emptyProtocol } from '../fixtures/seed.js';
import {
  loadAllInterfacesFixture,
  stageIdOfType,
} from '../helpers/load-fixture.js';
import { readProtocolJson, readStageJson } from '../helpers/read-store.js';
import { StagePreview } from '../pageobjects/preview.js';
import { writeHeadingAndText } from '../pageobjects/rich-text.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { StagesMap } from '../pageobjects/stages-map.js';
import { StartScreen } from '../pageobjects/start-screen.js';

test.use({ locale: 'es-MX' });

/** The language control of the header, whatever language it currently names. */
function languageSwitcher(page: Page) {
  return page.getByRole('combobox', {
    name: /^Interface language:/,
  });
}

function languagePopover(page: Page) {
  return page.getByRole('dialog', {
    name: /^(Idioma de la interfaz|Interface language)$/,
  });
}

// Each option's accessible name is its autonym.
const OPTION_NAMES: Record<string, RegExp> = {
  '__automatic': /^(Automático|Automatic)\b/,
  'en': /^English$/,
  'en-GB': /^English \(UK\)/,
  'es': /^Español/,
  'zh-Hans': /^简体中文/,
  'zh-Hant': /^繁體中文/,
  'de': /^Deutsch/,
  'nl': /^Nederlands/,
  'pt-BR': /^Português \(Brasil\)/,
  'it': /^Italiano/,
  'fr': /^Français/,
  'ar': /^العربية/,
};

async function selectLanguage(page: Page, locale: string) {
  await languageSwitcher(page).click();
  const popover = languagePopover(page);
  await popover.getByRole('option', { name: OPTION_NAMES[locale] }).click();
  await expect(popover).toBeHidden();
}

test('negotiates regional Spanish before interaction, persists a choice, and restores automatic mode', async ({
  architectPage: page,
  seed,
}) => {
  // The bar of an open protocol, which names the language beside the globe.
  await seed(emptyProtocol(), { name: 'Research_Name_1' });
  await gotoProtocol(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  const switcher = languageSwitcher(page);
  await expect(switcher).toHaveText(/^Español$/);
  await expect(switcher.locator('[lang]')).toHaveAttribute('lang', 'es');
  await expect(switcher).toHaveAccessibleName(
    'Interface language: Automático (Español)',
  );
  await switcher.click();
  const popover = languagePopover(page);
  const options = popover.getByRole('option');
  await expect(options).toHaveText([
    /^Automático \(Español\)$/,
    /^English$/,
    /^English \(UK\)$/,
    /^Español$/,
    /^简体中文$/,
    /^繁體中文$/,
    /^Deutsch$/,
    /^Nederlands$/,
    /^Português \(Brasil\)$/,
    /^Italiano$/,
    /^Français$/,
    /^العربية$/,
  ]);
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await expect(
    options.filter({ hasText: /^Español/ }).locator('[lang="es"]'),
  ).toHaveText('Español');
  await options.filter({ hasText: /^English \(UK\)/ }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect(popover).toBeHidden();
  await expect(switcher).toHaveText(/^English \(UK\)$/);
  await expect(switcher).toHaveAccessibleName(
    'Interface language: English (UK)',
  );
  await expect(switcher).toBeFocused();
  await switcher.click();
  await expect(popover).toHaveAccessibleName('Interface language');
  await expect(popover.getByRole('status').last()).toHaveText(
    'Saved on this device.',
  );
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await selectLanguage(page, 'es');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await selectLanguage(page, '__automatic');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(languageSwitcher(page)).toHaveText(/^Español$/);
  await expect(languageSwitcher(page)).toHaveAccessibleName(
    'Interface language: Automático (Español)',
  );
});

test('changes the language from the globe of the start screen, and names it in the menu of a narrow window', async ({
  architectPage: page,
}) => {
  await page.goto('/');
  const switcher = languageSwitcher(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(switcher).toHaveAccessibleName(
    'Interface language: Automático (Español)',
  );
  await expect(switcher).toHaveText('');
  await selectLanguage(page, 'en-GB');
  await expect(switcher).toBeFocused();
  await expect(switcher).toHaveAccessibleName(
    'Interface language: English (UK)',
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');

  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(switcher).toHaveCount(0);
  await page.getByRole('button', { name: 'Open site navigation' }).click();
  await expect(switcher).toHaveText(/^English \(UK\)$/);
  await expect(switcher.locator('[lang]')).toHaveAttribute('lang', 'en-GB');
  await selectLanguage(page, '__automatic');
  await expect(switcher).toHaveText(/^Español$/);
  await expect(switcher.locator('[lang]')).toHaveAttribute('lang', 'es');
});

test('lays Architect out right to left in Arabic, with a protocol name written in Latin script on the same side as the rest', async ({
  architectPage: page,
  seed,
}) => {
  await seed(emptyProtocol(), { name: 'Research_Name_1' });
  await page.goto('/');
  await selectLanguage(page, 'ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  // The link to the community, which is under Resources at this width.
  const resources = page.getByRole('button', { name: 'الموارد' });
  await resources.click();
  await expect(page.getByRole('link', { name: 'المجتمع' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(resources).toHaveAttribute('aria-expanded', 'false');
  await new StartScreen(page).openProtocols();
  // The name is the researcher's own text. It keeps its own reading direction
  // and still starts where the Arabic around it starts.
  const name = page.getByTitle('Research_Name_1');
  await expect(name).toHaveCSS('direction', 'ltr');
  await expect(name).toHaveCSS('text-align', 'right');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('authors an Information stage in Spanish and previews it in the protocol’s language without changing research data', async ({
  architectPage: page,
  seed,
}) => {
  await seed(emptyProtocol(), { name: 'Research_Name_Á1' });
  await gotoProtocol(page);
  // The name of this button is only for screen readers, so it is in English.
  await new StagesMap(page).addAtStart().press('Enter');
  await page.getByRole('button', { name: 'Información', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Nombre de la etapa' }),
  ).toBeVisible();
  await page
    .getByRole('textbox', { name: 'Nombre de la etapa' })
    .fill('Stage_Research_1');
  // The page is one text: a heading, then its words.
  await writeHeadingAndText(
    new StageEditor(page).richText('Texto enriquecido'),
    'Participant_Heading_EN',
    'Participant_Content_EN',
  );
  await page.getByRole('button', { name: 'Finalizar edición' }).click();
  await page.waitForURL('**/protocol');
  const stage = await readStageJson(page, 0);
  // Authored text is saved under the protocol's default language (`en` in
  // `emptyProtocol()`), whatever language Architect itself is shown in.
  expect(stage).toMatchObject({
    type: 'Information',
    label: 'Stage_Research_1',
    // The existing Markdown serializer escapes literal underscores.
    content: {
      en: '# Participant\\_Heading\\_EN\n\nParticipant\\_Content\\_EN',
    },
  });
  const beforeSwitch = await readProtocolJson(page);
  await selectLanguage(page, 'en-GB');
  await expect(new StagesMap(page).card('Stage_Research_1')).toBeVisible();
  await selectLanguage(page, 'es');
  await expect(new StagesMap(page).card('Stage_Research_1')).toBeVisible();
  expect(await readProtocolJson(page)).toEqual(beforeSwitch);
  await new StagesMap(page).openStage('Stage_Research_1');
  const preview = await new StagePreview(page, {
    launch: 'Vista previa',
    settings: 'Ajustes de vista previa',
    nextStep: 'Next Step',
  }).open();
  await expect(preview).toHaveTitle('Vista previa de Architect');
  await expect(preview.locator('html')).toHaveAttribute('lang', 'es');
  await expect(
    preview.getByRole('heading', { name: 'Participant_Heading_EN' }),
  ).toBeVisible();
  await expect(
    preview.getByText('Participant_Content_EN', { exact: true }),
  ).toBeVisible();
  const nextStep = preview.getByTestId('next-button');
  // The button's name is screen reader text, which is English for now.
  await expect(nextStep).toHaveAccessibleName('Next Step');
  await expect(nextStep).toBeVisible();
  // The interview's region carries the protocol's language (`en` here), not
  // the browser's or Architect's.
  await expect(nextStep.locator('xpath=ancestor::*[@lang][1]')).toHaveAttribute(
    'lang',
    'en',
  );

  // The finish screen's button and finished text are the protocol's own text,
  // in its language (English here). The preview's explanation in the
  // confirmation is the preview's own text, which follows the interview's
  // language too, never the browser's (`es-MX` here) or Architect's own.
  // Switching Architect to English mid-preview re-labels the preview window's
  // Architect document but leaves the already open confirmation, the
  // interview's own dialog, as it was, and rewrites neither the authored
  // content nor the protocol.
  await nextStep.click();
  await preview.getByRole('button', { name: 'Finish', exact: true }).click();
  const finish = preview.getByRole('dialog');
  const previewFinishConfirmation =
    'This is a preview, so nothing is saved. Finishing ends this run of the protocol, and you can start it again afterwards.';
  await expect(finish).toContainText(previewFinishConfirmation);
  const dialogId = await finish.getAttribute('id');
  expect(dialogId).toBeTruthy();

  await selectLanguage(page, 'en');
  await expect(preview.locator('html')).toHaveAttribute('lang', 'en');
  await expect(finish).toHaveAttribute('id', dialogId ?? '');
  await expect(finish).toContainText(previewFinishConfirmation);
  await finish.getByRole('button', { name: 'Finish', exact: true }).click();
  // The completed state shows the finish stage's finished text, in the
  // protocol's language.
  await expect(
    preview.getByRole('heading', { name: 'Interview Finished' }),
  ).toBeVisible();
  await expect(
    preview.getByText('Thank you for participating!', { exact: true }),
  ).toBeVisible();
  expect(await readProtocolJson(page)).toEqual(beforeSwitch);
  await preview.close();
});

test('uploads and inspects a resource in Spanish with an unchanged authored filename', async ({
  architectPage: page,
  seed,
}) => {
  await seed(emptyProtocol(), { name: 'Resource_Study_Á1' });
  await page.goto('/protocol/assets');
  await page
    .getByRole('button', { name: 'Upload file' })
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'Research_Map_Á1.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#6ecae8"/></svg>',
      ),
    });
  const library = page.getByRole('grid', { name: 'Resource library' });
  await expect(
    library.getByRole('heading', { name: 'Research_Map_Á1.svg', exact: true }),
  ).toBeVisible();
  await expect(library.getByText('Imagen', { exact: true })).toBeVisible();
  const beforeSwitch = await readProtocolJson(page);
  expect(beforeSwitch.assetManifest).toEqual(
    expect.objectContaining({
      [Object.keys(beforeSwitch.assetManifest ?? {})[0] ?? 'missing']:
        expect.objectContaining({ name: 'Research_Map_Á1.svg', type: 'image' }),
    }),
  );
  await selectLanguage(page, 'en');
  await expect(
    page
      .getByRole('grid', { name: 'Resource library' })
      .getByText('Image', { exact: true }),
  ).toBeVisible();
  expect(await readProtocolJson(page)).toEqual(beforeSwitch);
});

test('updates an open protocol-info table when another tab changes the device language', async ({
  architectPage: page,
  seed,
  context,
}) => {
  await seed(emptyProtocol(), { name: 'Metadata_Study_Á1' });
  await page.goto('/');
  await new StartScreen(page).openProtocols();
  await page
    .getByRole('button', { name: 'Actions for Metadata_Study_Á1' })
    .click();
  await page.getByRole('menuitem', { name: 'Ver más información' }).click();
  const info = page.getByRole('dialog', { name: 'Metadata_Study_Á1' });
  await expect(
    info.getByRole('columnheader', { name: 'Propiedad' }),
  ).toBeVisible();
  await expect(
    info.getByRole('cell', { name: 'Etapas', exact: true }),
  ).toBeVisible();
  const settings = await context.newPage();
  await settings.goto('/');
  await selectLanguage(settings, 'en');
  await expect(
    info.getByRole('columnheader', { name: 'Property' }),
  ).toBeVisible();
  await expect(
    info.getByRole('cell', { name: 'Stages', exact: true }),
  ).toBeVisible();
  await expect(
    info.getByRole('cell', { name: 'Node types', exact: true }),
  ).toBeVisible();
  await expect(
    info.getByRole('heading', { name: 'Metadata_Study_Á1' }),
  ).toBeVisible();
  await settings.close();
});

test('formats printed attribute order and updates linked-list grammar live while preserving protocol data', async ({
  architectPage: page,
  seed,
  context,
}) => {
  // Underscore/hyphen/dot distinguish locale collation from codepoint order.
  const names = ['alpha_name', 'alpha.name', 'alpha-name', 'Isabel'];
  const attributeId = (index: number) => testVariableId(`attribute-${index}`);
  /** A form that opens with authored text and asks for these attributes. */
  const authoredForm = (indexes: readonly number[]) =>
    formOf(
      indexes.map((index) => ({
        id: createProtocolObjectId(),
        variable: attributeId(index),
        prompt: { en: `Authored_prompt_${index}` },
      })),
      { before: '# Authored introduction\n\nAuthored content' },
    );
  const sortStageId = createProtocolObjectId();
  const conjunctionStageId = createProtocolObjectId();
  const protocol = CurrentProtocolSchema.parse(
    withInterfaceText({
      ...emptyProtocol(),
      codebook: {
        ego: {
          variables: Object.fromEntries(
            names.map((name, index) => [
              attributeId(index),
              { name, type: 'text', component: 'Text' },
            ]),
          ),
        },
      },
      stages: [
        {
          id: sortStageId,
          type: 'EgoForm',
          label: 'Authored_sort',
          form: authoredForm(names.map((_, index) => index)),
        },
        {
          id: conjunctionStageId,
          type: 'EgoForm',
          label: 'Authored_conjunction',
          form: authoredForm([0, 3]),
        },
        ...emptyProtocol().stages,
      ],
    }),
  );
  await seed(protocol);
  await page.goto('/protocol/summary');
  const before = await readProtocolJson(page);
  const attributeRow = (stageId: string) =>
    page
      .locator(`#stage-${stageId}`)
      .getByRole('row')
      .filter({
        has: page.getByRole('cell', {
          name: /^(Atributos|Attributes)$/,
          exact: true,
        }),
      });
  await expect(attributeRow(sortStageId)).toHaveCount(1);
  const links = attributeRow(sortStageId).getByRole('link');
  const rows = page.locator('tr[id^="variable-"]');
  await expect(links).toHaveText([
    'alpha_name',
    'alpha-name',
    'alpha.name',
    'Isabel',
  ]);
  await expect(rows).toHaveCount(4);
  expect(
    await rows.evaluateAll((elements) => elements.map((element) => element.id)),
  ).toEqual([
    `variable-${attributeId(0)}`,
    `variable-${attributeId(2)}`,
    `variable-${attributeId(1)}`,
    `variable-${attributeId(3)}`,
  ]);
  await expect(attributeRow(conjunctionStageId)).toHaveCount(1);
  const conjunction = attributeRow(conjunctionStageId)
    .getByRole('cell')
    .filter({ has: page.getByRole('link', { name: 'Isabel', exact: true }) });
  await expect(conjunction).toHaveText('alpha_name e Isabel');
  const settings = await context.newPage();
  await settings.goto('/');
  await selectLanguage(settings, 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(links).toHaveText([
    'alpha_name',
    'alpha-name',
    'alpha.name',
    'Isabel',
  ]);
  expect(
    await links.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('href')),
    ),
  ).toEqual([
    `#variable-${attributeId(0)}`,
    `#variable-${attributeId(2)}`,
    `#variable-${attributeId(1)}`,
    `#variable-${attributeId(3)}`,
  ]);
  expect(
    await rows.evaluateAll((elements) => elements.map((element) => element.id)),
  ).toEqual([
    `variable-${attributeId(0)}`,
    `variable-${attributeId(2)}`,
    `variable-${attributeId(1)}`,
    `variable-${attributeId(3)}`,
  ]);
  await expect(conjunction).toHaveText('alpha_name and Isabel');
  expect(await readProtocolJson(page)).toEqual(before);
  await settings.close();
});

test('renders British spelling in the actual type dialog and in the stage editors', async ({
  architectPage: page,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { assets });
  await page.goto('/protocol/codebook');
  const before = await readProtocolJson(page);
  await selectLanguage(page, 'en-GB');
  await page
    .getByRole('button', { name: 'Create node type', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Create new node type' });
  const name = dialog.getByRole('textbox', { name: 'Node type name' });
  await expect(name).toHaveAccessibleDescription(/"Organisation"/);
  await name.fill('Organization_authored');
  await expect(name).toHaveValue('Organization_authored');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page
    .getByRole('button', { name: 'Discard changes', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  // Two stage editors, because the copy in them is the protocol-builder
  // package's and its British overrides are a catalog of its own: a stage
  // editor reading American English is the failure this catches.
  await page.goto(`/protocol/stage/${stageIdOfType(protocol, 'Narrative')}`);
  await expect(
    page.getByRole('heading', { name: 'Visualisation presets' }),
  ).toBeVisible();
  await page.goto(`/protocol/stage/${stageIdOfType(protocol, 'Geospatial')}`);
  await expect(
    page.getByRole('radiogroup', { name: 'Map outline and selection colour' }),
  ).toBeVisible();
  expect(await readProtocolJson(page)).toEqual(before);
});
