import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  DynamicValueRole,
  DynamicValueSiteContext,
  RuleSite,
} from '@codaco/protocol-validation';

import { CaseRules } from '../../fields/dynamicText/CaseRules.tsx';
import type { FunctionRuleSource } from '../../fields/dynamicText/editorEnvironment.ts';
import { entitiesInContext } from '../../fields/dynamicText/useEditorEnvironment.ts';
import { namingFor } from '../../fields/dynamicText/valueNaming.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import type { ConditionDraft } from '../../localization/conditionText.ts';
import { dynamicValueChoices } from '../../localization/dynamicValueCatalog.ts';
import {
  attributeField,
  chooseAttributeById,
  openAttributePicker,
} from '../../testing/attributePicker.ts';
import { enIntl } from '../../testing/i18n.ts';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import { type ConditionScope, storedCondition } from '../conditionScope.ts';
import type { RuleDraft } from '../rule.ts';
import {
  describeRule,
  type FunctionRuleReading,
  type RuleProblemCode,
} from '../ruleDescription.ts';
import RulePreview from '../RulePreview.tsx';
import { shortRuleSentence } from '../shortRuleSentence.ts';
import { ruleSections, testCodebook } from './fixtures.ts';
import { RuleEditorHost, ValidatedRuleSetField } from './ruleEditorHost.tsx';
import {
  findRuleEditor,
  pressFinishAndClose,
  saveRule,
} from './ruleEditorSteps.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const AGE = testVariableId('age');
const RULE = testId('rule/contextual');

const contextual = (
  attribute: string,
  operator: string,
  value?: unknown,
): RuleDraft => ({
  id: RULE,
  type: 'contextual',
  options: { attribute, operator, ...(value !== undefined && { value }) },
});

let latest: ConditionDraft = { rules: [] };

/** The rules of one case, for text that refers to the nodes of `roles`. */
function Case({
  roles,
  subject,
  initial = { rules: [] },
}: Readonly<{
  roles: readonly DynamicValueRole[];
  subject: ConditionScope['subject'];
  initial?: ConditionDraft;
}>) {
  const [condition, setCondition] = useState(initial);
  const types =
    subject === undefined
      ? []
      : 'types' in subject
        ? subject.types
        : [subject.type];
  const context: DynamicValueSiteContext = {
    roles: new Set(roles),
    variablesFor: () => ({}),
    nodeTypesOf: () => types,
  };
  const functionRules: FunctionRuleSource = {
    naming: namingFor(enIntl, { context, codebook: testCodebook }),
    choices: dynamicValueChoices(context),
    entities: entitiesInContext(context),
    codebook: testCodebook,
    functions: {},
    languages: ['en', 'es'],
  };
  return (
    <TextEnvironment
      scope={{
        aboutChoices: roles.filter(
          (role) => role === 'node' || role === 'dyadSource',
        ),
        codebook: testCodebook,
        subject,
        allowEgoRules: false,
        functionRules,
      }}
    >
      <CaseRules
        name="case"
        condition={condition}
        onChange={(next) => {
          latest = next;
          setCondition(next);
        }}
        showsProblem
        readOnly={false}
      />
    </TextEnvironment>
  );
}

const renderCase = (props: Parameters<typeof Case>[0]) => {
  latest = props.initial ?? { rules: [] };
  render(
    <RuleEditorHost sections={ruleSections()}>
      <Case {...props} />
    </RuleEditorHost>,
  );
};

let stored: unknown;

function Probe() {
  stored = useStageValue('skipLogic.filter');
  return null;
}

const renderSite = (site: RuleSite, rules?: readonly RuleDraft[]) => {
  stored = undefined;
  render(
    <RuleEditorHost sections={ruleSections(rules)}>
      <ValidatedRuleSetField
        name="skipLogic.filter"
        site={site}
        {...(site === 'panelDataFile' && {
          dataFileRows: { nodeType: PERSON, attributes: new Set([AGE]) },
        })}
      />
      <Probe />
    </RuleEditorHost>,
  );
};

const addRule = async (user: UserEvent) => {
  await user.click(
    screen.getByRole('button', { name: /^Add (a|new) .*rule$/ }),
  );
  return findRuleEditor();
};

const target = (dialog: HTMLElement, name: RegExp) =>
  within(dialog).getByRole('radio', { name });

const chooseOperator = async (user: UserEvent, operator: string) =>
  user.selectOptions(
    await screen.findByRole('combobox', { name: /Operator/ }),
    operator,
  );

const rowsIn = (popup: HTMLElement) =>
  [...popup.querySelectorAll<HTMLElement>('[data-attribute-id]')].map(
    (row) => ({
      id: row.dataset.attributeId,
      unavailable: row.dataset.unavailable !== undefined,
    }),
  );

/** Why the attribute `id`, which is listed, cannot be chosen. */
const reasonOf = async (user: UserEvent, popup: HTMLElement, id: string) => {
  const row = popup.querySelector<HTMLElement>(`[data-attribute-id="${id}"]`);
  if (row?.dataset.unavailable === undefined) {
    throw new Error(`${id} is not listed as unavailable`);
  }
  await user.click(row);
  return row.textContent;
};

describe('a rule of a condition about the one node of one type', () => {
  it('lists the contextual attributes after the attributes of the type, and stores no type', async () => {
    const user = userEvent.setup();
    renderCase({
      roles: ['node'],
      subject: { entity: 'node', type: PERSON },
    });
    const dialog = await addRule(user);
    expect(
      within(dialog)
        .getAllByRole('radio', { name: / - / })
        .map((radio) => radio.closest('label')?.textContent.split(' - ')[0]),
    ).toEqual(['Node', 'Edge', 'Interview', 'Function']);
    await user.click(target(dialog, /^Node/));
    await user.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    const field = await waitFor(() => attributeField('Node attribute'));
    const rows = rowsIn(await openAttributePicker(user, field));
    const names = rows
      .filter(({ unavailable }) => !unavailable)
      .map(({ id }) => id);
    expect(names.slice(-2)).toEqual(['node_type', 'node_number']);
    expect(names).toContain(AGE);
    await user.keyboard('{Escape}');

    await chooseAttributeById(user, field, 'node_number');
    await chooseOperator(user, 'GREATER_THAN');
    await user.type(await within(dialog).findByRole('spinbutton'), '2');
    await saveRule(user);
    expect(
      latest.rules.map(({ type, options }) => ({ type, options })),
    ).toEqual([
      {
        type: 'contextual',
        options: {
          attribute: 'node_number',
          operator: 'GREATER_THAN',
          value: 2,
        },
      },
    ]);
    await screen.findByRole('button', {
      name: /^Edit rule: Node number .* is greater than 2$/,
    });
  });

  it('opens a stored rule on its attribute, among those of the node', async () => {
    const user = userEvent.setup();
    const initial = { rules: [contextual('node_number', 'EXACTLY', 4)] };
    renderCase({
      roles: ['node'],
      subject: { entity: 'node', type: PERSON },
      initial,
    });
    await user.click(screen.getByRole('button', { name: /^Edit rule:/ }));
    const dialog = await findRuleEditor();
    await waitFor(() => expect(target(dialog, /^Node -/)).toBeChecked());
    expect(await within(dialog).findByRole('spinbutton')).toHaveValue(4);
    await saveRule(user);
    expect(latest.rules).toEqual(initial.rules);
  });
});

describe('a rule about the node type of a node that can have several', () => {
  const several = {
    roles: ['node'],
    subject: { entity: 'node', types: [PERSON, PLACE] },
  } as const;

  it('chooses among those node types, each drawn as one, and stores their ids', async () => {
    const user = userEvent.setup();
    renderCase(several);
    const dialog = await addRule(user);
    await user.click(target(dialog, /^Node - compare a contextual/));
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Node attribute')),
      'node_type',
    );
    // It is always exactly one node type, so nothing is counted, and no rule
    // asks whether there is one.
    const operator = await screen.findByRole('combobox', { name: /Operator/ });
    expect(
      within(operator)
        .getAllByRole<HTMLOptionElement>('option')
        .map(({ value }) => value)
        .filter((value) => value !== ''),
    ).toEqual(['EXACTLY', 'NOT', 'INCLUDES', 'EXCLUDES']);

    await chooseOperator(user, 'EXACTLY');
    const person = await within(dialog).findByRole('radio', { name: 'Person' });
    expect(
      person.closest('label')?.querySelector(`[data-node-type="${PERSON}"]`),
    ).not.toBeNull();
    await user.click(person);

    await chooseOperator(user, 'INCLUDES');
    await user.click(
      await within(dialog).findByRole('checkbox', { name: 'Person' }),
    );
    await user.click(within(dialog).getByRole('checkbox', { name: 'Place' }));
    await saveRule(user);
    expect(latest.rules[0]).toMatchObject({
      type: 'contextual',
      options: {
        attribute: 'node_type',
        operator: 'INCLUDES',
        value: [PERSON, PLACE],
      },
    });
    // The rule says itself which node it is about.
    expect(storedCondition(latest, ['node'])).not.toHaveProperty('about');
    const row = await screen.findByRole('button', {
      name: /^Edit rule: .*Node type.* Person or Place$/,
    });
    expect(row).toBeInTheDocument();
    expect(document.querySelectorAll('[data-rule-entity-glyph]')).toHaveLength(
      2,
    );
  });

  it('refuses a node type that has left the codebook until it is taken out', async () => {
    const user = userEvent.setup();
    const gone = testTypeId('gone');
    renderCase({
      ...several,
      initial: {
        rules: [contextual('node_type', 'INCLUDES', [PERSON, gone])],
      },
    });
    expect(
      screen.getByText(/refers to a node type that is no longer/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Edit rule:/ }));
    const dialog = await findRuleEditor();
    await pressFinishAndClose(user);
    expect(
      await within(dialog).findByText(
        `This rule is pointed at "${gone}", which is no longer in the codebook. Choose another type.`,
      ),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('checkbox', { name: gone }));
    await saveRule(user);
    expect(latest.rules[0]?.options?.value).toEqual([PERSON]);
  });
});

describe('a rule about the nodes of a pair', () => {
  it('says which node each contextual attribute is of', async () => {
    const user = userEvent.setup();
    renderCase({
      roles: ['dyadSource', 'dyadTarget'],
      subject: { entity: 'node', type: PERSON },
    });
    const dialog = await addRule(user);
    await user.click(target(dialog, /^Node/));
    await user.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    const popup = await openAttributePicker(
      user,
      await waitFor(() => attributeField('Node attribute')),
    );
    expect(
      within(popup).getByText('Second node: Node number'),
    ).toBeInTheDocument();
  });
});

describe('a filter of the nodes of a stage', () => {
  it('lists the contextual attributes of a node dimmed under a node type, with where they are', async () => {
    const user = userEvent.setup();
    renderSite('stageFilter');
    const dialog = await addRule(user);
    await user.click(target(dialog, /^Node/));
    await user.click(within(dialog).getByRole('radio', { name: 'Person' }));
    await user.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    const popup = await openAttributePicker(
      user,
      await waitFor(() => attributeField('Node attribute')),
    );
    const rows = new Map(rowsIn(popup).map((row) => [row.id, row]));
    expect(await reasonOf(user, popup, 'node_type')).toContain(
      'Each rule about a node already chooses the node type',
    );
    expect(await reasonOf(user, popup, 'node_number')).toContain(
      'Choose “All node types”',
    );
    expect([...rows.keys()]).not.toContain('today');
  });

  it('compares the node number of the nodes of every type', async () => {
    const user = userEvent.setup();
    renderSite('stageFilter');
    const dialog = await addRule(user);
    expect(
      within(dialog).queryByRole('radio', { name: /^Interview/ }),
    ).toBeNull();
    await user.click(target(dialog, /^All node types/));
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Node attribute')),
      'node_number',
    );
    await chooseOperator(user, 'LESS_THAN');
    await user.type(await within(dialog).findByRole('spinbutton'), '5');
    await saveRule(user);
    await waitFor(() =>
      expect(stored).toMatchObject({
        rules: [
          {
            type: 'contextual',
            options: {
              attribute: 'node_number',
              operator: 'LESS_THAN',
              value: 5,
            },
          },
        ],
      }),
    );
    // Without a type of its own.
    expect(JSON.stringify(stored)).not.toContain(PERSON);
    expect(
      screen.getByRole('button', {
        name: 'Edit rule: Node where Node number (contextual attribute, type: Number) is less than 5',
      }),
    ).toBeInTheDocument();
  });
});

describe('the filter of a panel that lists a data file', () => {
  it('lists the contextual attributes of a node as values that the file does not have', async () => {
    const user = userEvent.setup();
    renderSite('panelDataFile');
    const dialog = await addRule(user);
    expect(
      within(dialog).queryByRole('radio', { name: /^All node types/ }),
    ).toBeNull();
    await user.click(target(dialog, /^Node/));
    await user.click(within(dialog).getByRole('radio', { name: 'Person' }));
    await user.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    const popup = await openAttributePicker(
      user,
      await waitFor(() => attributeField('Node attribute')),
    );
    expect(await reasonOf(user, popup, 'node_number')).toContain(
      'A data file does not contain this value.',
    );
  });
});

describe('skip logic', () => {
  it('compares the language of the interview with a language of the protocol', async () => {
    const user = userEvent.setup();
    renderSite('skipLogic');
    const dialog = await addRule(user);
    await user.click(target(dialog, /^Interview/));
    const field = await waitFor(() => attributeField('Interview attribute'));
    const rows = rowsIn(await openAttributePicker(user, field));
    expect(rows.map(({ id }) => id)).toEqual([
      'interviewId',
      'protocolName',
      'interviewLanguage',
      'today',
    ]);
    await user.keyboard('{Escape}');
    await chooseAttributeById(user, field, 'interviewLanguage');
    await chooseOperator(user, 'NOT');
    await user.click(
      await within(dialog).findByRole('radio', { name: 'English' }),
    );
    await saveRule(user);
    await waitFor(() =>
      expect(stored).toMatchObject({
        rules: [
          {
            type: 'contextual',
            options: {
              attribute: 'interviewLanguage',
              operator: 'NOT',
              value: 'en',
            },
          },
        ],
      }),
    );
  });

  it('reports a language that the protocol does not have', async () => {
    const user = userEvent.setup();
    renderSite('skipLogic', [contextual('interviewLanguage', 'EXACTLY', 'es')]);
    expect(
      await screen.findByText(
        'This rule compares the interview language with a language that the protocol does not have. Edit or delete the rule.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Edit rule:/ }));
    const dialog = await findRuleEditor();
    expect(target(dialog, /^Interview/)).toBeChecked();
    await pressFinishAndClose(user);
    expect(
      await within(dialog).findByText(/This rule compares against "es"/),
    ).toBeVisible();
  });
});

describe('describing a rule about a contextual attribute', () => {
  const describeIt = (
    rule: RuleDraft,
    functions: FunctionRuleReading = {
      label: () => undefined,
      kind: () => undefined,
    },
  ) => describeRule({ rule, codebook: testCodebook, intl: enIntl, functions });

  it.each([
    [
      'today',
      'EXACTLY',
      '2026-01-02',
      'Interview where Today’s date is exactly equal to 2026-01-02',
    ],
    [
      'protocolName',
      'EXISTS',
      undefined,
      'Interview where Protocol name has an answer',
    ],
    [
      'node_type',
      'EXACTLY',
      PERSON,
      'Node where Node type is exactly equal to Person',
    ],
    [
      'dyadTarget_number',
      'LESS_THAN',
      3,
      'Node where Second node: Node number is less than 3',
    ],
  ])('reads %s %s', (attribute, operator, value, text) => {
    const { text: read, problems } = describeIt(
      contextual(attribute, operator, value),
    );
    expect(read.replaceAll(/[\u2066-\u2069]/g, '')).toBe(text);
    expect(problems).toEqual([]);
  });

  it('is brief where the reader knows the node', () => {
    expect(
      shortRuleSentence(enIntl, contextual('node_type', 'EXACTLY', PLACE), {
        codebook: testCodebook,
      }).replaceAll(/[\u2066-\u2069]/g, ''),
    ).toBe('Node type is Place');
  });

  it('draws the attribute with the mark of a contextual attribute', () => {
    const { container } = render(
      <RulePreview
        description={describeIt(contextual('node_type', 'EXACTLY', PLACE))}
        codebook={testCodebook}
        variant="summary"
      />,
    );
    expect(
      container.querySelector('[data-attribute-contextual]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-rule-part="operand"]'),
    ).toHaveTextContent('Place');
  });

  it.each<[string, RuleDraft, RuleProblemCode]>([
    [
      'a name of nothing',
      contextual('nothing_here', 'EXISTS'),
      'missingAttribute',
    ],
    [
      'a count of options',
      contextual('node_type', 'OPTIONS_EQUALS', 1),
      'invalidOperator',
    ],
    [
      'one node type where a list is compared',
      contextual('node_type', 'EXACTLY', [PERSON]),
      'invalidOperand',
    ],
    [
      'a text beside a number',
      contextual('node_number', 'EXACTLY', 'two'),
      'invalidOperand',
    ],
    [
      'a date with no day',
      contextual('today', 'EXACTLY', '2026'),
      'unusableDate',
    ],
    [
      'a pattern that is not one',
      contextual('interviewId', 'CONTAINS', '('),
      'invalidPattern',
    ],
    ['no value', contextual('node_number', 'EXACTLY'), 'incomplete'],
  ])('reports %s', (_name, rule, code) => {
    expect(describeIt(rule).problems.map((problem) => problem.code)).toEqual([
      code,
    ]);
  });

  it('reports a node type that the node cannot have', () => {
    const { problems } = describeIt(contextual('node_type', 'EXACTLY', PLACE), {
      label: () => undefined,
      kind: () => undefined,
      nodeTypesOf: () => [PERSON],
    });
    expect(problems.map(({ message }) => message)).toEqual([
      'This rule compares the node type with a node type that the node cannot have. Edit or delete the rule.',
    ]);
  });
});
