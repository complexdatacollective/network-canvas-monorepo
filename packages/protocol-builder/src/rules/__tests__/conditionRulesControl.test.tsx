import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type {
  DynamicValueRole,
  DynamicValueSiteContext,
  Functions,
} from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import type { FunctionRuleSource } from '../../fields/dynamicText/editorEnvironment.ts';
import { entitiesInContext } from '../../fields/dynamicText/useEditorEnvironment.ts';
import { namingFor } from '../../fields/dynamicText/valueNaming.ts';
import type { ConditionDraft } from '../../localization/conditionText.ts';
import { dynamicValueChoices } from '../../localization/dynamicValueCatalog.ts';
import {
  attributeField,
  chooseAttributeById,
} from '../../testing/attributePicker.ts';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import {
  type ConditionScope,
  ConditionRulesControl,
  conditionProblem,
} from '../ConditionRulesControl.tsx';
import RuleEditorDialog from '../RuleEditorDialog.tsx';
import { type RuleSetVariant, ruleSetTargets } from '../ruleSet.ts';
import { ruleSections, testCodebook } from './fixtures.ts';
import { RuleEditorHost } from './ruleEditorHost.tsx';

const PERSON = testTypeId('person');
const NOTE = testVariableId('note');
const EGO_NAME = testVariableId('egoName');

const RULE_EDITOR = 'Construct a Rule';

let latest: ConditionDraft = { rules: [] };

function Harness({ scope }: Readonly<{ scope: ConditionScope }>) {
  const [condition, setCondition] = useState<ConditionDraft>({ rules: [] });
  return (
    <ConditionRulesControl
      name="if"
      label="Rules for “If”"
      condition={condition}
      onChange={(next) => {
        latest = next;
        setCondition(next);
      }}
      {...scope}
    />
  );
}

const renderControl = (scope: ConditionScope) => {
  latest = { rules: [] };
  return render(
    <RuleEditorHost sections={ruleSections()}>
      <Harness scope={scope} />
    </RuleEditorHost>,
  );
};

const offeredOperators = async () => {
  const operator = await screen.findByRole('combobox', { name: /Operator/ });
  return within(operator)
    .getAllByRole<HTMLOptionElement>('option')
    .flatMap((option) => (option.value === '' ? [] : [option.value]));
};

/** Adds the rule “the participant’s egoName has an answer”. */
const addEgoNameRule = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Add new rule' }));
  const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
  await user.click(
    within(dialog).getByRole('radio', {
      name: 'Participant - compare one of the participant’s attributes.',
    }),
  );
  await chooseAttributeById(
    user,
    await waitFor(() => attributeField('Participant attribute')),
    EGO_NAME,
  );
  await user.selectOptions(
    await screen.findByRole('combobox', { name: /Operator/ }),
    'EXISTS',
  );
  await user.click(screen.getByRole('button', { name: 'Finish and Close' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
  );
};

describe('the Match of a condition’s rules', () => {
  it('stores that all rules must match, as it shows, once there are two rules', async () => {
    const user = userEvent.setup();
    renderControl({
      aboutChoices: [],
      codebook: testCodebook,
      subject: undefined,
      allowEgoRules: true,
    });

    await addEgoNameRule(user);
    expect(latest.join).toBeUndefined();
    await addEgoNameRule(user);

    expect(latest.rules).toHaveLength(2);
    expect(
      screen.getByRole('radio', { name: 'All rules must match' }),
    ).toBeChecked();
    expect(latest.join).toBe('AND');
  });
});

/**
 * The rules of logic are drawn in its settings, which are narrow: each rule
 * is one line, with small edit and delete buttons, and a handle to reorder
 * the rules only once there is an order to change.
 */
describe('the rules of logic, drawn compactly', () => {
  const reorderHandles = () =>
    screen.queryAllByRole('button', { name: /^Reorder item/ });

  it('offers to reorder the rules only once there are two', async () => {
    const user = userEvent.setup();
    renderControl({
      aboutChoices: [],
      codebook: testCodebook,
      subject: undefined,
      allowEgoRules: true,
    });

    await addEgoNameRule(user);
    expect(reorderHandles()).toHaveLength(0);
    expect(
      screen.getByRole('button', { name: /^Edit rule:/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^Delete rule:/ }),
    ).toBeInTheDocument();

    await addEgoNameRule(user);
    expect(reorderHandles()).toHaveLength(2);
  });
});

/**
 * A logic block or dynamic attribute gives a piped value a version for when
 * it is missing through a rule that asks whether the attribute has an answer:
 * "If: Participant has first_name", otherwise the wording without it.
 */
describe('the rules of a logic block', () => {
  it('can ask whether one of the participant’s attributes has an answer', async () => {
    const user = userEvent.setup();
    renderControl({
      aboutChoices: [],
      codebook: testCodebook,
      subject: undefined,
      allowEgoRules: true,
    });

    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    await user.click(
      within(dialog).getByRole('radio', {
        name: 'Participant - compare one of the participant’s attributes.',
      }),
    );
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Participant attribute')),
      EGO_NAME,
    );

    expect(await offeredOperators()).toEqual(
      expect.arrayContaining(['EXISTS', 'NOT_EXISTS']),
    );

    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await user.click(screen.getByRole('button', { name: 'Finish and Close' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
    );
    expect(latest.rules).toEqual([
      expect.objectContaining({
        type: 'ego',
        options: { attribute: EGO_NAME, operator: 'EXISTS' },
      }),
    ]);
  });

  it('can ask whether an attribute of the node has an answer', async () => {
    const user = userEvent.setup();
    renderControl({
      aboutChoices: ['node'],
      codebook: testCodebook,
      subject: { entity: 'node', type: PERSON },
      allowEgoRules: true,
    });

    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    await user.click(within(dialog).getByRole('radio', { name: /^Node/ }));
    // The node type is the one the text is shown with, so it is chosen.
    await user.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Node attribute')),
      NOTE,
    );

    expect(await offeredOperators()).toEqual(
      expect.arrayContaining(['EXISTS', 'NOT_EXISTS']),
    );
  });
});

/**
 * Skip logic and filters read "exists" as conditions do: whether the
 * attribute has been answered, a blank answer being none. So they offer it
 * on an attribute too.
 */
describe('the rules of skip logic and filters', () => {
  it.each<RuleSetVariant>([
    'query',
    'filter',
    'interviewNetworkPanel',
    'externalDataPanel',
  ])('ask whether an attribute has an answer: %s', async (variant) => {
    render(
      <RuleEditorHost sections={ruleSections()}>
        <RuleEditorDialog
          open
          seed={{ type: 'node', options: { type: PERSON, attribute: NOTE } }}
          ruleTypes={[{ label: 'Node', value: 'node' }]}
          allowedTargets={ruleSetTargets(variant)}
          onSave={() => undefined}
          onCancel={() => undefined}
        />
      </RuleEditorHost>,
    );

    expect(await offeredOperators()).toEqual([
      'EXISTS',
      'NOT_EXISTS',
      'EXACTLY',
      'NOT',
      'CONTAINS',
      'DOES_NOT_CONTAIN',
    ]);
  });
});

/**
 * Whether a node is the participant is known only where the node may be the
 * participant: in the fields of a Family Pedigree stage's person form. No
 * codebook text (a node type's Label or any dynamic attribute) asks.
 */
describe('a rule that asks whether the node is the participant', () => {
  const NODE_SCOPE = {
    aboutChoices: ['node'],
    codebook: testCodebook,
    subject: { entity: 'node', type: PERSON },
    allowEgoRules: true,
  } as const satisfies ConditionScope;
  const IS_PARTICIPANT: ConditionDraft = {
    about: 'node',
    rules: [
      { id: testId('participant'), type: 'participant', options: { is: true } },
    ],
  };
  const intl = createAppIntl({ locale: 'en' });

  it('can be built where the node may be the participant', async () => {
    const user = userEvent.setup();
    renderControl({ ...NODE_SCOPE, participantRoles: new Set(['node']) });

    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    await user.click(within(dialog).getByRole('radio', { name: /^Node/ }));
    await user.click(
      await within(dialog).findByRole('option', { name: /^Participant/ }),
    );
    await user.click(
      await within(dialog).findByRole('radio', {
        name: 'The node is the participant',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Finish and Close' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
    );
    expect(latest.rules).toEqual([
      expect.objectContaining({ type: 'participant', options: { is: true } }),
    ]);
  });

  it('is not offered where no node may be the participant', async () => {
    const user = userEvent.setup();
    renderControl(NODE_SCOPE);

    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    await user.click(within(dialog).getByRole('radio', { name: /^Node/ }));

    expect(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('option', { name: /^Participant/ }),
    ).toBeNull();
  });

  it('is accepted only where the node may be the participant', () => {
    expect(
      conditionProblem(
        IS_PARTICIPANT,
        { ...NODE_SCOPE, participantRoles: new Set(['node']) },
        intl,
      ),
    ).toBeUndefined();
    expect(conditionProblem(IS_PARTICIPANT, NODE_SCOPE, intl)).toMatch(
      /^A rule can ask whether a node is the participant only in/,
    );
  });
});

/**
 * The rules of an “If” in text can compare the result of a function that
 * the text's owner declares: choosing one adds it to the owner, and the rule
 * stores its id.
 */
describe('a rule that compares the result of a function', () => {
  const NODE_SCOPE = {
    aboutChoices: ['node'],
    codebook: testCodebook,
    subject: { entity: 'node', type: PERSON },
    allowEgoRules: true,
  } as const satisfies ConditionScope;

  let owned: Functions = {};

  /** The control inside an owner whose uses of functions it can add to. */
  function OwnedHarness() {
    const [functions, setFunctions] = useState<Functions>({});
    owned = functions;
    const context: DynamicValueSiteContext = {
      roles: new Set<DynamicValueRole>(['node']),
      entityTypeOf: () => PERSON,
      variablesFor: () => testCodebook.node?.[PERSON]?.variables ?? {},
      functions,
    };
    const functionRules: FunctionRuleSource = {
      naming: namingFor(createAppIntl({ locale: 'en' }), {
        context,
        codebook: testCodebook,
      }),
      choices: dynamicValueChoices(context),
      entities: entitiesInContext(context),
      codebook: testCodebook,
      readsDynamicAttributes: false,
      functions,
      add: (uses) => setFunctions((current) => ({ ...current, ...uses })),
    };
    return <Harness scope={{ ...NODE_SCOPE, functionRules }} />;
  }

  it('is built by choosing the function, then the comparison and the value', async () => {
    const user = userEvent.setup();
    latest = { rules: [] };
    render(
      <RuleEditorHost sections={ruleSections()}>
        <OwnedHarness />
      </RuleEditorHost>,
    );

    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    await user.click(within(dialog).getByRole('radio', { name: /^Function/ }));
    await user.click(
      await within(dialog).findByRole('option', { name: /Node number/ }),
    );

    // Node number gives a number, so the rule compares a number.
    expect(await offeredOperators()).toEqual(
      expect.arrayContaining(['EXISTS', 'GREATER_THAN']),
    );
    expect(await offeredOperators()).not.toContain('CONTAINS');
    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'GREATER_THAN',
    );
    await user.type(await within(dialog).findByRole('spinbutton'), '2');
    await user.click(screen.getByRole('button', { name: 'Finish and Close' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
    );
    const [id] = Object.keys(owned);
    expect(owned).toEqual({ [id!]: { function: 'nodeNumber', about: 'node' } });
    expect(latest.rules).toEqual([
      expect.objectContaining({
        type: 'function',
        options: { function: id, operator: 'GREATER_THAN', value: 2 },
      }),
    ]);
    // The condition is about the node only through its other rules.
    expect(latest).not.toHaveProperty('about');
  });

  /** Opens the rule editor and chooses the function Node number. */
  const chooseNodeNumber = async (user: ReturnType<typeof userEvent.setup>) => {
    latest = { rules: [] };
    render(
      <RuleEditorHost sections={ruleSections()}>
        <OwnedHarness />
      </RuleEditorHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    await user.click(within(dialog).getByRole('radio', { name: /^Function/ }));
    await user.click(
      await within(dialog).findByRole('option', { name: /Node number/ }),
    );
    await within(dialog).findByRole('button', { name: 'Change function' });
    return dialog;
  };

  it('adds the chosen function to the owner only when the rule is saved, and nothing when it is cancelled', async () => {
    const user = userEvent.setup();
    const dialog = await chooseNodeNumber(user);
    // Chosen, but kept by the rule editor until the rule is saved.
    expect(owned).toEqual({});

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const question = await screen.findByRole('dialog', {
      name: 'Discard your changes?',
    });
    await user.click(
      within(question).getByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
    );
    expect(owned).toEqual({});
    expect(latest.rules).toEqual([]);
  });

  it('adds only the function that the saved rule compares, however often it is changed', async () => {
    const user = userEvent.setup();
    const dialog = await chooseNodeNumber(user);
    await user.click(
      within(dialog).getByRole('button', { name: 'Change function' }),
    );
    await user.click(
      await within(dialog).findByRole('option', { name: /Node number/ }),
    );
    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await user.click(screen.getByRole('button', { name: 'Finish and Close' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: RULE_EDITOR })).toBeNull(),
    );

    const ids = Object.keys(owned);
    expect(ids).toHaveLength(1);
    expect(latest.rules).toEqual([
      expect.objectContaining({
        type: 'function',
        options: expect.objectContaining({ function: ids[0] }),
      }),
    ]);
  });

  it('is not offered where the text’s functions cannot be read', async () => {
    const user = userEvent.setup();
    renderControl(NODE_SCOPE);

    await user.click(screen.getByRole('button', { name: 'Add new rule' }));
    const dialog = await screen.findByRole('dialog', { name: RULE_EDITOR });
    expect(within(dialog).getByRole('radio', { name: /^Node/ })).toBeVisible();
    expect(
      within(dialog).queryByRole('radio', { name: /^Function/ }),
    ).toBeNull();
  });
});

/**
 * A census asks its rules of the two nodes of a pair. Where the stage shows
 * several node types, a node of the pair can be of any of them, so its rules
 * ask about its edges and never compare its attributes.
 */
describe('the rules of a condition asked of a census pair', () => {
  const VENUE = testTypeId('venue');
  const KNOWS = testTypeId('knows');
  const AGE = testVariableId('age');
  const NODE_RULE = 'Node - compare one of the attributes of the node.';
  const censusCodebook = {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        ...defaultNodeLabel(englishNodeLabelWording()),
        variables: { [AGE]: { name: 'Age', type: 'number' } },
      },
      [VENUE]: {
        name: 'Venue',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        ...defaultNodeLabel(englishNodeLabelWording()),
        variables: {},
      },
    },
    edge: { [KNOWS]: { name: 'Knows', color: 'edge-color-seq-1' } },
  } satisfies ConditionScope['codebook'];

  const openRuleTypes = async (subject: ConditionScope['subject']) => {
    const user = userEvent.setup();
    renderControl({
      aboutChoices: ['dyadSource', 'dyadTarget'],
      codebook: censusCodebook,
      subject,
      allowEgoRules: false,
    });
    await user.click(
      await screen.findByRole('button', { name: 'Add new rule' }),
    );
    return screen.findByRole('dialog', { name: RULE_EDITOR });
  };

  it('offers no node rule for census roles with two types', async () => {
    const dialog = await openRuleTypes({
      entity: 'node',
      types: [PERSON, VENUE],
    });
    expect(
      await within(dialog).findByRole('radio', { name: /^Edges - / }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: NODE_RULE })).toBeNull();
  });

  it('offers a node rule for census roles with one type', async () => {
    const dialog = await openRuleTypes({ entity: 'node', type: PERSON });
    expect(
      await within(dialog).findByRole('radio', { name: NODE_RULE }),
    ).toBeInTheDocument();
  });
});
