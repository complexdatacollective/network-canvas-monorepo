import type { Locator, Page } from '@playwright/test';

import { CurrentProtocolSchema } from '@codaco/protocol-validation';

import { expect, test } from '../fixtures/architect-test.js';
import {
  PERSON_TYPE,
  protocolWithCensus,
} from '../fixtures/piped-text-protocol.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import { DynamicAttributeEditor } from '../pageobjects/dynamic-attribute-editor.js';
import { selectOrCreateNodeType } from '../pageobjects/editor-sections/entity-types.js';
import { configureStageFilter } from '../pageobjects/editor-sections/filter.js';
import {
  chooseFunction,
  chooseJoin,
  finishNumberRule,
  ruleDialog,
  selectAttribute,
} from '../pageobjects/editor-sections/rule-builder.js';
import { configureSkipLogic } from '../pageobjects/editor-sections/skip-logic.js';
import { writeHeadingAndText } from '../pageobjects/rich-text.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { TextAttributes } from '../pageobjects/text-attributes.js';

/**
 * #1399: a skip-logic rule card was a `<button>` containing another
 * `<button>` (the entity chip) and a handful of `<div>`s, which is invalid
 * HTML and gave assistive technology a second, dead target inside the real
 * one. Every card was also named "Edit rule", and every delete control
 * "Delete rule".
 *
 * These assertions live here rather than only in vitest because the two
 * things that were broken depend on a real browser: the accessible name of
 * the card is computed by the browser from the rule's own sentence — spacing
 * included, which jsdom cannot decide without a stylesheet — and the names are
 * assembled through `aria-labelledby` references to hidden elements, a rule
 * of the accessible-name algorithm rather than of the DOM.
 */

// The rule builder's own description of a card, which is what its Edit
// control is named after.
const FLAGGED_RULE =
  'person where flagged (attribute type: Boolean) is exactly equal to true';
const HIGHLIGHTED_RULE =
  'person where highlighted (attribute type: Boolean) is exactly equal to true';

test('skip-logic rule cards carry valid, distinct semantics', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });

  const editor = new StageEditor(architectPage);
  await editor.createNew('Information');
  await editor.setStageName('Skippable Screen');

  await configureSkipLogic(editor, architectPage, {
    action: 'Skip this stage',
    rules: [
      {
        kind: 'alterBooleanAttribute',
        nodeTypeName: 'person',
        variableName: 'flagged',
        value: true,
      },
      {
        kind: 'alterBooleanAttribute',
        nodeTypeName: 'person',
        variableName: 'highlighted',
        value: true,
      },
    ],
    join: 'Any rule',
  });

  const section = editor.section('Skip logic');
  const rules = editor.field('skipLogic.filter');

  // The rule builder is the group targeted by the visible field label; the
  // label used to point at nothing at all. It is a `<fieldset>`, whose
  // implicit role is `group`, and that is not a role that may carry
  // `aria-required` (axe reports it as `aria-allowed-attr`), so the
  // requirement has to be announced by the description the group names.
  expect(
    await rules.evaluate((element) => {
      const label = element.querySelector('label');
      const target = label && document.getElementById(label.htmlFor);
      const description = (target?.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ');
      return {
        element: target?.tagName.toLowerCase() ?? null,
        required: target?.getAttribute('aria-required') ?? null,
        describedAsRequired: /Required/.test(description),
      };
    }),
  ).toEqual({
    element: 'fieldset',
    required: null,
    describedAsRequired: true,
  });
  const ruleItems = rules.getByRole('list').getByRole('listitem');
  await expect(ruleItems).toHaveCount(2);

  await expect(
    section.getByRole('combobox', { name: 'Rule matching' }),
  ).toHaveText('any');
  await expect(
    section.getByText('Skip this stage if any of these is true:'),
  ).toBeVisible();

  for (const sentence of [FLAGGED_RULE, HIGHLIGHTED_RULE]) {
    await expect(
      section.getByRole('button', {
        name: `Edit rule: ${sentence}`,
        exact: true,
      }),
    ).toHaveCount(1);
    await expect(
      section.getByRole('button', {
        name: `Delete rule: ${sentence}`,
        exact: true,
      }),
    ).toHaveCount(1);
  }

  // `<button>` takes phrasing content and never another control.
  const card = section.getByRole('button', {
    name: `Edit rule: ${FLAGGED_RULE}`,
    exact: true,
  });
  expect(
    await card.evaluate((element) => ({
      controls: element.querySelectorAll(
        'button, a, input, select, textarea, [tabindex]',
      ).length,
      flow: element.querySelectorAll('div, p, fieldset, ul, ol, li').length,
    })),
  ).toEqual({ controls: 0, flow: 0 });
});

test('network-filter rules use the same editable-list workflow', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { name: 'All Interfaces', assets });

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');
  await editor.setStageName('Filtered Network');
  await selectOrCreateNodeType(architectPage, 'person');

  await configureStageFilter(editor, {
    rules: [
      {
        kind: 'alterBooleanAttribute',
        nodeTypeName: 'person',
        variableName: 'flagged',
        value: true,
      },
    ],
  });

  const section = editor.section('Filter network');
  const rules = editor.field('filter');

  await expect(rules.getByRole('list').getByRole('listitem')).toHaveCount(1);
  await expect(
    section.getByRole('button', { name: 'Add new filter rule' }),
  ).toHaveCount(1);
  await expect(
    section.getByRole('button', {
      name: `Edit rule: ${FLAGGED_RULE}`,
      exact: true,
    }),
  ).toHaveCount(1);
});

/**
 * Chooses a rule about the node itself in the open dialog, and checks that the
 * rule can ask about its attributes or its presence, and not about whether the
 * node is the participant.
 */
const expectNodeRulesWithoutParticipant = async (rule: Locator) => {
  const nodeTarget = rule.getByRole('radio', { name: /^Node - / });
  await expect(nodeTarget).toHaveCount(1);
  await nodeTarget.check({ force: true });
  await expect(
    rule.getByRole('listbox', { name: 'Rule type' }).getByRole('option'),
  ).toHaveCount(2);
  await expect(rule.getByRole('option', { name: /^Participant/ })).toHaveCount(
    0,
  );
};

/**
 * Closes the menu of the first parameter of a function, which opens as soon as
 * the function is chosen. A menu takes the keyboard a moment after it is
 * drawn, and Escape before then goes to the rule.
 */
const closeParameterMenu = async (page: Page) => {
  const menu = page.getByRole('dialog', { name: 'Choose a value' });
  await expect(menu.getByRole('combobox')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
};

test('rules in a node type’s label compare a function and never ask whether the node is the participant, and the label’s conditions store them', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithCensus());
  await page.goto('/protocol/codebook');
  await page
    .getByRole('rowgroup', { name: 'Person', exact: true })
    .getByRole('button', { name: 'Edit type' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Edit this node type' });

  // The Label becomes one word, made conditional text.
  const label = dialog.getByRole('textbox', { name: 'Label', exact: true });
  await label.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Friend');
  await page.keyboard.press('Shift+Home');
  const attributes = new TextAttributes(page);
  await attributes.insertConditionalText('Label', 'Rules');
  const logic = attributes.conditionalTextSettings();

  const rule = ruleDialog(page);
  // The Label is shown wherever the node appears, and whether a node is the
  // participant is known only in a Family Pedigree stage’s person form, so
  // a rule about the node offers only its attributes and its presence.
  await logic.getByRole('button', { name: 'Add a rule' }).click();
  await expectNodeRulesWithoutParticipant(rule);

  // A function's result, compared.
  // The protocol has only one node type, so it is filled in and no menu opens.
  await chooseFunction(rule, /^Number of nodes/);
  await expect(
    rule.getByRole('button', { name: /^Node type, Number of nodes/ }),
  ).toHaveText('Person');

  // Another function is chosen from a popover. Escape closes the popover, and
  // not the rule or the function that it already compares.
  const change = rule.getByRole('button', { name: 'Change function' });
  const functions = page.getByRole('listbox', { name: 'Functions' });
  await change.click();
  await expect(
    page.getByRole('combobox', { name: 'Find a function' }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(functions).toBeHidden();
  await expect(change).toBeFocused();
  await expect(
    rule.getByRole('button', { name: /^Node type, Number of nodes/ }),
  ).toBeVisible();
  await change.click();
  await functions.getByRole('option', { name: /^Number of edges/ }).click();
  await expect(functions).toBeHidden();
  await closeParameterMenu(page);
  await finishNumberRule(rule, 'is greater than', 1);
  await expect(
    logic.getByRole('button', {
      name: 'Edit rule: Number of edges (any type) (function) is greater than 1',
    }),
  ).toBeVisible();

  await logic.getByRole('textbox', { name: 'Show: Otherwise' }).click();
  await page.keyboard.type('Someone');
  await page.keyboard.press('Escape');
  await expect(logic).toBeHidden();
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  await expect(dialog).toBeHidden();

  const saved = await readProtocolJson(
    page,
    (protocol) =>
      protocol.codebook.node?.[PERSON_TYPE]?.label?.en?.includes('Someone') ===
      true,
  );
  const person = saved.codebook.node?.[PERSON_TYPE];
  const conditions = Object.values(person?.conditions ?? {});
  expect(conditions).toHaveLength(1);
  const [functionRule, ...others] = conditions[0]?.rules ?? [];
  expect(others).toEqual([]);
  expect(functionRule).toMatchObject({
    type: 'function',
    options: { operator: 'GREATER_THAN', value: 1 },
  });
  const functionId =
    functionRule?.type === 'function' ? functionRule.options.function : '';
  expect(person?.functions?.[functionId]).toEqual({
    function: 'numberOfEdges',
    about: 'node',
  });
});

test('rules in a node type’s dynamic attribute never ask whether the node is the participant', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithCensus());
  await page.goto('/protocol/codebook');
  await page
    .getByRole('rowgroup', { name: 'Person', exact: true })
    .getByRole('button', { name: 'Edit type' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Edit this node type' });
  await dialog
    .getByRole('region', { name: 'Dynamic attributes' })
    .getByRole('button', { name: 'Create dynamic attribute' })
    .click();
  const editor = new DynamicAttributeEditor(page, 'Person nodes');
  await editor.describe('Is a couple', 'Boolean');

  // Codebook text has no stage, so it never knows whether its node is the
  // participant: only the fields of a Family Pedigree stage’s person form
  // do (covered in protocol-builder's useEditorEnvironment tests). A rule
  // about the node offers only its attributes and its presence, as in the
  // Label.
  const rule = await editor.addRule();
  await expectNodeRulesWithoutParticipant(rule);

  // The Boolean is true when its rule matches, here on a function's result.
  await chooseFunction(rule, /^Number of edges/);
  await closeParameterMenu(page);
  await finishNumberRule(rule, 'is exactly', 2);
  await editor.save();
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  await expect(dialog).toBeHidden();

  const saved = await readProtocolJson(
    page,
    (protocol) =>
      protocol.codebook.node?.[PERSON_TYPE]?.dynamicAttributes !== undefined,
  );
  const person = saved.codebook.node?.[PERSON_TYPE];
  const [attribute, ...others] = Object.values(person?.dynamicAttributes ?? {});
  expect(others).toEqual([]);
  if (attribute?.type !== 'boolean') throw new Error('no Boolean attribute');
  expect(attribute.name).toBe('Is a couple');
  const [asked, ...rules] =
    person?.conditions?.[attribute.conditionId]?.rules ?? [];
  expect(rules).toEqual([]);
  if (asked?.type !== 'function') throw new Error('no rule on a function');
  expect(asked.options).toMatchObject({ operator: 'EXACTLY', value: 2 });
  expect(person?.functions?.[asked.options.function]).toEqual({
    function: 'numberOfEdges',
    about: 'node',
  });
});

/** A dynamic attribute of the interview, which a rule can compare. */
const WAVE = 'c2f6a9d0-54b1-4f7e-8a3d-1e90b7c5d264';

const protocolWithInterviewAttribute = () => {
  const protocol = protocolWithCensus();
  return CurrentProtocolSchema.parse({
    ...protocol,
    codebook: {
      ...protocol.codebook,
      interview: {
        dynamicAttributes: {
          [WAVE]: { name: 'wave', type: 'number', value: { number: 2 } },
        },
      },
    },
  });
};

test('skip logic compares the result of a function and a dynamic attribute of the interview, and stores both rules', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithInterviewAttribute());
  const editor = new StageEditor(page);
  await editor.createNew('Information');
  await editor.setStageName('Skippable Screen');
  const section = editor.section('Skip logic');
  await section.getByRole('switch', { name: 'Skip logic' }).click();
  await section
    .getByRole('radio', { name: 'Skip this stage', exact: true })
    .click();
  const add = section.getByRole('button', { name: 'Add new skip logic rule' });
  const rule = ruleDialog(page);

  await add.click();
  await chooseFunction(rule, /^Number of nodes/);
  // The protocol's only node type is chosen already.
  await expect(
    rule.getByRole('button', { name: /^Node type, Number of nodes: Person\./ }),
  ).toBeVisible();
  await finishNumberRule(rule, 'is greater than', 3);

  await add.click();
  await rule
    .getByRole('radio', { name: /^Interview - / })
    .check({ force: true });
  await selectAttribute(rule, 'wave');
  await finishNumberRule(rule, 'is exactly', 2);

  await chooseJoin(section, 'All rules');
  await writeHeadingAndText(editor.richText(), 'Welcome', 'Thank you.');
  await editor.save();
  const saved = await readProtocolJson(page, (protocol) =>
    protocol.stages.some(({ label }) => label === 'Skippable Screen'),
  );
  const stage = saved.stages.find(({ label }) => label === 'Skippable Screen');
  const functions = Object.entries(stage?.functions ?? {});
  expect(functions).toEqual([
    [expect.any(String), { function: 'numberOfNodes', nodeType: PERSON_TYPE }],
  ]);
  expect(stage?.skipLogic).toEqual({
    action: 'SKIP',
    filter: {
      join: 'AND',
      rules: [
        {
          id: expect.any(String),
          type: 'function',
          options: {
            function: functions[0]?.[0],
            operator: 'GREATER_THAN',
            value: 3,
          },
        },
        {
          id: expect.any(String),
          type: 'interview',
          options: { attribute: WAVE, operator: 'EXACTLY', value: 2 },
        },
      ],
    },
  });
});

test('a stage filter offers a function and no rule about the ego or the interview', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithInterviewAttribute());
  const editor = new StageEditor(page);
  await editor.createNew('Sociogram');
  await editor.setStageName('Filtered Network');
  await selectOrCreateNodeType(page, 'Person');
  const section = editor.section('Filter network');
  await section.getByRole('switch', { name: 'Filter network' }).click();
  await section.getByRole('button', { name: 'Add new filter rule' }).click();
  const rule = ruleDialog(page);
  // The rule's targets have rendered before the check that two are missing.
  await expect(rule.getByRole('radio', { name: /^Node - / })).toHaveCount(1);
  await expect(rule.getByRole('radio', { name: /^Function - / })).toHaveCount(
    1,
  );
  await expect(rule.getByRole('radio', { name: /^Interview - / })).toHaveCount(
    0,
  );
  await expect(rule.getByRole('radio', { name: /^Ego - / })).toHaveCount(0);
});
