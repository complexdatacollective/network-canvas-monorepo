import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  DynamicValueRole,
  DynamicValueSiteContext,
  Functions,
  RuleSite,
} from '@codaco/protocol-validation';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import type { FunctionRuleSource } from '../../fields/dynamicText/editorEnvironment.ts';
import type { LogicState } from '../../fields/dynamicText/logicModel.ts';
import { LogicCaseRows } from '../../fields/dynamicText/LogicSettingsControls.tsx';
import { entitiesInContext } from '../../fields/dynamicText/useEditorEnvironment.ts';
import { namingFor } from '../../fields/dynamicText/valueNaming.ts';
import {
  conditionIn,
  type ConditionDraft,
} from '../../localization/conditionText.ts';
import { dynamicValueChoices } from '../../localization/dynamicValueCatalog.ts';
import { conditionVersionKey } from '../../localization/messageDocument.ts';
import {
  attributeField,
  chooseAttributeById,
} from '../../testing/attributePicker.ts';
import { TextEnvironment } from '../../testing/textEnvironment.tsx';
import { type ConditionScope, storedCondition } from '../conditionScope.ts';
import type { RuleDraft } from '../rule.ts';
import RuleEditorDialog from '../RuleEditorDialog.tsx';
import { ruleSetTargets } from '../ruleSet.ts';
import { ruleSections, testCodebook } from './fixtures.ts';
import { RuleEditorHost } from './ruleEditorHost.tsx';
import {
  chooseFunction,
  findRuleEditor,
  pressFinishAndClose,
  ruleEditorClosed,
  saveRule,
} from './ruleEditorSteps.ts';

const PERSON = testTypeId('person');
const NOTE = testVariableId('note');
const EGO_NAME = testVariableId('egoName');

let latest: ConditionDraft = { rules: [] };

const CONDITION = testId('condition/if');

/** One case by rules, whose condition is `CONDITION`, and its owner. */
const ONE_CASE: LogicState = {
  kind: 'rules',
  conditionVersions: [{ conditionId: CONDITION, when: 'met' }],
  value: undefined,
  answerKeys: [],
};

function Harness({
  scope,
  condition,
  justPutIn = false,
  changesLogic = true,
}: Readonly<{
  scope: ConditionScope;
  condition?: ConditionDraft;
  justPutIn?: boolean;
  changesLogic?: boolean;
}>) {
  return (
    <TextEnvironment
      scope={scope}
      changesLogic={changesLogic}
      {...(condition !== undefined && {
        initialConditions: { [CONDITION]: condition },
      })}
      onConditions={(conditions) => {
        latest = conditionIn(conditions, CONDITION);
      }}
    >
      <LogicCaseRows
        name="if"
        state={ONE_CASE}
        apply={() => undefined}
        keys={[conditionVersionKey(CONDITION)]}
        justPutIn={justPutIn}
      />
    </TextEnvironment>
  );
}

const renderControl = (scope: ConditionScope, condition?: ConditionDraft) => {
  latest = condition ?? { rules: [] };
  return render(
    <RuleEditorHost sections={ruleSections()}>
      <Harness scope={scope} {...(condition !== undefined && { condition })} />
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
const addEgoNameRule = async (
  user: ReturnType<typeof userEvent.setup>,
  button = 'Add a rule',
) => {
  await user.click(screen.getByRole('button', { name: button }));
  const dialog = await findRuleEditor();
  await user.click(
    within(dialog).getByRole('radio', {
      name: 'Ego - compare one of the attributes of the ego.',
    }),
  );
  await chooseAttributeById(
    user,
    await waitFor(() => attributeField('Ego attribute')),
    EGO_NAME,
  );
  await user.selectOptions(
    await screen.findByRole('combobox', { name: /Operator/ }),
    'EXISTS',
  );
  await saveRule(user);
};

const hasName = (key: string): RuleDraft => ({
  id: testId(`rule/${key}`),
  type: 'ego',
  options: { attribute: EGO_NAME, operator: 'EXISTS' },
});

const EGO_SCOPE: ConditionScope = {
  aboutChoices: [],
  codebook: testCodebook,
  subject: undefined,
  allowEgoRules: true,
};

/** Chooses `option` in the select called `name`. */
const chooseIn = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  option: string,
) => {
  await user.click(screen.getByRole('combobox', { name }));
  await user.click(await screen.findByRole('option', { name: option }));
};

describe('the rules of a case', () => {
  it('stores that all rules must match, as it shows, once there are two rules', async () => {
    const user = userEvent.setup();
    renderControl(EGO_SCOPE);

    await addEgoNameRule(user);
    expect(latest.join).toBeUndefined();
    expect(
      screen.queryByRole('combobox', { name: 'Rule matching' }),
    ).toBeNull();
    await addEgoNameRule(user, 'Add another rule');

    expect(latest.rules).toHaveLength(2);
    expect(latest.join).toBe('AND');
    expect(
      screen.getByRole('combobox', { name: 'Rule matching' }),
    ).toHaveTextContent('All rules must match');

    await chooseIn(user, 'Rule matching', 'Any rule can match');
    expect(latest.join).toBe('OR');
  });

  it('writes each rule as a sentence, beside the button that opens the rule', async () => {
    const user = userEvent.setup();
    renderControl(EGO_SCOPE, { rules: [hasName('one')] });

    await user.click(
      screen.getByRole('button', {
        name: 'Edit rule: EgoName (attribute type: Text) has an answer',
      }),
    );
    const dialog = await findRuleEditor();
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: /Operator/ }),
      'NOT_EXISTS',
    );
    await pressFinishAndClose(user);

    expect(
      await screen.findByRole('button', {
        name: 'Edit rule: EgoName (attribute type: Text) has no answer',
      }),
    ).toBeInTheDocument();
    expect(latest.rules).toEqual([
      {
        ...hasName('one'),
        options: { attribute: EGO_NAME, operator: 'NOT_EXISTS' },
      },
    ]);
  });

  it('keeps an open rule that cannot be saved while the rules can only be read', async () => {
    const user = userEvent.setup();
    const stored: ConditionDraft = { rules: [hasName('one')] };
    latest = stored;
    const rules = (changesLogic: boolean) => (
      <RuleEditorHost sections={ruleSections()}>
        <Harness
          scope={EGO_SCOPE}
          condition={stored}
          changesLogic={changesLogic}
        />
      </RuleEditorHost>
    );
    const { rerender } = render(rules(true));
    await user.click(
      screen.getByRole('button', {
        name: 'Edit rule: EgoName (attribute type: Text) has an answer',
      }),
    );
    const dialog = await findRuleEditor();
    const operator = await within(dialog).findByRole('combobox', {
      name: /Operator/,
    });
    await user.selectOptions(operator, 'NOT_EXISTS');

    rerender(rules(false));
    const save = within(dialog).getByRole('button', {
      name: 'Finish and Close',
    });
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'true'));
    expect(save).toHaveAccessibleDescription(/This stage is read-only/);
    await user.click(save);
    expect(latest).toEqual(stored);

    rerender(rules(true));
    await waitFor(() => expect(save).not.toHaveAttribute('aria-disabled'));
    expect(operator).toHaveValue('NOT_EXISTS');
    await pressFinishAndClose(user);
    await waitFor(() =>
      expect(latest.rules[0]?.options).toEqual({
        attribute: EGO_NAME,
        operator: 'NOT_EXISTS',
      }),
    );
  });

  it('says that there are no rules, as a problem only for a case that was there already', () => {
    const { unmount } = renderControl(EGO_SCOPE);
    expect(screen.getByText('Add at least one rule.')).toHaveClass(
      'text-destructive-ink',
    );
    unmount();

    render(
      <RuleEditorHost sections={ruleSections()}>
        <Harness scope={EGO_SCOPE} justPutIn />
      </RuleEditorHost>,
    );
    expect(screen.getByText('Add at least one rule.')).not.toHaveClass(
      'text-destructive-ink',
    );
  });
});

describe('deleting a rule of a case', () => {
  const TWO: ConditionDraft = {
    join: 'OR',
    rules: [hasName('one'), hasName('two')],
  };
  const removeSecond = async (user: ReturnType<typeof userEvent.setup>) => {
    const [, second] = screen.getAllByRole('button', { name: /^Delete rule:/ });
    if (second === undefined) throw new Error('There is only one rule.');
    await user.click(second);
  };

  it('asks first where there is no Undo, and changes nothing when it is cancelled', async () => {
    const user = userEvent.setup();
    renderControl(EGO_SCOPE, TWO);

    await removeSecond(user);
    const question = await screen.findByRole('dialog', {
      name: 'Are you sure?',
    });
    expect(latest).toEqual(TWO);
    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Are you sure?' }),
      ).toBeNull(),
    );
    expect(latest).toEqual(TWO);

    await removeSecond(user);
    await user.click(
      within(
        await screen.findByRole('dialog', { name: 'Are you sure?' }),
      ).getByRole('button', { name: 'Delete' }),
    );
    // One rule is joined with nothing.
    await waitFor(() => expect(latest).toEqual({ rules: [hasName('one')] }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'Edit rule: EgoName (attribute type: Text) has an answer',
        }),
      ).toHaveFocus(),
    );
  });

  it('does not ask where Undo takes it back, and gives the keyboard to the rule beside it', async () => {
    const user = userEvent.setup();
    renderControl({ ...EGO_SCOPE, undoable: true }, TWO);

    await removeSecond(user);
    expect(latest).toEqual({ rules: [hasName('one')] });
    expect(screen.queryByRole('dialog', { name: 'Are you sure?' })).toBeNull();
    expect(
      screen.getByRole('button', {
        name: 'Edit rule: EgoName (attribute type: Text) has an answer',
      }),
    ).toHaveFocus();
  });
});

describe('what the rules of a case are checked against', () => {
  const PAIR: ConditionScope = {
    aboutChoices: ['dyadSource', 'dyadTarget'],
    codebook: testCodebook,
    subject: { entity: 'node', type: PERSON },
    allowEgoRules: true,
  };
  const noteRule = (key: string): RuleDraft => ({
    id: testId(`rule/${key}`),
    type: 'node',
    options: { type: PERSON, attribute: NOTE, operator: 'EXISTS' },
  });

  it('is the node chosen before the first rule, for text that refers to two nodes', async () => {
    const user = userEvent.setup();
    renderControl(PAIR);
    expect(
      screen.getByRole('combobox', { name: 'Check rules against' }),
    ).toHaveTextContent('The first node of the pair');

    await chooseIn(user, 'Check rules against', 'The second node of the pair');
    // Nothing is stored until there is a rule to check.
    expect(latest).toEqual({ rules: [] });

    await user.click(screen.getByRole('button', { name: 'Add a rule' }));
    const dialog = await findRuleEditor();
    await user.click(within(dialog).getByRole('radio', { name: /^Node/ }));
    await user.click(
      await within(dialog).findByRole('option', { name: /^Attribute/ }),
    );
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Node attribute')),
      NOTE,
    );
    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await pressFinishAndClose(user);
    await waitFor(() => expect(latest.rules).toHaveLength(1));
    expect(latest.about).toBe('dyadTarget');
    expect(
      screen.getByRole('combobox', { name: 'Check rules against' }),
    ).toHaveTextContent('The second node of the pair');
  });

  it('is kept as the rules change, and can be changed', async () => {
    const user = userEvent.setup();
    renderControl(
      { ...PAIR, undoable: true },
      {
        about: 'dyadTarget',
        join: 'AND',
        rules: [noteRule('one'), noteRule('two')],
      },
    );
    const [first] = screen.getAllByRole('button', { name: /^Delete rule:/ });
    if (first === undefined) throw new Error('There is no rule.');
    await user.click(first);
    expect(latest).toEqual({ about: 'dyadTarget', rules: [noteRule('two')] });

    await chooseIn(user, 'Check rules against', 'The first node of the pair');
    expect(latest).toEqual({ about: 'dyadSource', rules: [noteRule('two')] });
  });

  it('is not offered where there is one node', () => {
    renderControl({ ...PAIR, aboutChoices: ['node'] });
    expect(
      screen.queryByRole('combobox', { name: 'Check rules against' }),
    ).toBeNull();
  });

  it('is stored only for a rule about a node or an edge', () => {
    const stored = (type: string) =>
      storedCondition({ rules: [{ id: testId('rule/any'), type }] }, ['node']);
    expect(stored('node').about).toBe('node');
    expect(stored('edge').about).toBe('node');
    for (const type of ['ego', 'function', 'interview']) {
      expect(stored(type)).not.toHaveProperty('about');
    }
  });
});

/**
 * A conditional section or dynamic attribute gives a piped value a version for when
 * it is missing through a rule that asks whether the attribute has an answer:
 * "If: Participant has first_name", otherwise the wording without it.
 */
describe('the rules of a conditional section', () => {
  it('can ask whether one of the participant’s attributes has an answer', async () => {
    const user = userEvent.setup();
    renderControl({
      aboutChoices: [],
      codebook: testCodebook,
      subject: undefined,
      allowEgoRules: true,
    });

    await user.click(screen.getByRole('button', { name: 'Add a rule' }));
    const dialog = await findRuleEditor();
    await user.click(
      within(dialog).getByRole('radio', {
        name: 'Ego - compare one of the attributes of the ego.',
      }),
    );
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Ego attribute')),
      EGO_NAME,
    );

    expect(await offeredOperators()).toEqual(
      expect.arrayContaining(['EXISTS', 'NOT_EXISTS']),
    );

    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await saveRule(user);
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

    await user.click(screen.getByRole('button', { name: 'Add a rule' }));
    const dialog = await findRuleEditor();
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
  it.each<RuleSite>([
    'skipLogic',
    'stageFilter',
    'presetFilter',
    'panelNetwork',
    'panelDataFile',
  ])('ask whether an attribute has an answer: %s', async (site) => {
    render(
      <RuleEditorHost sections={ruleSections()}>
        <RuleEditorDialog
          open
          seed={{ type: 'node', options: { type: PERSON, attribute: NOTE } }}
          ruleTypes={[{ label: 'Node', value: 'node' }]}
          allowedTargets={ruleSetTargets(site)}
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
  const STORED = testId('function/stored');

  /** The control inside an owner whose uses of functions it can add to. */
  function OwnedHarness({
    stored = {},
    condition,
  }: Readonly<{ stored?: Functions; condition?: ConditionDraft }>) {
    const [functions, setFunctions] = useState<Functions>(stored);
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
      functions,
      add: (uses) => setFunctions((current) => ({ ...current, ...uses })),
    };
    return (
      <Harness
        scope={{ ...NODE_SCOPE, functionRules }}
        {...(condition !== undefined && { condition })}
      />
    );
  }

  /** Opens the rule editor and chooses the function that `name` matches. */
  const openWithFunction = async (
    user: ReturnType<typeof userEvent.setup>,
    name: RegExp,
  ) => {
    latest = { rules: [] };
    render(
      <RuleEditorHost sections={ruleSections()}>
        <OwnedHarness />
      </RuleEditorHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Add a rule' }));
    const dialog = await findRuleEditor();
    await chooseFunction(user, dialog, name);
    await within(dialog).findByRole('button', { name: 'Change function' });
    return dialog;
  };
  const chooseNumberOfEdges = (user: ReturnType<typeof userEvent.setup>) =>
    openWithFunction(user, /^Number of edges/);

  it('is built by choosing the function, then the comparison and the value', async () => {
    const user = userEvent.setup();
    const dialog = await chooseNumberOfEdges(user);

    // Number of edges gives a number, so the rule compares a number.
    expect(await offeredOperators()).toEqual(
      expect.arrayContaining(['EXISTS', 'GREATER_THAN']),
    );
    expect(await offeredOperators()).not.toContain('CONTAINS');
    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'GREATER_THAN',
    );
    await user.type(await within(dialog).findByRole('spinbutton'), '2');
    await saveRule(user);
    const [id] = Object.keys(owned);
    expect(owned).toEqual({
      [id!]: { function: 'numberOfEdges', about: 'node' },
    });
    expect(latest.rules).toEqual([
      expect.objectContaining({
        type: 'function',
        options: { function: id, operator: 'GREATER_THAN', value: 2 },
      }),
    ]);
    // The condition is about the node only through its other rules.
    expect(latest).not.toHaveProperty('about');
  });

  it('compares the nodes of a type only by a function that can', async () => {
    const user = userEvent.setup();
    const dialog = await openWithFunction(user, /^Number of nodes/);
    expect(await offeredOperators()).not.toContain('MOST');
    expect(within(dialog).queryByText(/nodes that tie/i)).toBeNull();

    await user.click(
      within(dialog).getByRole('button', { name: 'Change function' }),
    );
    await user.click(
      await screen.findByRole('option', { name: /^Number of edges/ }),
    );
    await waitFor(async () =>
      expect(await offeredOperators()).toEqual(
        expect.arrayContaining(['GREATER_THAN', 'MOST', 'FEWEST']),
      ),
    );
    expect(within(dialog).getByText(/Nodes that tie/)).toBeVisible();
    expect(
      within(dialog).getByRole('option', {
        name: 'is the highest among nodes of its type',
      }),
    ).toBeInTheDocument();
  });

  it('stores Number of edges with no edge type, compared with no number', async () => {
    const user = userEvent.setup();
    const dialog = await openWithFunction(user, /^Number of edges/);
    const operator = await screen.findByRole('combobox', { name: /Operator/ });
    // A number typed for another comparison is asked for no more, and is not
    // stored.
    await user.selectOptions(operator, 'GREATER_THAN');
    await user.type(await within(dialog).findByRole('spinbutton'), '2');
    await user.selectOptions(operator, 'MOST');
    await waitFor(() =>
      expect(within(dialog).queryByRole('spinbutton')).toBeNull(),
    );
    await saveRule(user);
    const [id = ''] = Object.keys(owned);
    expect(owned).toStrictEqual({
      [id]: { function: 'numberOfEdges', about: 'node' },
    });
    expect(latest.rules.map((rule) => rule.options)).toStrictEqual([
      { function: id, operator: 'MOST' },
    ]);
    expect(
      await screen.findByRole('button', {
        name: 'Edit rule: Number of edges (any type) (function) is the highest among nodes of its type',
      }),
    ).toBeVisible();
  });

  /** Opens the one rule of a condition, which compares `use` as stored. */
  const openStored = async (
    user: ReturnType<typeof userEvent.setup>,
    use: Functions[string],
    comparison: Readonly<{ operator: string; value?: unknown }>,
  ) => {
    const stored: ConditionDraft = {
      rules: [
        {
          id: testId('rule/stored'),
          type: 'function',
          options: { function: STORED, ...comparison },
        },
      ],
    };
    latest = stored;
    render(
      <RuleEditorHost sections={ruleSections()}>
        <OwnedHarness stored={{ [STORED]: use }} condition={stored} />
      </RuleEditorHost>,
    );
    const sentence = document.querySelector('[data-rule-preview]')?.textContent;
    await user.click(
      screen.getByRole('button', { name: /^Edit rule: .* nodes of its type$/ }),
    );
    const dialog = await findRuleEditor();
    const operator = await within(dialog).findByRole('combobox', {
      name: /Operator/,
    });
    return { dialog, operator, sentence };
  };

  it('drops a number that is stored beside a comparison that has none', async () => {
    const user = userEvent.setup();
    const { dialog, sentence } = await openStored(
      user,
      {
        function: 'numberOfEdges',
        about: 'node',
        edgeType: testTypeId('friend'),
      },
      { operator: 'FEWEST', value: 4 },
    );
    expect(sentence).toBe(
      'Number of edges (Friend) is the lowest among nodes of its type',
    );
    expect(within(dialog).queryByRole('spinbutton')).toBeNull();
    await saveRule(user);
    expect(latest.rules.map((rule) => rule.options)).toStrictEqual([
      { function: STORED, operator: 'FEWEST' },
    ]);
  });

  it('refuses a stored comparison that the function does not have, at its control', async () => {
    const user = userEvent.setup();
    const { operator } = await openStored(
      user,
      { function: 'numberOfNodes', nodeType: PERSON },
      { operator: 'MOST' },
    );
    await pressFinishAndClose(user);
    await waitFor(() =>
      expect(operator).toHaveAccessibleDescription(
        /This operator is not valid for/,
      ),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('refuses a function that counts an edge type that has left the codebook, until another is chosen', async () => {
    const user = userEvent.setup();
    const gone = testTypeId('gone');
    const { dialog } = await openStored(
      user,
      { function: 'numberOfEdges', about: 'node', edgeType: gone },
      { operator: 'MOST' },
    );
    const refusal = `This rule is pointed at "${gone}", which is no longer in the codebook. Choose another type.`;
    expect(within(dialog).queryByText(refusal)).toBeNull();
    await pressFinishAndClose(user);
    expect(await within(dialog).findByText(refusal)).toBeVisible();

    await user.click(
      within(dialog).getByRole('button', { name: new RegExp(gone) }),
    );
    await user.click(await screen.findByRole('option', { name: /^Friend/ }));
    await saveRule(user);
    expect(owned[STORED]).toStrictEqual({
      function: 'numberOfEdges',
      about: 'node',
      edgeType: testTypeId('friend'),
    });
  });

  it('adds the chosen function to the owner only when the rule is saved, and nothing when it is cancelled', async () => {
    const user = userEvent.setup();
    const dialog = await chooseNumberOfEdges(user);
    // Chosen, but kept by the rule editor until the rule is saved.
    expect(owned).toEqual({});

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const question = await screen.findByRole('dialog', {
      name: 'Discard your changes?',
    });
    await user.click(
      within(question).getByRole('button', { name: 'Discard changes' }),
    );
    await ruleEditorClosed();
    expect(owned).toEqual({});
    expect(latest.rules).toEqual([]);
  });

  it('adds only the function that the saved rule compares, however often it is changed', async () => {
    const user = userEvent.setup();
    const dialog = await openWithFunction(user, /^Find attribute/);
    // The first parameter takes the keyboard once the function is put in.
    await waitFor(() =>
      expect(
        within(dialog).getByRole('textbox', { name: /^Text to look for/ }),
      ).toHaveFocus(),
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Change function' }),
    );
    await user.click(
      await screen.findByRole('option', { name: /^Number of edges/ }),
    );
    await user.selectOptions(
      await screen.findByRole('combobox', { name: /Operator/ }),
      'EXISTS',
    );
    await saveRule(user);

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

    await user.click(screen.getByRole('button', { name: 'Add a rule' }));
    const dialog = await findRuleEditor();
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
    await user.click(await screen.findByRole('button', { name: 'Add a rule' }));
    return findRuleEditor();
  };

  it('offers no node rule for census roles with two types', async () => {
    const dialog = await openRuleTypes({
      entity: 'node',
      types: [PERSON, VENUE],
    });
    expect(
      await within(dialog).findByRole('radio', { name: /^Edge - / }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: NODE_RULE })).toBeNull();
  });

  it('offers a node rule for census roles with one type', async () => {
    const dialog = await openRuleTypes({ entity: 'node', type: PERSON });
    expect(
      await within(dialog).findByRole('radio', { name: NODE_RULE }),
    ).toBeInTheDocument();
  });

  it('asks only whether a node has an edge, or about an attribute of one, in a rule about edges', async () => {
    const user = userEvent.setup();
    const dialog = await openRuleTypes({ entity: 'node', type: PERSON });
    await user.click(
      await within(dialog).findByRole('radio', {
        name: 'Edge - match an edge that the node has, or one of its attributes.',
      }),
    );
    // The number of edges is a function, so neither it nor an edge of any type
    // is offered here. The only edge type is chosen already.
    const types = await within(dialog).findByRole('radiogroup', {
      name: /^Edge type/,
    });
    const [only, ...others] = within(types).getAllByRole('radio');
    expect(only).toHaveAccessibleName('Knows');
    expect(only).toBeChecked();
    expect(others).toEqual([]);
    const kinds = within(
      await within(dialog).findByRole('listbox', { name: /^Rule type/ }),
    ).getAllByRole('option');
    expect(kinds).toHaveLength(2);
    expect(kinds.map((kind) => kind.textContent).join(' ')).not.toContain(
      'Number of edges',
    );
  });
});
