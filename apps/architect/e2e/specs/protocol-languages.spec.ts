import type { Locator, Page } from '@playwright/test';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import { testVariableId } from '@codaco/protocol-builder-core/testing/testId';
import { withTestCodebookIds } from '@codaco/protocol-builder/testing/testId';
import {
  createProtocolObjectId,
  type CurrentProtocol,
  CurrentProtocolSchema,
  DEFAULT_FINISH_SESSION_TEXT,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import { expect, gotoProtocol, test } from '../fixtures/architect-test.js';
import { PHOTO_ASSET, PHOTO_FILE } from '../fixtures/information-page.js';
import { emptyProtocol } from '../fixtures/seed.js';
import { informationContent, readProtocolJson } from '../helpers/read-store.js';

/**
 * The Languages page (`/protocol/localization`), which manages the protocol's
 * languages, and the translation table, a dialog over that page
 * (`/protocol/localization?table=open`), where its texts are translated.
 *
 * Seeded with one English stage holding two texts (its name and its page
 * content: a heading and two paragraphs), which are the researcher's own, so there
 * is something to count and translate once a second language joins. Then the
 * finish stage every protocol ends with: its name, closing text and finished
 * text (each screen's heading is part of its markdown), reworded by the
 * researcher, and its three finishing words, all of which Network Canvas
 * supplies, as it does the interview's own words (Back, Continue and the
 * like). A language Network Canvas supplies them in gains them when it is
 * added, reworded or not, so French starts with every text but the
 * researcher's two.
 */
const STAGE_NAME = 'Welcome';

/**
 * The welcome page: a heading, then text of more than one line, so Enter takes
 * a new line in it.
 */
const WELCOME_TEXT_EN =
  '# Welcome to the study\n\nThank you for taking part.\n\nIt takes ten minutes.';

/** The researcher's own texts' rows, named as the stage editor names them. */
const WELCOME_TEXT_ROWS = ['Configure content'];

/**
 * A row's header: the row's name, followed by "Needs translation" while a
 * language shown has no translation of it. `flag` says whether every row must
 * carry the tag (`'tagged'`) or may carry it or not (`'either'`, for a table
 * whose rows differ).
 */
const rowHeaders = (
  names: readonly string[],
  flag: 'tagged' | 'either',
): RegExp[] => {
  const suffix =
    flag === 'tagged' ? 'Needs translation' : '(Needs translation)?';
  return names.map(
    (name) =>
      new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${suffix}$`),
  );
};

/** Each stage text's row in the translation table. */
const STAGE_TEXT_ROWS = [
  ...WELCOME_TEXT_ROWS,
  'Closing screen › Closing text',
  'Finished screen › Finished text',
];

/**
 * Every text's row: the stage texts, then the finish stage's finishing words
 * and the interview's own words, which Network Canvas supplies.
 */
const ALL_TEXT_ROWS = [
  ...STAGE_TEXT_ROWS,
  'Customize built-in wording › Finish button',
  'Customize built-in wording › Confirmation question',
  'Customize built-in wording › If finishing fails',
  'Interview navigation › Exit interview button',
  'Interview navigation › Exit interview explanation',
  'Interview navigation › Back button',
  'Interview navigation › Continue button',
  'Interview navigation › Exit failed message',
  'Interview navigation › Text size field',
  'Interview navigation › Language field',
  'Interviewer controls › Exit review button',
  'Interviewer controls › Exit review question',
  'Interviewer controls › Exit review explanation',
  'Interviewer controls › Show screen question',
  'Interviewer controls › Hidden screen explanation',
  'Interviewer controls › Screen outside the interview path explanation',
  'Interviewer controls › Show screen button',
  'Buttons › Cancel button',
  'Buttons › Copy button',
  'Buttons › Copied message',
  'Messages › Screen could not be displayed message',
  'Messages › Error message',
  'Search › Search field',
  'Search › No results message',
];

/** The finish stage's finishing words, as Network Canvas supplies them. */
const FINISHING_WORDS_EN = {
  finishLabel: { en: 'Finish' },
  finishConfirmation: { en: 'Are you sure you want to finish the interview?' },
  finishFailed: {
    en: 'The interview could not be finished. Please try again. If the problem continues, contact the study organizer.',
  },
};

/** The same words in French, which adding French writes. */
const FINISHING_WORDS_FR = {
  finishLabel: 'Terminer',
  finishConfirmation: 'Voulez-vous vraiment terminer l’entretien ?',
  finishFailed:
    'L’entretien n’a pas pu être terminé. Veuillez réessayer. Si le problème persiste, contactez l’équipe responsable de l’étude.',
};

const WELCOME_STAGE_ID = createProtocolObjectId();

function englishProtocol(): CurrentProtocol {
  return CurrentProtocolSchema.parse(
    withInterfaceText({
      ...emptyProtocol(),
      stages: [
        {
          id: WELCOME_STAGE_ID,
          type: 'Information',
          label: STAGE_NAME,
          content: { en: WELCOME_TEXT_EN },
        },
        {
          id: createProtocolObjectId(),
          type: 'FinishSession',
          label: 'End',
          mode: 'confirmation',
          content: { en: '# All done\n\nThanks again.' },
          finishedContent: { en: '# Finished\n\nYour answers are saved.' },
          ...FINISHING_WORDS_EN,
          outcome: 'completed',
        },
      ],
    }),
  );
}

/**
 * One row of the "Protocol languages" list, found by the badge that shows its
 * language code rather than by its name, which other rows can mention (a row
 * whose texts exist only in its own language names it in its removal note).
 */
function languageRow(page: Page, code: string): Locator {
  return languageRows(page).filter({
    has: page.getByText(code, { exact: true }),
  });
}

/**
 * The rows of the "Protocol languages" list, told apart from the numbered
 * explanation of which translation participants see by their delete button.
 */
function languageRows(page: Page): Locator {
  return page
    .getByRole('region', { name: 'Protocol languages' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: /^Remove / }) });
}

/** The button that records a language's text as another language. */
function changeButton(page: Page, language: string): Locator {
  return page.getByRole('button', {
    name: `Change ${language} to a different language`,
    exact: true,
  });
}

/** The delete button at the end of a language's row. */
function removeButton(page: Page, language: string): Locator {
  return page.getByRole('button', { name: `Remove ${language}`, exact: true });
}

function translationTableDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Translation table', exact: true });
}

function translationTable(page: Page): Locator {
  return translationTableDialog(page).getByRole('table', {
    name: /^Everything participants see/,
  });
}

/**
 * The text box holding a text's translation into a language, on the first
 * stage unless another is named. A cell has one only while it has focus.
 */
function translationCell(
  page: Page,
  row: string,
  language: string,
  stage = 'Welcome',
): Locator {
  return translationTable(page).getByRole('textbox', {
    name: new RegExp(`^Stage · ${stage} · .*\\b${row} ${language}$`),
  });
}

/** The same cell before it has focus, which opens it when pressed. */
function closedTranslationCell(
  page: Page,
  row: string,
  language: string,
  stage = 'Welcome',
): Locator {
  return translationTable(page).getByRole('button', {
    name: new RegExp(`^Stage · ${stage} · .*\\b${row} ${language}$`),
  });
}

function textsToShow(page: Page): Locator {
  return page.getByRole('combobox', {
    name: 'Translations to show',
    exact: true,
  });
}

test('adds a language, keeps the default language from being removed, translates its missing texts in the translation table, and lists languages alphabetically', async ({
  architectPage: page,
  seed,
}) => {
  await seed(englishProtocol());
  await gotoProtocol(page);
  const before = await readProtocolJson(page);

  await page.getByRole('link', { name: /^Languages\b/ }).click();
  await expect(page).toHaveURL(/\/protocol\/localization$/);
  await expect(
    page.getByRole('heading', { name: 'Languages', exact: true }),
  ).toBeVisible();

  // One language: it is the default, every text is in it, and there is
  // nothing to translate into yet.
  const english = languageRow(page, 'en');
  await expect(languageRows(page)).toHaveCount(1);
  await expect(english).toContainText('English');
  await expect(english.getByText('Default', { exact: true })).toBeVisible();
  await expect(english).toContainText('27 of 27 strings translated');
  // The translation table is there even with nothing to translate into: it
  // is where the protocol's own words for the interface are edited.
  const openTable = page.getByRole('link', {
    name: 'Open translation table',
    exact: true,
  });
  await expect(openTable).toHaveAttribute(
    'href',
    '/protocol/localization?table=open',
  );
  // Nor is there a choice of default.
  const defaultLanguage = page.getByRole('combobox', {
    name: 'Default language',
    exact: true,
  });
  await expect(defaultLanguage).toHaveCount(0);

  // Add French from the list of languages.
  await page
    .getByRole('button', { name: 'Add languages', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add languages' });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('combobox', { name: 'Languages', exact: true })
    .click();
  const languageList = page.getByRole('listbox');
  await languageList.getByRole('option', { name: /^French \(fr\)/ }).click();
  await page.keyboard.press('Escape');
  await expect(languageList).toBeHidden();
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Add languages', exact: true })
    .click();
  await expect(dialog).toBeHidden();

  const french = languageRow(page, 'fr');
  await expect(french).toContainText('French');
  await expect(french).toContainText('26 of 27 strings translated');
  await expect(french.getByText('Default', { exact: true })).toHaveCount(0);
  await expect(
    french.getByText('Missing translations', { exact: true }),
  ).toBeVisible();
  await expect(
    english.getByText('Missing translations', { exact: true }),
  ).toHaveCount(0);
  await expect(openTable).toHaveAttribute(
    'href',
    '/protocol/localization?table=open',
  );
  // With a second language, the list explains which translation participants
  // see.
  await expect(
    page.getByRole('region', { name: 'Protocol languages' }),
  ).toHaveAccessibleDescription(
    /Where something is not translated, they see the first of the following languages that has a translation:/,
  );
  // A language with no translations of its own strands nothing, so it can go.
  await expect(removeButton(page, 'French')).toBeEnabled();
  await expect(
    page.getByRole('link', { name: /^Languages\b/ }),
  ).toHaveAccessibleName(/has missing translations/);

  // Adding a language writes Network Canvas's wording in it, even where the
  // researcher reworded it in English, and leaves the researcher's own texts
  // with their one English translation.
  const added = await readProtocolJson(page, (protocol) =>
    protocol.localization.locales.includes('fr'),
  );
  expect(added.localization).toEqual({
    defaultLocale: 'en',
    locales: ['en', 'fr'],
  });
  expect(added.stages[0]).toEqual(before.stages[0]);
  const addedFinish = added.stages.at(-1);
  const beforeFinish = before.stages.at(-1);
  if (
    addedFinish?.type !== 'FinishSession' ||
    beforeFinish?.type !== 'FinishSession'
  ) {
    throw new Error('the protocol must end with its finish stage');
  }
  expect(addedFinish.label).toBe(beforeFinish.label);
  for (const key of ['content', 'finishedContent'] as const) {
    expect(addedFinish[key]).toEqual({
      ...beforeFinish[key],
      fr: DEFAULT_FINISH_SESSION_TEXT.fr[key],
    });
  }
  // Adding French writes none of the wording Network Canvas supplies: the
  // interview shows its French for a stage and protocol that hold none, and
  // the English the protocol held read as Network Canvas's own.
  for (const key of Object.keys(FINISHING_WORDS_FR)) {
    expect(addedFinish).not.toHaveProperty(key);
  }
  expect(added.interfaceText).toBeUndefined();

  // Make French the default.
  await expect(defaultLanguage).toHaveAccessibleDescription(
    'Participants see this language wherever there is no translation in a language they use.',
  );
  await defaultLanguage.selectOption({ label: 'French' });
  await expect(french.getByText('Default', { exact: true })).toBeVisible();
  await expect(english.getByText('Default', { exact: true })).toHaveCount(0);
  // The default keeps its place in the alphabetical list.
  await expect(languageRows(page)).toHaveText([/^English/, /^French/]);
  const frenchDefault = await readProtocolJson(
    page,
    (protocol) => protocol.localization.defaultLocale === 'fr',
  );
  expect(frenchDefault.localization).toEqual({
    defaultLocale: 'fr',
    locales: ['en', 'fr'],
  });
  expect(frenchDefault.stages).toEqual(added.stages);

  // The default language cannot be removed, and its delete button says why.
  // The button stays in the tab order, so the reason reaches keyboard users
  // too, and pressing it does nothing. A row's controls are in the order
  // edit translations, change, then delete, so Tab from English's delete
  // button reaches French's edit button, then its change button, then its
  // delete button.
  const defaultReason =
    'To remove the default language, make another language the default first.';
  const removeFrench = removeButton(page, 'French');
  const removeEnglish = removeButton(page, 'English');
  const changeEnglish = changeButton(page, 'English');
  const changeFrench = changeButton(page, 'French');
  await changeEnglish.focus();
  await page.keyboard.press('Tab');
  await expect(removeEnglish).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', {
      name: 'Edit French translations',
      exact: true,
    }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(changeFrench).toBeFocused();
  await expect(changeFrench).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(removeFrench).toBeFocused();
  await expect(removeFrench).toBeDisabled();
  await expect(removeFrench).toHaveAccessibleDescription(defaultReason);
  await expect(
    page.getByRole('tooltip').filter({ hasText: defaultReason }),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Nor can English, though it is no longer the default: its texts exist in
  // no other language yet.
  const strandedReason =
    '1 string has a translation only in English. Translate it into another language before removing English.';
  await expect(removeEnglish).toBeDisabled();
  await expect(removeEnglish).toHaveAccessibleDescription(strandedReason);
  await removeEnglish.hover();
  await expect(
    page.getByRole('tooltip').filter({ hasText: strandedReason }),
  ).toBeVisible();
  expect((await readProtocolJson(page)).localization.locales).toEqual([
    'en',
    'fr',
  ]);

  // The translation table can show only the texts one language is missing,
  // under the stage they belong to, and its address says so.
  await openTable.click();
  await expect(page).toHaveURL(/\/protocol\/localization\?table=open$/);
  await expect(translationTableDialog(page)).toBeVisible();
  await expect(
    translationTableDialog(page).getByRole('searchbox', {
      name: 'Search translations',
    }),
  ).toBeFocused();
  await textsToShow(page).selectOption({ label: 'Missing French' });
  await expect(page).toHaveURL(
    /\/protocol\/localization\?table=open&missing=fr$/,
  );
  await expect(page.getByText('Showing 1 of 27 strings')).toBeVisible();
  const table = translationTable(page);
  await expect(table.locator('th[scope="row"]')).toHaveText(
    rowHeaders(WELCOME_TEXT_ROWS, 'tagged'),
  );
  // A stage is headed by its name and its interface, and its name links to it.
  await expect(
    table.getByRole('rowheader', { name: 'Stage · Welcome · Information' }),
  ).toBeVisible();
  await expect(
    table.getByRole('link', { name: STAGE_NAME, exact: true }),
  ).toHaveAttribute('href', `/protocol/stage/${WELCOME_STAGE_ID}`);
  // An empty cell shows the English text participants see in place of French.
  await expect(
    closedTranslationCell(page, 'Configure content', 'French'),
  ).toHaveAccessibleDescription(/^Welcome to the study .*Not translated yet\./);

  // Rows translated while the filter is on stay until it changes, and nothing
  // reaches the protocol until the table is saved.
  await closedTranslationCell(page, 'Configure content', 'French').click();
  await expect(
    translationCell(page, 'Configure content', 'French'),
  ).toBeFocused();
  // Information text may hold several lines, whatever this one holds, so
  // Enter starts a new line in it; Ctrl+Enter moves on, and in the last row
  // checks the text where it is.
  await page.keyboard.type('Merci de votre participation.');
  await page.keyboard.press('Enter');
  await expect(
    translationCell(page, 'Configure content', 'French'),
  ).toBeFocused();
  await expect(
    translationCell(page, 'Configure content', 'French').locator('p'),
  ).toHaveCount(2);
  await page.keyboard.type('Cela prend dix minutes.');
  await page.keyboard.press('Control+Enter');
  // The rows and their tags describe the protocol as saved, like the
  // column's count, so the row is still tagged.
  await expect(table.locator('th[scope="row"]')).toHaveText(
    rowHeaders(WELCOME_TEXT_ROWS, 'tagged'),
  );
  await expect(
    table.getByRole('columnheader', { name: /^French/ }),
  ).toContainText('26 of 27 translated');

  // Saving writes every translation at once, and goes back to the Languages
  // page and to the link that opened the table.
  await translationTableDialog(page)
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  await expect(translationTableDialog(page)).toBeHidden();
  await expect(page).toHaveURL(/\/protocol\/localization$/);
  await expect(openTable).toBeFocused();
  const translated = await readProtocolJson(page, (protocol) =>
    Object.hasOwn(informationContent(protocol.stages[0]) ?? {}, 'fr'),
  );
  expect(translated.stages[0]?.label).toBe(STAGE_NAME);
  expect(informationContent(translated.stages[0])).toEqual({
    en: WELCOME_TEXT_EN,
    fr: 'Merci de votre participation.\n\nCela prend dix minutes.',
  });
  expect(translated.stages.at(-1)).toEqual(added.stages.at(-1));
  await expect(french).toContainText('27 of 27 strings translated');
  await expect(
    french.getByText('Missing translations', { exact: true }),
  ).toHaveCount(0);

  // Opened again, the table has nothing left to translate into French, and
  // Cancel closes it without asking, since nothing was changed.
  await openTable.click();
  await textsToShow(page).selectOption({ label: 'Missing French' });
  await expect(
    page.getByText('Everything is translated into French.'),
  ).toBeVisible();

  // Enter moves to the next row from a text its field declares one line.
  await textsToShow(page).selectOption({ label: 'All translations' });
  await translationTable(page)
    .getByRole('button', { name: /\bBack button French$/ })
    .click();
  await expect(
    translationTable(page).getByRole('textbox', {
      name: /\bBack button French$/,
    }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(
    translationTable(page).getByRole('textbox', {
      name: /\bContinue button French$/,
    }),
  ).toBeFocused();
  await translationTableDialog(page)
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(translationTableDialog(page)).toBeHidden();
  await expect(openTable).toBeFocused();

  // Languages have no order: a language added last is listed by its name.
  await page
    .getByRole('button', { name: 'Add languages', exact: true })
    .click();
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('combobox', { name: 'Languages', exact: true })
    .click();
  await languageList.getByRole('option', { name: /^Dutch \(nl\)/ }).click();
  await page.keyboard.press('Escape');
  await expect(languageList).toBeHidden();
  await dialog
    .getByRole('button', { name: 'Add languages', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  const withDutch = await readProtocolJson(page, (protocol) =>
    protocol.localization.locales.includes('nl'),
  );
  expect(withDutch.localization).toEqual({
    defaultLocale: 'fr',
    locales: ['en', 'fr', 'nl'],
  });
  await expect(languageRows(page)).toHaveText([
    /^Dutch/,
    /^English/,
    /^French/,
  ]);
});

const CHOOSER_LABEL = 'Choose a language';

const CHOOSER_TITLE = {
  en: 'Which language do you prefer?',
  fr: 'Quelle langue préférez-vous ?',
  es: '¿Qué idioma prefiere?',
};

const CHOOSER_STAGE_ID = createProtocolObjectId();

function chooserProtocol(): CurrentProtocol {
  return CurrentProtocolSchema.parse(
    withInterfaceText({
      ...emptyProtocol(),
      localization: { defaultLocale: 'en', locales: ['en', 'fr', 'es'] },
      stages: [
        {
          id: CHOOSER_STAGE_ID,
          type: 'LanguageChooser',
          label: CHOOSER_LABEL,
          title: CHOOSER_TITLE,
        },
        ...emptyProtocol().stages,
      ],
    }),
  );
}

/** One row of the language chooser stage's list of the protocol's languages. */
function stageLanguageRow(page: Page, code: string): Locator {
  return page
    .getByRole('region', { name: 'Languages', exact: true })
    .getByRole('listitem')
    .filter({ has: page.getByText(code, { exact: true }) });
}

async function removeLanguage(page: Page, language: string) {
  await removeButton(page, language).click();
  const confirm = page.getByRole('dialog', { name: `Remove ${language}?` });
  await confirm
    .getByRole('button', { name: 'Remove language', exact: true })
    .click();
  await expect(confirm).toBeHidden();
}

test('changes the protocol’s languages from the language chooser stage, and the open stage follows', async ({
  architectPage: page,
  seed,
}) => {
  await seed(chooserProtocol());
  await gotoProtocol(page);
  await page.goto(`/protocol/stage/${CHOOSER_STAGE_ID}`);
  const name = page.getByRole('textbox', { name: 'Stage name' });
  await expect(name).toHaveValue(CHOOSER_LABEL);

  // The Languages page's own list, without its way to the translation table.
  const languages = page.getByRole('region', {
    name: 'Languages',
    exact: true,
  });
  await expect(languages.getByRole('listitem')).toHaveText([
    /^English/,
    /^French/,
    /^Spanish/,
  ]);
  await expect(
    languages.getByRole('link', {
      name: 'Open translation table',
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    languages.getByRole('button', { name: /^Edit .* translations$/ }),
  ).toHaveCount(0);

  // Removing a language from a stage that has not been touched leaves nothing
  // to save, and nothing to be asked about on the way out.
  await removeLanguage(page, 'Spanish');
  const withoutSpanish = await readProtocolJson(
    page,
    (protocol) => !protocol.localization.locales.includes('es'),
  );
  expect(withoutSpanish.localization.locales).toEqual(['en', 'fr']);
  expect(withoutSpanish.stages[0]).toMatchObject({
    label: CHOOSER_LABEL,
    title: { en: CHOOSER_TITLE.en, fr: CHOOSER_TITLE.fr },
  });
  expect(withoutSpanish.stages[0]).not.toHaveProperty('title.es');
  await expect(
    page.getByRole('button', { name: 'Finished Editing' }),
  ).toBeHidden();
  await page.getByRole('button', { name: 'Return to Stages' }).click();
  await page.waitForURL(/\/protocol$/);

  // A stage with unsaved changes keeps them, and saves without the language.
  await page.goto(`/protocol/stage/${CHOOSER_STAGE_ID}`);
  await expect(name).toHaveValue(CHOOSER_LABEL);
  await name.fill('Pick a language');
  await expect(
    page.getByRole('button', { name: 'Finished Editing' }),
  ).toBeVisible();

  await removeLanguage(page, 'French');
  await expect(stageLanguageRow(page, 'fr')).toHaveCount(0);
  await expect(name).toHaveValue('Pick a language');
  await page.getByRole('button', { name: 'Finished Editing' }).click();
  await page.waitForURL(/\/protocol$/);

  const saved = await readProtocolJson(
    page,
    (protocol) => protocol.stages[0]?.label === 'Pick a language',
  );
  expect(saved.localization).toEqual({ defaultLocale: 'en', locales: ['en'] });
  expect(saved.stages[0]).toMatchObject({
    label: 'Pick a language',
    title: { en: CHOOSER_TITLE.en },
  });
  expect(saved.stages[0]).not.toHaveProperty('title.fr');
});

/** In English and French, with only the three stage texts untranslated. */
function bilingualProtocol(): CurrentProtocol {
  // Its interface text is written for both languages, as Architect writes it
  // when the protocol opens, rather than kept from the English one.
  const { interfaceText: _english, ...english } = englishProtocol();
  return CurrentProtocolSchema.parse(
    withInterfaceText({
      ...english,
      localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
      stages: english.stages.map((stage) =>
        stage.type === 'FinishSession'
          ? {
              ...stage,
              ...Object.fromEntries(
                Object.entries(FINISHING_WORDS_FR).map(([key, fr]) => [
                  key,
                  {
                    ...FINISHING_WORDS_EN[
                      key as keyof typeof FINISHING_WORDS_EN
                    ],
                    fr,
                  },
                ]),
              ),
            }
          : stage,
      ),
    }),
  );
}

test('opens the translation table on every missing translation from the protocol’s note', async ({
  architectPage: page,
  seed,
}) => {
  await seed(bilingualProtocol());
  await gotoProtocol(page);

  await page.getByRole('button', { name: /^\d+ issues?$/ }).click();
  await page
    .getByRole('link', { name: 'Show missing translations', exact: true })
    .click();
  await expect(page).toHaveURL(
    /\/protocol\/localization\?table=open&missing=any$/,
  );
  await expect(textsToShow(page).locator('option:checked')).toHaveText(
    'Missing in any shown language',
  );
  await expect(page.getByText('Showing 3 of 27 strings')).toBeVisible();

  // The filter is kept in the address, and every text has a row without it.
  await textsToShow(page).selectOption({ label: 'All translations' });
  await expect(page).toHaveURL(/\/protocol\/localization\?table=open$/);
  await expect(translationTable(page).locator('th[scope="row"]')).toHaveText(
    rowHeaders(ALL_TEXT_ROWS, 'either'),
  );

  // Closed, the table leaves the Languages page it was opened over.
  await translationTableDialog(page)
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(translationTableDialog(page)).toBeHidden();
  await expect(page).toHaveURL(/\/protocol\/localization$/);
  await expect(
    page.getByRole('heading', { name: 'Languages', level: 1 }),
  ).toBeFocused();
});

test('keeps a text with values clear of its formatting toolbar while it is translated', async ({
  architectPage: page,
  seed,
}) => {
  const english = bilingualProtocol();
  const lastName = testVariableId('lastName');
  const name = dynamicValueNameFor({
    kind: 'attribute',
    role: 'ego',
    variableId: lastName,
  });
  await seed(
    CurrentProtocolSchema.parse(
      withInterfaceText(
        withTestCodebookIds({
          ...english,
          codebook: {
            ...english.codebook,
            ego: {
              variables: {
                [lastName]: { name: 'last_name', type: 'text' },
              },
            },
          },
          stages: english.stages.map((stage) =>
            stage.type === 'Information'
              ? {
                  ...stage,
                  content: {
                    en: `Hello, {${name}}`,
                    fr: `Bonjour, {${name}}`,
                  },
                }
              : stage,
          ),
        }),
      ),
    ),
  );
  await page.goto('/protocol/localization?table=open');

  await translationTable(page)
    .getByRole('button', { name: /Configure content French$/ })
    .click();
  const editor = translationCell(page, 'Configure content', 'French');
  await expect(editor).toBeFocused();

  // The toolbar sits above the text it formats, not over it, and stays there
  // once the value's pill is selected.
  const cell = editor.locator('xpath=ancestor::td');
  const toolbarClearsText = async () => {
    const toolbar = await cell.getByRole('toolbar').boundingBox();
    const text = await editor.boundingBox();
    expect(toolbar).not.toBeNull();
    expect(text).not.toBeNull();
    if (toolbar !== null && text !== null) {
      expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(text.y + 1);
    }
  };
  await toolbarClearsText();
  const pill = editor.locator('[data-inline-value]');
  await expect(pill.locator('data.variable-pill')).toHaveAttribute(
    'value',
    'last_name',
  );
  await pill.click();
  await expect(pill).toHaveAttribute('data-selected', /.*/);
  await toolbarClearsText();
});

// A page that is nothing but a file placed in it has no words of its own to
// translate, so its cells in the table are only read. They still say what the
// page shows: the file, by its description. Where the page's text shows a
// value in another language, each cell is drawn as text that shows values,
// which must say the same.
for (const withValues of [false, true]) {
  test(`names the file in the translation table for a page that is only a file${withValues ? ', in a language whose page shows a value in another' : ''}`, async ({
    architectPage: page,
    seed,
  }) => {
    const block = '![A photo](asset:photo-asset?size=medium)';
    await seed(
      CurrentProtocolSchema.parse(
        withInterfaceText({
          ...emptyProtocol({ defaultLocale: 'en', locales: ['en', 'fr'] }),
          assetManifest: PHOTO_ASSET,
          codebook: withValues
            ? {
                ego: {
                  variables: {
                    [testVariableId('firstName')]: {
                      name: 'first_name',
                      type: 'text',
                    },
                  },
                },
              }
            : {},
          stages: [
            {
              id: createProtocolObjectId(),
              type: 'Information',
              label: STAGE_NAME,
              content: {
                en: withValues
                  ? `${block}\n\nHello {${dynamicValueNameFor({
                      kind: 'attribute',
                      role: 'ego',
                      variableId: testVariableId('firstName'),
                    })}}`
                  : block,
                fr: block,
              },
            },
            ...emptyProtocol({ defaultLocale: 'en', locales: ['en', 'fr'] })
              .stages,
          ],
        }),
      ),
      { assets: PHOTO_FILE },
    );
    await gotoProtocol(page);
    await page.goto('/protocol/localization?table=open');
    await expect(translationTableDialog(page)).toBeVisible();

    for (const language of ['English', 'French']) {
      const cell = translationTable(page)
        .getByRole('cell')
        .filter({
          has: page.getByRole('button', {
            name: new RegExp(
              `^Stage · Welcome .*Configure content ${language}$`,
            ),
          }),
        });
      await expect(cell).toHaveCount(1);
      await expect(cell.locator('[data-asset-block]')).toHaveCount(1);
      await expect(cell.locator('[data-asset-block]')).toHaveText(/A photo/);
    }
  });
}
