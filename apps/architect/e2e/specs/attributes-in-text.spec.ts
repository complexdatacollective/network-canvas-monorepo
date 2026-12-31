import type { Locator, Page } from '@playwright/test';

import {
  type CurrentProtocol,
  dynamicValueNameFor,
  optionCaseKey,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';

import { expect, test } from '../fixtures/architect-test.js';
import {
  CENSUS_STAGE_ID,
  EGO_FIRST_NAME_ID,
  EGO_MOOD_ID,
  EGO_NICKNAME_ID,
  GHOST_TITLE,
  INFO_STAGE_ID,
  MOOD_OPTION_IDS,
  PERSON_TYPE,
  pipedTextProtocol,
  protocolNamingUnknownValue,
  protocolWithCensus,
  protocolWithNickname,
} from '../fixtures/piped-text-protocol.js';
import { switchesIn } from '../helpers/message-switches.js';
import { readProtocolJson, readStageJson } from '../helpers/read-store.js';
import { allowErroneousWriteToLand } from '../helpers/refusal.js';
import { DynamicAttributeEditor } from '../pageobjects/dynamic-attribute-editor.js';
import {
  finishRule,
  selectAttribute,
  selectOperator,
} from '../pageobjects/editor-sections/rule-builder.js';
import { placeCaretAtEnd } from '../pageobjects/rich-text.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { TextAttributes } from '../pageobjects/text-attributes.js';

/**
 * Attributes in the text that participants read, authored in Architect:
 * the menu that inserts an attribute, what a text may refer to, what the
 * editor refuses, and what the protocol stores. Stored text is an ICU
 * message that names each value directly (`ego_<attribute id>`).
 */
const PAGE_TEXT = 'Create or edit content';

const FIRST_NAME = attributeName('ego', EGO_FIRST_NAME_ID);

/** What the stage editor and the translation table say about `{ghost}`. */
const GHOST_PROBLEM =
  /This wording cannot use "ghost": it does not refer to an attribute, a node’s label, a dynamic attribute, a function, a set of rules or a contextual attribute\./;

type Stage = CurrentProtocol['stages'][number];

/** Index of the first Information stage in `pipedTextProtocol`. */
const INFO_INDEX = 1;

function contentIn(stage: Stage | undefined, locale: string): string {
  if (stage?.type !== 'Information') {
    throw new Error(`expected an Information stage, got ${stage?.type}`);
  }
  const text = stage.content[locale];
  if (text === undefined) {
    throw new Error(`no ${locale} content in ${JSON.stringify(stage.content)}`);
  }
  return text;
}

async function openStage(page: Page, stageId: string): Promise<void> {
  await page.goto(`/protocol/stage/${stageId}`);
  await expect(
    page.getByRole('textbox', { name: PAGE_TEXT, exact: true }),
  ).toBeVisible();
}

test.describe('the Attribute menu', () => {
  test('offers the values the text can show, and nothing it cannot, then stores an ICU message naming them', async ({
    architectPage: page,
    seed,
  }) => {
    const attributes = new TextAttributes(page);
    await seed(pipedTextProtocol());
    await openStage(page, INFO_STAGE_ID);

    await attributes.focusEnd(PAGE_TEXT);
    // A keyboard user's pointer is not over the menu, which would move its
    // highlight.
    await page.mouse.move(0, 0);
    await page.keyboard.type(' on ');

    // Typing the trigger opens the menu at the caret. It has the attributes of
    // each entity that the text can show and of the interview, dynamic ones
    // included, and then the functions. No node is in
    // context on an Information stage, so no node type's attribute is listed.
    await page.keyboard.type('{');
    await expect(attributes.menu()).toBeVisible();
    await expectNames(
      attributes.menuGroup('Ego, Attributes').getByRole('option'),
      ['first_name', 'age', 'mood', /^Create dynamic attribute/],
    );
    await expectNames(
      attributes.menuGroup('Ego, Functions').getByRole('option'),
      ['First letters (text, how many)', 'Initials (text)'],
    );
    await expectNames(
      attributes.menuGroup('Interview, Attributes').getByRole('option'),
      [
        'Interview ID',
        'Protocol name',
        'Interview language',
        'Today’s date',
        /^Create dynamic attribute/,
      ],
    );
    await expectNames(
      attributes.menuGroup('Interview, Functions').getByRole('option'),
      [
        'Number of nodes (node type)',
        'Add (value, value)',
        'Subtract (subtract from, value to subtract)',
        'Multiply (value, value)',
        'Divide (value to divide, divide by)',
        'Average (value, value)',
        'Years since (date)',
      ],
    );
    await expect(attributes.menuOptions()).toHaveCount(18);
    await expect(
      attributes.menu().getByRole('option', { name: /nickname/ }),
    ).toHaveCount(0);
    await expect(
      attributes.menu().getByRole('group', { name: /^Node\b/ }),
    ).toHaveCount(0);

    // Narrowed by typing, chosen with Enter.
    await attributes.search('today');
    await expectNames(attributes.menuOptions(), ['Today’s date']);
    await page.keyboard.press('Enter');
    await expect(attributes.menu()).toBeHidden();
    await attributes.expectPills(PAGE_TEXT, ['Today’s date']);

    // Chosen by click from the toolbar.
    await page.keyboard.type(' for ');
    await attributes.insert(PAGE_TEXT, 'first_name');
    await attributes.expectPills(PAGE_TEXT, ['Today’s date', 'first_name']);

    await new StageEditor(page).save();

    const stage = await readStageJson(page, INFO_INDEX, (saved) =>
      JSON.stringify(saved).includes(FIRST_NAME),
    );
    const content = contentIn(stage, 'en');
    // Today's date is a contextual attribute: the text names it, and the stage
    // defines nothing beside its text.
    expect(stage).not.toHaveProperty('functions');
    // A value with no answer shows nothing: the text chooses nothing itself.
    expect(content).toBe(`Welcome to the study on {today} for {${FIRST_NAME}}`);
    expect(switchesIn(content)).toEqual([]);
  });

  test('is in the Insert menu of each text that can show a value, and no other', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(pipedTextProtocol());
    await openStage(page, INFO_STAGE_ID);

    // The stage's own name is shown to researchers, not participants, so the
    // page's one Insert menu belongs to its text.
    await expect(
      page.getByRole('textbox', { name: 'Stage name', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Insert', exact: true }),
    ).toHaveCount(1);
    const attributes = new TextAttributes(page);
    await attributes.insertButton(PAGE_TEXT).click();
    await expect(
      page.getByRole('menuitem', { name: /^Attribute/ }),
    ).toBeVisible();
  });
});

test.describe('text that names a value that does not exist', () => {
  test('is kept as it is and refused by the stage editor with an error that names it', async ({
    architectPage: page,
    seed,
  }) => {
    const attributes = new TextAttributes(page);
    const editor = new StageEditor(page);
    await seed(protocolNamingUnknownValue());
    await openStage(page, INFO_STAGE_ID);

    // The text shows, the unknown name as a pill carrying the recorded name.
    const text = attributes.textbox(PAGE_TEXT);
    await attributes.expectPills(PAGE_TEXT, ['ghost']);
    await expect(text).toContainText(/ welcome$/);
    await expect(text).toHaveAttribute('aria-invalid', 'true');
    await expect(
      attributes.field(PAGE_TEXT).getByText(GHOST_PROBLEM),
    ).toBeVisible();
    // The stage's outline already says which section has the problem.
    const section = editor
      .outline()
      .getByRole('button', { name: /^Configure content Has a problem/ });
    await expect(section).toBeVisible();

    // Edited, the stage will not save.
    await attributes.focusEnd(PAGE_TEXT);
    await page.keyboard.type('!');
    await page.getByRole('button', { name: 'Finished Editing' }).click();
    const summary = page
      .getByRole('alert')
      .filter({ hasText: 'Configure content:' });
    await expect(summary).toContainText(GHOST_PROBLEM);
    await expect(page).toHaveURL(
      new RegExp(`/protocol/stage/${INFO_STAGE_ID}$`),
    );
    await expect(section).toHaveAccessibleName(
      new RegExp(`Has a problem\\. ${GHOST_PROBLEM.source}`),
    );

    await allowErroneousWriteToLand(page);
    const stored = await readProtocolJson(page);
    expect(contentIn(stored.stages[INFO_INDEX], 'en')).toBe(GHOST_TITLE);
  });

  test('shows its name in the translation table and is refused when the cell is left', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolNamingUnknownValue());
    await page.goto('/protocol/localization?table=open');
    const dialog = page.getByRole('dialog', {
      name: 'Translation table',
      exact: true,
    });
    const table = dialog.getByRole('table', {
      name: /^Everything participants see/,
    });
    const cellName = /^Stage · Welcome .*\bConfigure content English$/;

    // Read: the cell shows the name the text recorded.
    const cell = table.getByRole('button', { name: cellName });
    await expect(cell.locator('xpath=ancestor::td')).toContainText(
      'ghost welcome',
    );
    await expect(cell).toHaveAttribute('aria-invalid', 'false');

    // Edited, then left for another cell: refused at the cell, with the error.
    await cell.click();
    const box = table.getByRole('textbox', { name: cellName });
    await expect(box).toBeFocused();
    await expect(
      box.locator('[data-inline-value] data.variable-pill'),
    ).toHaveAttribute('value', 'ghost');
    await expect(box).toContainText(/ welcome$/);
    await page.keyboard.press('End');
    await page.keyboard.type(' there');
    await table
      .getByRole('button', {
        name: /^Stage · Your answers .*Configure content English$/,
      })
      .click();
    await expect(table.getByRole('button', { name: cellName })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(table.getByText(GHOST_PROBLEM)).toBeVisible();

    // Saving the table does not accept it.
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toBeVisible();
    await allowErroneousWriteToLand(page);
    const stored = await readProtocolJson(page);
    expect(contentIn(stored.stages[INFO_INDEX], 'en')).toBe(GHOST_TITLE);
  });
});

test.describe('deleting an attribute that stage text shows', () => {
  test('is refused while a stage shows it, and the usage names the stage', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithNickname({ shown: true }));
    await page.goto('/protocol/codebook');
    await page
      .getByRole('button', { name: 'Edit attribute ego_nickname', exact: true })
      .click();
    const ego = page.getByRole('rowgroup', { name: 'Ego', exact: true });

    // Only its use in the stage's text holds it: no form collects it.
    await expect(ego.getByRole('link')).toHaveCount(1);
    await expect(ego.getByRole('link', { name: 'Welcome' })).toHaveAttribute(
      'href',
      `/protocol/stage/${INFO_STAGE_ID}`,
    );
    await expect(
      ego.getByText(
        'To delete this attribute, first remove it from the stages listed under “Used in”.',
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Delete attribute' }),
    ).toHaveCount(0);

    // The same codebook offers the delete where nothing uses the attribute.
    await page
      .getByRole('button', { name: 'Edit attribute nickname', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: 'Delete attribute' }),
    ).toBeEnabled();

    const stored = await readProtocolJson(page);
    expect(stored.codebook.ego?.variables).toHaveProperty(EGO_NICKNAME_ID);
  });

  test('is allowed once no stage shows it', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithNickname({ shown: false }));
    await page.goto('/protocol/codebook');
    const row = page.getByRole('button', {
      name: 'Edit attribute ego_nickname',
      exact: true,
    });

    await row.click();
    await expect(
      page
        .getByRole('rowgroup', { name: 'Ego', exact: true })
        .getByRole('link'),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Delete attribute' }).click();
    await page
      .getByRole('dialog', { name: 'Delete attribute', exact: true })
      .getByRole('button', { name: 'Delete attribute', exact: true })
      .click();
    await expect(row).toHaveCount(0);
    const stored = await readProtocolJson(
      page,
      (protocol) =>
        protocol.codebook.ego?.variables?.[EGO_NICKNAME_ID] === undefined,
    );
    expect(stored.codebook.ego?.variables).not.toHaveProperty(EGO_NICKNAME_ID);
  });
});

/** What the cases of conditional text depend on, for one for each answer. */
const EACH_ANSWER = 'An answer';

/** The participant's mood, as stored text names it. */
const MOOD = attributeName('ego', EGO_MOOD_ID);

test.describe('conditional text', () => {
  test('is inserted from the Insert menu, words each answer of an attribute, and is edited from its pill', async ({
    architectPage: page,
    seed,
  }) => {
    const attributes = new TextAttributes(page);
    await seed(pipedTextProtocol());
    await openStage(page, INFO_STAGE_ID);

    // A new last word of the text, made conditional text, whose cases depend
    // on an answer: the selection is the words of the first case.
    await attributes.focusEnd(PAGE_TEXT);
    await page.keyboard.type(', friend');
    for (let letter = 0; letter < 'friend'.length; letter += 1) {
      await page.keyboard.press('Shift+ArrowLeft');
    }
    await attributes.insertConditionalText(PAGE_TEXT, EACH_ANSWER);
    const logic = attributes.conditionalTextSettings();
    await expect(logic.getByRole('textbox', { name: /^Show: / })).toHaveText([
      'friend',
      '',
      '',
      '',
      '',
    ]);
    // The participant's one categorical attribute is chosen, with a case for
    // each of its answers, one for any other and one for no answer.
    await expect(
      logic.getByRole('combobox', { name: 'Attribute mood' }),
    ).toBeVisible();
    await logic.getByRole('textbox', { name: 'Show: Happy' }).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('happy friend');
    await logic.getByRole('textbox', { name: 'Show: Sad' }).click();
    await page.keyboard.type('friend, take care');
    await page.keyboard.press('Escape');
    await expect(logic).toBeHidden();

    // The pill shows its versions.
    const pill = attributes.conditionalTextPills(PAGE_TEXT);
    await expect(pill).toHaveCount(1);
    await expect(pill).toHaveAccessibleName(/happy friend.*friend, take care/);

    const editor = new StageEditor(page);
    await editor.save();
    const saved = contentIn(
      await readStageJson(page, INFO_INDEX, (stage) =>
        JSON.stringify(stage).includes('take care'),
      ),
      'en',
    );
    const happy = optionCaseKey(MOOD_OPTION_IDS.happy);
    const sad = optionCaseKey(MOOD_OPTION_IDS.sad);
    // Stored as a select on the participant's mood, inside the line.
    expect(saved.startsWith('Welcome to the study, {')).toBe(true);
    const [choice, ...nested] = switchesIn(saved);
    expect(nested).toEqual([]);
    expect(choice?.argument).toBe(MOOD);
    expect(choice?.type).toBe('select');
    expect(choice?.keys).toEqual(expect.arrayContaining([happy, sad, 'other']));
    expect(saved).toContain(`${happy} {happy friend}`);
    expect(saved).toContain(`${sad} {friend, take care}`);

    // Edited from its pill.
    await openStage(page, INFO_STAGE_ID);
    await attributes.conditionalTextPills(PAGE_TEXT).click();
    await expect(logic).toBeVisible();
    const sadVersion = logic.getByRole('textbox', { name: 'Show: Sad' });
    await placeCaretAtEnd(sadVersion);
    await page.keyboard.type(' of yourself');
    await page.keyboard.press('Escape');
    await expect(logic).toBeHidden();
    await editor.save();
    const edited = contentIn(
      await readStageJson(page, INFO_INDEX, (stage) =>
        JSON.stringify(stage).includes('of yourself'),
      ),
      'en',
    );
    expect(edited).toContain(`${sad} {friend, take care of yourself}`);
    expect(edited).toContain(`${happy} {happy friend}`);
  });
});

test.describe('a function', () => {
  test('is inserted with its parameters, stored as a use of the function beside the stage, and edited from its pill', async ({
    architectPage: page,
    seed,
  }) => {
    const attributes = new TextAttributes(page);
    await seed(pipedTextProtocol());
    await openStage(page, INFO_STAGE_ID);

    await attributes.focusEnd(PAGE_TEXT);
    await page.keyboard.type(', ');
    await attributes.openMenu(PAGE_TEXT);
    await attributes
      .menu()
      .getByRole('option', { name: 'First letters (text, how many)' })
      .click();
    // The function goes in at once, with the keyboard in its attribute and
    // the menu of values of that attribute's type open.
    await expect(attributes.menu()).toBeHidden();
    const values = page.getByRole('listbox', { name: 'Choose a value' });
    await values
      .getByRole('option', { name: 'first_name', exact: true })
      .click();
    await expect(values).toBeHidden();
    // Tab moves to the next parameter, written in the pill itself.
    await page.keyboard.press('Tab');
    const letters = page.getByRole('textbox', {
      name: /^How many letters, First letters/,
    });
    await expect(letters).toBeFocused();
    await letters.fill('2');
    await page.keyboard.press('Enter');

    const editor = new StageEditor(page);
    await editor.save();
    const stage = await readStageJson(page, INFO_INDEX, (saved) =>
      JSON.stringify(saved).includes('function_'),
    );
    const [use, ...others] = Object.entries(stage.functions ?? {});
    expect(others).toEqual([]);
    if (use === undefined) throw new Error('the stage has no function');
    const [functionId, definition] = use;
    expect(definition).toEqual({
      function: 'firstLetters',
      from: { value: FIRST_NAME },
      count: { number: 2 },
    });
    const name = dynamicValueNameFor({ kind: 'function', id: functionId });
    expect(contentIn(stage, 'en')).toBe(`Welcome to the study, {${name}}`);

    // Edited in its pill: the same use of the function, with a new count.
    await openStage(page, INFO_STAGE_ID);
    const count = page.getByRole('textbox', {
      name: /^How many letters, First letters/,
    });
    await expect(count).toHaveValue('2');
    await count.fill('3');
    await page.keyboard.press('Enter');
    await editor.save();
    const edited = await readStageJson(page, INFO_INDEX, (saved) =>
      JSON.stringify(saved).includes('"count":{"number":3}'),
    );
    expect(edited.functions).toEqual({
      [functionId]: {
        function: 'firstLetters',
        from: { value: FIRST_NAME },
        count: { number: 3 },
      },
    });
  });

  test('has settings that keep clear of the bar while the header is above it', async ({
    architectPage: page,
    seed,
  }) => {
    // High enough for a pill below the header, the bar and the stage's title.
    await page.setViewportSize({ width: 1280, height: 900 });
    const attributes = new TextAttributes(page);
    await seed(pipedTextProtocol());
    await openStage(page, INFO_STAGE_ID);
    await attributes.focusEnd(PAGE_TEXT);
    await attributes.insert(PAGE_TEXT, 'First letters (text, how many)');
    await page.keyboard.press('Escape');

    // Settings with so many parameters that they fill the room.
    await page.addStyleTag({
      content: '[data-function-popover] { min-height: 1500px; }',
    });
    const pill = attributes
      .textbox(PAGE_TEXT)
      .locator('[data-inline-value^="function_"]');
    // Back to the top, where the header is, and clicked as a hand would:
    // Playwright's own click scrolls the page first.
    await page.getByRole('main').evaluate((main) => {
      main.parentElement?.scrollTo({ top: 0, behavior: 'instant' });
    });
    await expect(pill).toBeInViewport();
    const box = await pill.boundingBox();
    if (box === null) throw new Error('expected the pill to be drawn');
    await page.mouse.click(box.x + 14, box.y + box.height / 2);
    const settings = page.getByRole('dialog', {
      name: 'First letters',
      exact: true,
    });
    await expect(settings).toBeVisible();
    const header = page
      .getByRole('banner')
      .getByRole('link', { name: 'Architect' });
    await expect(header).toBeInViewport();
    const pages = page.getByRole('navigation', { name: 'Protocol pages' });
    const roomBelowBar = async () => {
      const [popover, links] = [
        await settings.boundingBox(),
        await pages.boundingBox(),
      ];
      if (popover === null || links === null) return Number.NaN;
      return popover.y - (links.y + links.height);
    };
    await expect.poll(roomBelowBar).toBeGreaterThan(0);
    const room = Math.round(await roomBelowBar());

    // In one step, so that nothing scrolls after the header has left or come.
    const scrollTo = (top: number) =>
      page.getByRole('main').evaluate((main, to) => {
        main.parentElement?.scrollTo({ top: to, behavior: 'instant' });
      }, top);
    await scrollTo(100);
    await expect(header).not.toBeInViewport();
    await expect.poll(roomBelowBar).toBeGreaterThan(0);
    await scrollTo(0);
    await expect(header).toBeInViewport();
    await expect.poll(async () => Math.round(await roomBelowBar())).toBe(room);
  });
});

test.describe('a dynamic attribute', () => {
  test('is created with a type and cases from the Attribute menu, inserted by its name, and changed from its pill', async ({
    architectPage: page,
    seed,
  }) => {
    const attributes = new TextAttributes(page);
    await seed(pipedTextProtocol());
    await openStage(page, INFO_STAGE_ID);

    await attributes.focusEnd(PAGE_TEXT);
    await page.keyboard.type(', ');
    await attributes.openMenu(PAGE_TEXT);
    await attributes
      .menuGroup('Ego, Attributes')
      .getByRole('option', { name: /^Create dynamic attribute/ })
      .click();
    const editor = new DynamicAttributeEditor(page, 'the ego');
    await editor.describe('Known as', 'Text');
    await editor.dependOnRules();

    // The first name of those who gave one, and no value otherwise.
    const rule = await editor.addRule();
    await rule.getByRole('radio', { name: /^Ego - / }).check({ force: true });
    await selectAttribute(rule, 'first_name');
    await selectOperator(rule, 'exists');
    await finishRule(rule);
    const [caseValue, otherwise] = await editor.values(2);
    await editor.choose(caseValue, /^first_name/);

    // Otherwise has to be chosen, even when it is that there is no value.
    await editor.saveButton().click();
    await expect(
      editor.dialog.getByText('Choose a value.', { exact: true }),
    ).toBeVisible();
    await editor.choose(otherwise, /^No value/);
    await expect(
      editor.dialog.getByText(
        'The value is first_name if first_name has an answer, and no value otherwise.',
      ),
    ).toBeVisible();
    await editor.save();
    await attributes.expectPills(PAGE_TEXT, ['Known as']);

    // Its pill opens it again.
    await attributes.pills(PAGE_TEXT).click();
    await expect(editor.name()).toHaveValue('Known as');
    await editor.name().fill('Name to use');
    await editor.save();
    await attributes.expectPills(PAGE_TEXT, ['Name to use']);

    // The stage keeps the attribute until it is saved.
    expect(
      (await readProtocolJson(page)).codebook.ego?.dynamicAttributes ?? {},
    ).toEqual({});
    await new StageEditor(page).save();
    const protocol = await readProtocolJson(page, (saved) =>
      JSON.stringify(saved.stages).includes('_dynamic_'),
    );
    const ego = protocol.codebook.ego;
    const [created, ...others] = Object.entries(ego?.dynamicAttributes ?? {});
    expect(others).toEqual([]);
    if (created === undefined) throw new Error('no dynamic attribute');
    const [id, attribute] = created;
    const [conditionId, ...conditions] = Object.keys(ego?.conditions ?? {});
    expect(conditions).toEqual([]);
    expect(attribute).toEqual({
      name: 'Name to use',
      type: 'text',
      value: {
        cases: [{ conditionId, when: 'met', value: { value: FIRST_NAME } }],
      },
    });
    const name = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'ego',
      id,
    });
    expect(contentIn(protocol.stages[INFO_INDEX], 'en')).toBe(
      `Welcome to the study, {${name}}`,
    );
  });
});

test.describe('a label pill', () => {
  test('opens the node type’s label in a dialog, which the stage writes to the codebook when it is saved', async ({
    architectPage: page,
    seed,
  }) => {
    await seed(protocolWithCensus());
    const before = (await readProtocolJson(page)).codebook.node?.[PERSON_TYPE]
      ?.label;
    if (before === undefined) throw new Error('the type has a label');
    await page.goto(`/protocol/stage/${CENSUS_STAGE_ID}`);
    await page.getByRole('button', { name: 'Edit prompt' }).click();
    const prompt = page.getByRole('textbox', { name: 'Prompt text' });
    await expect(prompt).toBeEditable();
    await expectPillNames(prompt, ['First node: label', 'Second node: label']);

    await prompt.locator('[data-inline-value]').first().click();
    const labelDialog = page.getByRole('dialog', {
      name: 'Label of Person nodes',
    });
    await expect(labelDialog).toBeVisible();
    // The Label, which applies to every Person node.
    await expect(
      labelDialog.getByText(/This is the label of every Person node\./),
    ).toBeVisible();
    // An edit changes the starting Label.
    await placeCaretAtEnd(labelDialog.getByRole('textbox', { name: 'Label' }));
    await page.keyboard.type(' ⭐');
    await labelDialog
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(labelDialog).toBeHidden();

    // Saving the prompt keeps the edit in the stage being edited.
    const promptDialog = page.getByRole('dialog').filter({ has: prompt });
    await promptDialog
      .getByRole('button', { name: 'Save', exact: true })
      .click();
    await expect(promptDialog).toBeHidden();

    // Nothing is written until the stage is saved. Read after the label's and
    // the prompt's dialogs have both closed, so that a write made when either
    // closed would already be in the protocol.
    expect(
      (await readProtocolJson(page)).codebook.node?.[PERSON_TYPE]?.label,
    ).toEqual(before);
    await new StageEditor(page).save();
    const saved = await readProtocolJson(
      page,
      (protocol) =>
        protocol.codebook.node?.[PERSON_TYPE]?.label?.en !== before.en,
    );
    const edited = saved.codebook.node?.[PERSON_TYPE]?.label;
    if (edited === undefined) throw new Error('the label was not changed');
    expect(edited.en).toMatch(/ ⭐$/);
  });
});

async function expectNames(
  boxes: Locator,
  names: readonly (string | RegExp)[],
): Promise<void> {
  expect(names.length).toBeGreaterThan(0);
  await expect(boxes).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(boxes.nth(index)).toHaveAccessibleName(name);
  }
}

/** The name that each pill in a text box shows, in order. */
async function expectPillNames(
  box: Locator,
  names: readonly string[],
): Promise<void> {
  const pills = box.locator('[data-inline-value] data.variable-pill');
  await expect(pills).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(pills.nth(index)).toHaveAttribute('value', name);
  }
}
