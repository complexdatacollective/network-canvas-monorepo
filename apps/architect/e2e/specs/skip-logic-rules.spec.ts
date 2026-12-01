import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { expect, test } from '../fixtures/architect-test.js';
import {
  PERSON_TYPE,
  protocolWithCensus,
} from '../fixtures/piped-text-protocol.js';
import { loadAllInterfacesFixture } from '../helpers/load-fixture.js';
import { readProtocolJson } from '../helpers/read-store.js';
import { selectOrCreateNodeType } from '../pageobjects/editor-sections/entity-types.js';
import { configureStageFilter } from '../pageobjects/editor-sections/filter.js';
import { configureSkipLogic } from '../pageobjects/editor-sections/skip-logic.js';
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

  for (const item of await ruleItems.all()) {
    await expect(item.getByText('or', { exact: true })).toHaveCount(0);
    await expect(item.getByText('and', { exact: true })).toHaveCount(0);
  }
  await expect(
    section.getByRole('radio', { name: 'Any rule can match', exact: true }),
  ).toBeChecked();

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

test('rules in a node type’s Label compare a function and never ask whether the node is the participant, and the Label’s conditions store them', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithCensus());
  await page.goto('/protocol/codebook');
  await page
    .getByRole('region', { name: 'Person node type' })
    .getByRole('button', { name: 'Edit entity' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Edit this node type' });
  const section = dialog.getByRole('region', { name: 'Label' });
  await section.getByRole('button', { name: 'Label', exact: true }).click();

  // The Label becomes one word, made inline logic.
  const label = section.getByRole('textbox', { name: 'Label' });
  await label.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Friend');
  await page.keyboard.press('Shift+Home');
  await section.getByRole('button', { name: 'Logic', exact: true }).click();
  const logic = new TextAttributes(page).logicPopover();
  await expect(logic.getByRole('combobox', { name: 'Logic' })).toHaveText(
    'If … else',
  );

  const rule = page.getByRole('dialog', { name: 'Construct a Rule' });
  // The Label is shown wherever the node appears, and whether a node is the
  // participant is known only in a Family Pedigree stage’s person form, so
  // a rule about the node offers only its attributes and its presence.
  await logic.getByRole('button', { name: 'Add new rule' }).click();
  const nodeTarget = rule.getByRole('radio', { name: /^Node - / });
  await expect(nodeTarget).toHaveCount(1);
  await nodeTarget.check({ force: true });
  await expect(
    rule.getByRole('listbox', { name: 'Rule type' }).getByRole('option'),
  ).toHaveCount(2);
  await expect(rule.getByRole('option', { name: /^Participant/ })).toHaveCount(
    0,
  );

  // A function's result, compared.
  await rule
    .getByRole('radio', { name: /^Function - / })
    .check({ force: true });
  await rule.getByRole('option', { name: 'Node number' }).click();
  await rule
    .getByRole('combobox', { name: 'Operator' })
    .selectOption({ label: 'is greater than' });
  await rule.getByRole('spinbutton').fill('1');
  await rule.getByRole('button', { name: 'Finish and Close' }).click();
  await expect(rule).toBeHidden();
  await expect(
    logic.getByRole('group', { name: 'Rules' }).getByRole('listitem'),
  ).toHaveCount(1);

  await logic.getByRole('textbox', { name: 'Show: Otherwise' }).click();
  await page.keyboard.type('Someone');
  await page.keyboard.press('Escape');
  await expect(logic).toBeHidden();
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  await expect(dialog).toBeHidden();

  const saved = await readProtocolJson(
    page,
    (protocol) => protocol.codebook.node?.[PERSON_TYPE]?.label !== 'default',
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
    function: 'nodeNumber',
    about: 'node',
  });
});

test('rules in a node type’s dynamic attribute ask whether the node is the participant, and the node type’s conditions store them', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithCensus());
  await page.goto('/protocol/codebook');
  await page
    .getByRole('region', { name: 'Person node type' })
    .getByRole('button', { name: 'Edit entity' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Edit this node type' });
  await dialog
    .getByRole('region', { name: 'Dynamic attributes' })
    .getByRole('button', { name: 'Create dynamic attribute' })
    .click();
  const create = page.getByRole('dialog', {
    name: 'Create a dynamic attribute',
  });
  await create.getByRole('textbox', { name: 'Name' }).fill('Address');

  // The value becomes one word, made inline logic.
  await create.getByRole('textbox', { name: 'Value' }).click();
  await page.keyboard.type('you');
  await page.keyboard.press('Shift+Home');
  await create.getByRole('button', { name: 'Logic', exact: true }).click();
  const logic = new TextAttributes(page).logicPopover();
  await expect(logic.getByRole('combobox', { name: 'Logic' })).toHaveText(
    'If … else',
  );

  // Whether the node is the participant: a basis of a rule about a node,
  // which only a dynamic attribute and a Family Pedigree person form offer.
  const rule = page.getByRole('dialog', { name: 'Construct a Rule' });
  await logic.getByRole('button', { name: 'Add new rule' }).click();
  await rule.getByRole('radio', { name: /^Node - / }).check({ force: true });
  await rule.getByRole('option', { name: /^Participant/ }).click();
  await rule
    .getByRole('radio', { name: 'The node is the participant' })
    .check({ force: true });
  await rule.getByRole('button', { name: 'Finish and Close' }).click();
  await expect(rule).toBeHidden();
  await expect(
    logic.getByRole('group', { name: 'Rules' }).getByRole('listitem'),
  ).toHaveCount(1);

  await logic.getByRole('textbox', { name: 'Show: Otherwise' }).click();
  await page.keyboard.type('this person');
  await page.keyboard.press('Escape');
  await expect(logic).toBeHidden();
  await create.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(create).toBeHidden();
  await dialog.getByRole('button', { name: 'Save entity' }).click();
  await expect(dialog).toBeHidden();

  const saved = await readProtocolJson(
    page,
    (protocol) =>
      Object.keys(
        protocol.codebook.node?.[PERSON_TYPE]?.dynamicAttributes ?? {},
      ).length > 0,
  );
  const person = saved.codebook.node?.[PERSON_TYPE];
  const conditions = Object.entries(person?.conditions ?? {});
  expect(conditions).toHaveLength(1);
  const [conditionId, condition] = conditions[0] ?? [];
  expect(condition?.rules).toEqual([
    expect.objectContaining({ type: 'participant', options: { is: true } }),
  ]);
  const [address, ...others] = Object.values(person?.dynamicAttributes ?? {});
  expect(others).toEqual([]);
  expect(address?.name).toBe('Address');
  // The value is a select on the condition, inside the line.
  expect(address?.text.en).toBe(
    `{${dynamicValueNameFor({ kind: 'condition', conditionId: conditionId ?? '' })}, select, true {you} other {this person}}`,
  );
});

test('skip logic offers neither the participant rule nor a function rule', async ({
  architectPage: page,
  seed,
}) => {
  await seed(protocolWithCensus());
  const editor = new StageEditor(page);
  await editor.createNew('Information');
  await editor.setStageName('Skippable Screen');
  const section = editor.section('Skip logic');
  await section.getByRole('switch', { name: 'Skip logic' }).click();
  await section
    .getByRole('button', { name: 'Add new skip logic rule' })
    .click();
  const rule = page.getByRole('dialog', { name: 'Construct a Rule' });
  await expect(rule).toBeVisible();
  // The rule's targets have rendered before the check that one is missing.
  const nodeTarget = rule.getByRole('radio', { name: /^Node - / });
  await expect(nodeTarget).toHaveCount(1);
  await expect(rule.getByRole('radio', { name: /^Function - / })).toHaveCount(
    0,
  );
  await nodeTarget.check({ force: true });
  await expect(
    rule.getByRole('listbox', { name: 'Rule type' }).getByRole('option'),
  ).toHaveCount(2);
  await expect(rule.getByRole('option', { name: /^Participant/ })).toHaveCount(
    0,
  );
});
