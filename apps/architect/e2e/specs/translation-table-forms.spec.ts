import type { Locator, Page } from '@playwright/test';

import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { expect, test } from '../fixtures/architect-test.js';
import {
  EGO_FIRST_NAME_ID,
  FORM_FIELD_IDS,
  protocolWithCensus,
  protocolWithCustomLabel,
  protocolWithFormLogic,
  protocolWithSpanishForm,
} from '../fixtures/piped-text-protocol.js';
import { readProtocolJson, readStageJson } from '../helpers/read-store.js';
import { chooseAttribute } from '../pageobjects/editor-sections/variables.js';
import { chooseFromInsertMenu } from '../pageobjects/rich-text.js';
import { TextAttributes } from '../pageobjects/text-attributes.js';

/**
 * The translation table for text whose languages may differ: a form whose
 * Spanish document leaves out a field. A string that a language does not use is shown as not
 * used there, cannot be edited there, and is not counted in that language's
 * progress.
 */
const NOT_USED = 'Not used in Spanish';

const translationTable = (page: Page): Locator =>
  page.getByRole('dialog', { name: 'Translation table', exact: true });

async function openTable(page: Page): Promise<Locator> {
  await page.goto('/protocol/localization?table=open');
  const table = translationTable(page).getByRole('table', {
    name: /^Everything participants see/,
  });
  await expect(table).toBeVisible();
  return table;
}

/**
 * `over` is drawn on top of `under` wherever the two overlap, as the document
 * draws them. The dialog that is open makes everything outside it `inert`,
 * and the hit test of `elementFromPoint` passes through an inert element as
 * if it were not drawn, so the attribute is taken off for the question and
 * put back straight after.
 */
async function expectDrawnOver(over: Locator, under: Locator): Promise<void> {
  const top = await over.elementHandle();
  const bottom = await under.elementHandle();
  const drawn = await top?.evaluate((element, other) => {
    if (!(other instanceof Element)) return null;
    const a = element.getBoundingClientRect();
    const b = other.getBoundingClientRect();
    const left = Math.max(a.left, b.left);
    const right = Math.min(a.right, b.right);
    const upper = Math.max(a.top, b.top);
    const lower = Math.min(a.bottom, b.bottom);
    if (right - left < 20 || lower - upper < 20) return null;
    const inert = Array.from(document.querySelectorAll('[inert]'));
    for (const node of inert) node.removeAttribute('inert');
    try {
      return [
        [(left + right) / 2, (upper + lower) / 2],
        [left + 10, upper + 10],
        [right - 10, lower - 10],
      ].map(([x, y]) => element.contains(document.elementFromPoint(x!, y!)));
    } finally {
      for (const node of inert) node.setAttribute('inert', '');
    }
  }, bottom);
  // Without an overlap there is nothing to cover.
  expect(drawn).toEqual([true, true, true]);
}

/** The rows of one stage, below the heading that names it. */
const stageRows = (table: Locator, heading: RegExp): Locator =>
  table.getByRole('rowgroup').filter({
    has: table.page().getByRole('rowheader', { name: heading }),
  });

/** A row, by the name in its first cell. */
const row = (rows: Locator, name: string): Locator =>
  rows.getByRole('row').filter({
    has: rows.page().getByRole('rowheader', { name, exact: true }),
  });

/** The numbers in a column heading's "N of M translated". */
async function progressOf(table: Locator, language: string) {
  const text = await table
    .getByRole('columnheader', { name: language, exact: true })
    .getByText(/^\d+ of \d+ translated$/)
    .textContent();
  const [translated = NaN, total = NaN] = (text ?? '')
    .split(' ')
    .filter((word) => /^\d+$/.test(word))
    .map(Number);
  return { translated, total };
}

test.describe('the translation table, for text that differs between languages', () => {
  test('shows a question as not used in a language whose form leaves its field out', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithSpanishForm());
    const table = await openTable(page);
    const form = stageRows(table, /^Stage 1 · About you/);

    const age = row(form, 'Form Configuration › age › Question');
    await expect(age.getByRole('cell').last()).toHaveText(NOT_USED);
    await expect(age.getByRole('button', { name: /Spanish$/ })).toHaveCount(0);
    await expect(
      age.getByRole('button', { name: /Question English$/ }),
    ).toHaveCount(1);

    // The questions that the Spanish form asks are translated as usual.
    const name = row(form, 'Form Configuration › first_name › Question');
    await expect(name).toContainText('¿Tu nombre?');
    await expect(
      name.getByRole('button', { name: /Question Spanish$/ }),
    ).toHaveCount(1);
    await expect(form.getByText(NOT_USED, { exact: true })).toHaveCount(1);

    // A string that Spanish does not use is not counted for Spanish.
    const notUsed = await table.getByText(NOT_USED, { exact: true }).count();
    expect(notUsed).toBeGreaterThan(0);
    const english = await progressOf(table, 'English');
    const spanish = await progressOf(table, 'Spanish');
    expect(english.translated).toBe(english.total);
    expect(spanish.total).toBe(english.total - notUsed);
  });

  test("shows the text of each language's form with its questions, and says where those are translated", async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithSpanishForm());
    const table = await openTable(page);
    const text = row(
      stageRows(table, /^Stage 1 · About you/),
      'Form Configuration',
    );
    const [english, spanish] = [
      text.getByRole('cell').nth(0),
      text.getByRole('cell').nth(1),
    ];

    await expect(english).toContainText('About you');
    await expect(english.locator('[data-field-summary]')).toHaveText([
      'Your name?',
      'Your age?',
      'Your mood?',
    ]);
    await expect(spanish).toContainText('Sobre ti');
    await expect(spanish.locator('[data-field-summary]')).toHaveText([
      '¿Tu nombre?',
      '¿Tu ánimo?',
    ]);
    await expect(
      text.getByText(
        'The question and hint of each field are translated in their own rows.',
      ),
    ).toHaveCount(2);
  });

  test("puts one of the form's own fields in a language's text, whose question is then translated", async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithSpanishForm());
    const table = await openTable(page);
    const form = stageRows(table, /^Stage 1 · About you/);
    const text = row(form, 'Form Configuration');

    await text
      .getByRole('button', { name: /Form Configuration Spanish$/ })
      .click();
    const editor = text.getByRole('textbox', {
      name: /Form Configuration Spanish$/,
    });
    await expect(editor).toBeFocused();
    // The questions are translated in their own rows, not typed here.
    await expect(editor.locator('[data-field-question]')).toHaveText([
      '¿Tu nombre?',
      '¿Tu ánimo?',
    ]);
    await expect(
      editor.getByRole('button', { name: 'Field settings' }),
    ).toHaveCount(0);
    // A click on the mood field selects it, and the new field goes after it.
    await editor.locator('[data-field-question]').last().click();
    await chooseFromInsertMenu(text, /^Form field/);
    // Only the form's own fields, by their attributes, in the list that opens
    // with the settings of the new field.
    const settings = text.getByRole('group', { name: 'Field settings' });
    await expect(settings).toBeVisible();
    const list = page.locator('[data-attribute-picker-popup][data-open]');
    await expect(list.getByRole('option')).toHaveCount(3);
    await expect(
      list.getByRole('option', { name: /^first_name/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    await list.getByRole('option', { name: /^age/ }).click();
    await expect(settings).toBeHidden();
    // The age field has no Spanish question yet, so its question is shown
    // in English, the language that a participant reading Spanish sees.
    await expect(editor.locator('[data-field-question]')).toHaveText([
      '¿Tu nombre?',
      '¿Tu ánimo?',
      'Your age?',
    ]);
    await expect(
      editor.locator('[data-field-question]').last().locator('[lang="en"]'),
    ).toHaveText('Your age?');

    // The age question is now used in Spanish, and is typed in its row.
    const age = row(form, 'Form Configuration › age › Question');
    await age.getByRole('button', { name: /Question Spanish$/ }).click();
    await expect(
      age.getByRole('textbox', { name: /Question Spanish$/ }),
    ).toBeFocused();
    await page.keyboard.type('¿Tu edad?');
    await translationTable(page)
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(translationTable(page)).toBeHidden();

    const stage = await readStageJson(page, 0, (saved) =>
      JSON.stringify(saved).includes('¿Tu edad?'),
    );
    const saved = stage.type === 'EgoForm' ? stage.form : undefined;
    expect(saved?.content.es).toBe(
      [
        '# Sobre ti',
        fieldBlockMarkdown(FORM_FIELD_IDS.firstName),
        fieldBlockMarkdown(FORM_FIELD_IDS.mood),
        fieldBlockMarkdown(FORM_FIELD_IDS.age),
      ].join('\n\n'),
    );
    expect(
      saved?.fields.find(({ id }) => id === FORM_FIELD_IDS.age)?.prompt,
    ).toEqual({ en: 'Your age?', es: '¿Tu edad?' });
  });

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
  ]) {
    test(`shows the tab of a field in a form's text inside its cell, where its Delete button is pressed, at ${viewport.width}×${viewport.height}`, async ({
      architectPage: page,
      seed,
    }) => {
      await page.setViewportSize(viewport);
      await seed(protocolWithSpanishForm());
      const table = await openTable(page);
      const text = row(
        stageRows(table, /^Stage 1 · About you/),
        'Form Configuration',
      );
      const cell = text.getByRole('cell').nth(1);

      await text
        .getByRole('button', { name: /Form Configuration Spanish$/ })
        .click();
      const editor = text.getByRole('textbox', {
        name: /Form Configuration Spanish$/,
      });
      await expect(editor).toBeFocused();
      const questions = editor.locator('[data-field-question]');
      await questions.first().hover();
      const tab = cell.locator('[data-block-tab]');
      await expect(tab).toHaveCount(1);
      const remove = tab.getByRole('button', { name: 'Delete field' });
      await expect(remove).toBeVisible();

      // Wholly inside the cell, on the top edge of the field and clear of the
      // field's question.
      const cellBox = await cell.boundingBox();
      const tabBox = await tab.boundingBox();
      const fieldBox = await editor
        .locator('[data-field-id]')
        .first()
        .boundingBox();
      const questionBox = await questions.first().boundingBox();
      if (
        cellBox === null ||
        tabBox === null ||
        fieldBox === null ||
        questionBox === null
      ) {
        throw new Error('The cell, the tab or the field is not drawn');
      }
      expect(tabBox.y).toBeLessThanOrEqual(fieldBox.y);
      expect(tabBox.y + tabBox.height).toBeLessThanOrEqual(questionBox.y + 1);
      expect(tabBox.x + tabBox.width).toBeLessThanOrEqual(
        cellBox.x + cellBox.width,
      );
      expect(tabBox.y).toBeGreaterThanOrEqual(cellBox.y);
      expect(tabBox.y + tabBox.height).toBeLessThanOrEqual(
        cellBox.y + cellBox.height,
      );

      // A press lands on the button, which nothing cuts off or covers.
      await remove.click();
      await expect(questions).toHaveText(['¿Tu ánimo?']);
    });
  }

  test("copies one language's text of a form into another, with its fields and conditional sections", async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithFormLogic());
    const table = await openTable(page);
    const text = row(
      stageRows(table, /^Stage 1 · About you/),
      'Form Configuration',
    );

    await text
      .getByRole('button', { name: /Form Configuration English$/ })
      .click();
    await expect(
      text.getByRole('textbox', { name: /Form Configuration English$/ }),
    ).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
    await text
      .getByRole('button', { name: /Form Configuration Spanish$/ })
      .click();
    const spanish = text.getByRole('textbox', {
      name: /Form Configuration Spanish$/,
    });
    await expect(spanish).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(spanish.locator('[data-conditional-section]')).toHaveCount(1);
    await expect(spanish.locator('[data-field-id]')).toHaveCount(3);
    await translationTable(page)
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(translationTable(page)).toBeHidden();

    const stage = await readStageJson(
      page,
      0,
      (saved) =>
        saved.type === 'EgoForm' &&
        saved.form.content.es?.startsWith('# About you') === true,
    );
    const saved = stage.type === 'EgoForm' ? stage.form : undefined;
    expect(saved?.content.es).toBe(saved?.content.en);
  });

  test("puts an attribute inserted at the end of a form's text outside the question of its last field, which is not edited in the table", async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithSpanishForm());
    const table = await openTable(page);
    const text = row(
      stageRows(table, /^Stage 1 · About you/),
      'Form Configuration',
    );
    await text
      .getByRole('button', { name: /Form Configuration English$/ })
      .click();
    const editor = text.getByRole('textbox', {
      name: /Form Configuration English$/,
    });
    await expect(editor).toBeFocused();
    // The text ends with a field, whose question and hint are hidden here.
    await page.keyboard.press('Control+End');
    const attributes = new TextAttributes(page);
    await chooseFromInsertMenu(text, /^Attribute/);
    await expect(attributes.menu()).toBeVisible();
    await attributes
      .menu()
      .getByRole('option', { name: /first_name/ })
      .click();
    await expect(attributes.menu()).toBeHidden();
    // In the text, where it can be seen, not in a hidden question.
    const inserted = editor.locator('[data-inline-value]');
    await expect(inserted).toHaveCount(1);
    await expect(inserted).toBeVisible();

    await translationTable(page)
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(translationTable(page)).toBeHidden();

    const firstName = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: EGO_FIRST_NAME_ID,
    });
    const stage = await readStageJson(page, 0, (saved) =>
      JSON.stringify(saved).includes(firstName),
    );
    const content = stage.type === 'EgoForm' ? stage.form.content.en : '';
    expect(content).toBe(
      [
        '# About you',
        `Tell us.{${firstName}}`,
        fieldBlockMarkdown(FORM_FIELD_IDS.firstName),
        fieldBlockMarkdown(FORM_FIELD_IDS.age),
        fieldBlockMarkdown(FORM_FIELD_IDS.mood),
      ].join('\n\n'),
    );
  });

  test("creates the rules of a conditional section in a form's text, which the stage has once the table is saved", async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithSpanishForm());
    const table = await openTable(page);
    const text = row(
      stageRows(table, /^Stage 1 · About you/),
      'Form Configuration',
    );
    await text
      .getByRole('button', { name: /Form Configuration English$/ })
      .click();
    const editor = text.getByRole('textbox', {
      name: /Form Configuration English$/,
    });
    await expect(editor).toBeFocused();
    // The caret at the end of the paragraph under the heading.
    const paragraph = editor.getByText('Tell us.', { exact: true });
    const box = await paragraph.boundingBox();
    if (box === null) throw new Error('The paragraph is not drawn.');
    await paragraph.click({
      position: { x: box.width - 2, y: box.height / 2 },
    });
    const attributes = new TextAttributes(page);

    // A conditional section whose rules are written here.
    await chooseFromInsertMenu(text, /^Conditional section/);
    const block = editor.locator('[data-conditional-section-view]');
    const settings = block.getByRole('group', {
      name: 'Conditional section settings',
      exact: true,
    });
    await expect(settings).toBeVisible();
    await attributes.chooseLogic(settings, 'Rules');
    await block.getByRole('button', { name: 'Add a rule' }).click();
    const rule = page.getByRole('dialog', { name: 'Construct a Rule' });
    await expect(rule).toBeVisible();
    // By its element, as roles behind an open dialog are not exposed.
    await expectDrawnOver(
      rule,
      page.locator('[data-conditional-section-view]'),
    );
    await rule.getByRole('radio', { name: /^Ego - / }).click();
    await chooseAttribute(
      rule.locator('[data-field-name="options.attribute"]'),
      'first_name',
    );
    await rule
      .getByRole('combobox', { name: 'Operator' })
      .selectOption({ label: 'is exactly' });
    await rule.getByRole('textbox', { name: 'Attribute value' }).fill('Sam');
    await rule.getByRole('button', { name: 'Finish and Close' }).click();
    await rule.waitFor({ state: 'detached' });
    await expect(
      block.getByRole('button', { name: 'first_name is Sam', exact: true }),
    ).toBeVisible();

    await translationTable(page)
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(translationTable(page)).toBeHidden();

    const stage = await readStageJson(
      page,
      0,
      (saved) => Object.keys(saved.conditions ?? {}).length > 0,
    );
    const content = stage.type === 'EgoForm' ? stage.form.content.en : '';
    const names = Array.from(
      (content ?? '').matchAll(/\{([^,}\s]+)/g),
      ([, name]) =>
        name === undefined ? undefined : parseDynamicValueName(name),
    );
    const [conditionId] = Object.keys(stage.conditions ?? {});
    expect(conditionId).toBeDefined();
    // The cases of the section depend on the new rules.
    expect(names).toContainEqual({ kind: 'condition', conditionId });
    expect(stage.conditions?.[conditionId ?? '']).toMatchObject({
      rules: [
        {
          type: 'ego',
          options: { operator: 'EXACTLY', value: 'Sam' },
        },
      ],
    });
  });
});

test.describe('the translation table, for the codebook', () => {
  const EGO = /^Codebook · Ego$/;
  const CHEERFUL = 'Dynamic attribute › Mood wording › Option 1 label';
  const SPANISH_CELL = `Codebook · Ego ${CHEERFUL} Spanish`;

  test('has a row for the label of each option of a dynamic attribute, and none for the attribute itself', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithSpanishForm());
    const opened = await openTable(page);
    const rows = stageRows(opened, EGO);
    await expect(
      rows.getByRole('rowheader', { name: /^Dynamic attribute/ }),
    ).toHaveText([
      /Mood wording › Option 1 label/,
      /Mood wording › Option 2 label/,
      /Mood wording › Option 3 label/,
    ]);
    const cheerful = row(rows, CHEERFUL);
    await expect(cheerful.getByRole('cell').first()).toContainText('cheerful');

    // Escape leaves the cell that is being edited, and not the table.
    await opened.getByRole('button', { name: SPANISH_CELL }).click();
    const cellText = opened.getByRole('textbox', { name: SPANISH_CELL });
    await expect(cellText).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(cellText).toBeHidden();
    await expect(opened).toBeVisible();

    await opened.getByRole('button', { name: SPANISH_CELL }).click();
    const box = opened.getByRole('textbox', { name: SPANISH_CELL });
    await expect(box).toBeFocused();
    await page.keyboard.type('alegre');
    await translationTable(page)
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(translationTable(page)).toBeHidden();

    const saved = await readProtocolJson(page, (protocol) =>
      JSON.stringify(protocol.codebook.ego?.dynamicAttributes).includes(
        'alegre',
      ),
    );
    const [attribute] = Object.values(
      saved.codebook.ego?.dynamicAttributes ?? {},
    );
    if (attribute?.type !== 'categorical') throw new Error('not categorical');
    expect(attribute.options.map(({ label }) => label)).toEqual([
      { en: 'cheerful', es: 'alegre' },
      { en: 'gloomy' },
      { en: 'well' },
    ]);
  });

  test('has a row for the starting label of a node type, under the node type', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithCensus());
    const table = await openTable(page);
    const rows = stageRows(table, /^Codebook · Person · node type$/);
    const label = rows.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: /^Label/ }),
    });
    await expect(label).toHaveCount(1);
    // Network Canvas's wording, which shows "Node" and the node's
    // number when a node has no name and no label: the Otherwise version of
    // its If … else. The version is checked on its own, because the "Node
    // number" pill in it, and the pills and headings of the other versions,
    // contain the word "Node" too.
    const otherwise = label
      .getByRole('cell')
      .first()
      .getByText('Otherwise', { exact: true })
      .locator('xpath=following-sibling::*[1]');
    await expect(otherwise).toHaveText('Node Node number');
    await expect(
      otherwise.getByText('Node number', { exact: true }),
    ).toHaveCount(1);
  });

  test("has a row for a node type's own label, under the node type", async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithCustomLabel());
    const table = await openTable(page);
    const rows = stageRows(table, /^Codebook · Person · node type$/);
    const label = rows.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: /^Label/ }),
    });
    await expect(label).toHaveCount(1);
    await expect(label.getByRole('cell').first()).toContainText('⭐');
    await expect(label.getByRole('cell').nth(1)).toContainText(
      'Not translated yet.',
    );
  });
});
