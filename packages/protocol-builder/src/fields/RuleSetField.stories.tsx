import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import type { RuleDraft } from '../rules/rule.ts';
import { NO_RULES_MESSAGE } from '../rules/ruleSet.ts';
import { useRuleSetValidation } from '../rules/useRuleSetValidation.ts';
import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import {
  fixtureLayoutId,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../testing/protocolFixture.ts';
import { FilterRuleSetField, QueryRuleSetField } from './RuleSetField.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');

/** The rules, which the field's error describes. */
const RULES = 'fieldset[data-name]';

const rulesDescribedBy = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const rules = canvasElement.querySelector<HTMLElement>(
      `${RULES}[aria-invalid="true"]`,
    );
    if (rules === null) throw new Error('The rules have no error yet');
    return rules;
  });

/** The rows of the rules, without what is drawn between them. */
const ruleRows = (canvasElement: HTMLElement) =>
  canvasElement.querySelectorAll<HTMLElement>(`${RULES} li:not([aria-hidden])`);

/** The words between the rules. */
const joinWords = (canvasElement: HTMLElement) =>
  Array.from(
    canvasElement.querySelectorAll('[data-rule-join]'),
    ({ textContent }) => textContent,
  );

/** Where the schema keeps a stage's skip-logic rules, and its own filter. */
const SKIP_LOGIC_RULES = 'skipLogic.filter';
const FILTER_RULES = 'filter';

const SKIP_LOGIC_STAGE = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('information-1'),
});

/**
 * The skip-logic rule builder, mounted the way `SkipLogicSection` mounts it.
 *
 * The required message and the validation are the SECTION's, not the control's:
 * which rule set this is decides what its rules may be about, and the builder
 * cannot know. A story that left them out would show a rule builder that
 * refuses nothing.
 */
function SkipLogicRules() {
  const validation = useRuleSetValidation(SKIP_LOGIC_RULES, 'skipLogic');
  return (
    <Field<typeof QueryRuleSetField>
      name={SKIP_LOGIC_RULES}
      component={QueryRuleSetField}
      label="Rules"
      hint="Create one or more rules to determine when the action should occur."
      required={NO_RULES_MESSAGE}
      custom={validation}
    />
  );
}

/** The same builder narrowing a stage, as `NetworkFilterSection` mounts it. */
function StageFilterRules() {
  const validation = useRuleSetValidation(FILTER_RULES, 'stageFilter');
  return (
    <Field<typeof FilterRuleSetField>
      name={FILTER_RULES}
      component={FilterRuleSetField}
      label="Filter rules"
      hint="Create one or more rules that must match in order for a node to be shown on this stage."
      required={NO_RULES_MESSAGE}
      custom={validation}
    />
  );
}

/**
 * Skip logic as the protocol would hold it: an action and a rule set together,
 * because the schema accepts no half of it.
 */
const holdingSkipLogic =
  (rules: readonly RuleDraft[], join?: string) => (host: InMemoryHost) => {
    const { document } = host.store.read(SKIP_LOGIC_STAGE);
    host.store.applyAsCollaborator(SKIP_LOGIC_STAGE, {
      ...document,
      skipLogic: {
        action: 'SKIP',
        filter: {
          ...(join === undefined ? {} : { join }),
          rules: [...rules],
        },
      },
    });
  };

/** Everyone over 65 the participant knows: two rules, so they must combine. */
const OLDER_THAN_65: RuleDraft = {
  id: testId('rule-older'),
  type: 'node',
  options: {
    type: PERSON,
    attribute: AGE,
    operator: 'GREATER_THAN',
    value: 65,
  },
};

const KNOWS_SOMEBODY: RuleDraft = {
  id: testId('rule-knows'),
  type: 'edge',
  options: { type: KNOWS, operator: 'EXISTS' },
};

/** Everyone the participant has placed on the canvas. */
const PLACED: RuleDraft = {
  id: testId('rule-placed'),
  type: 'node',
  options: {
    type: PERSON,
    attribute: fixtureLayoutId('layout'),
    operator: 'EXISTS',
  },
};

const PERSON_TYPE = sectionId({ kind: 'codebookNode', typeId: PERSON });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A person's name protected by the participant's passphrase. */
const encryptingNames = (host: InMemoryHost) => {
  const { document } = host.store.read(PERSON_TYPE);
  const variables = isRecord(document.variables) ? document.variables : {};
  const name = isRecord(variables[NAME]) ? variables[NAME] : {};
  host.store.applyAsCollaborator(PERSON_TYPE, {
    ...document,
    variables: { ...variables, [NAME]: { ...name, encrypted: true } },
  });
};

/** Anyone the participant has not named. */
const NAME_UNANSWERED: RuleDraft = {
  id: testId('rule-unnamed'),
  type: 'node',
  options: { type: PERSON, attribute: NAME, operator: 'NOT_EXISTS' },
};

/** Anyone named Ada, which an encrypted name cannot be checked for. */
const NAMED_ADA: RuleDraft = {
  id: testId('rule-ada'),
  type: 'node',
  options: {
    type: PERSON,
    attribute: NAME,
    operator: 'EXACTLY',
    value: 'Ada',
  },
};

const meta = {
  title: 'Protocol Builder/Fields/Rule builder',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Builds the rules that decide whether a stage runs at all, or which part of the interview network it works on. The whole set — the rules and how they combine — is one value of the stage, so the rules are written in a dialog and read back on the list as sentences. What a rule may be ABOUT belongs to the set rather than to the rule: skip logic can ask about the participant themselves, a stage filter cannot, and a rule that arrived some other way is reported as the error of the field rather than left for the protocol schema to refuse at the save. The codebook comes from the package’s subscription, so a type or attribute renamed elsewhere changes every sentence on the list as it lands.',
      },
    },
  },
  args: {
    stageId: fixtureStageId('information-1'),
    sectionTitle: 'Skip logic',
    children: <SkipLogicRules />,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The stage as the protocol holds it: skip logic switched on and nothing
 * written yet, which is where every rule set starts.
 */
export const NoRulesYet: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The stage arrives from the host over a promise, so the editor — and
    // every control in it — is drawn a turn after the story mounts. Every play
    // in this file awaits its FIRST query for that reason.
    await awaitPassiveEffects();

    await expect(
      await canvas.findByText('No rules have been created yet.'),
    ).toBeInTheDocument();
    // Named for its own set rather than "Add", because a stage editor commonly
    // shows this builder twice and the two would otherwise be one name read
    // down a list of buttons.
    await expect(
      canvas.getByRole('button', { name: 'Add new skip logic rule' }),
    ).toBeEnabled();
  },
};

/**
 * Two rules the stage holds. A second rule is what raises the question of how
 * they combine, so that control appears with it rather than standing there
 * unanswerable over a set of one.
 */
export const TheRulesAStageHolds: Story = {
  args: { seedEdit: holdingSkipLogic([OLDER_THAN_65, KNOWS_SOMEBODY], 'AND') },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findAllByRole('button', { name: /^Edit rule:/ }),
    ).toHaveLength(2);
    await expect(
      canvas.getByRole('button', { name: 'All rules must match' }),
    ).toHaveAttribute('aria-pressed', 'true');
  },
};

/**
 * A rule's attribute pill on the list is drawn at the pill's own `sm` size,
 * the same height as the value beside it. Nothing around the sentence shrinks
 * it: an ancestor that scaled the pill down made the attribute the smallest
 * thing in the sentence.
 */
export const RulePillsAtTheirOwnSize: Story = {
  args: { seedEdit: holdingSkipLogic([OLDER_THAN_65]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await canvas.findByRole('button', { name: /^Edit rule:/ });
    const pill = canvasElement.querySelector<HTMLElement>(
      '[data-rule-part="attribute"] .variable-pill',
    );
    if (pill === null) {
      throw new Error('The rule has no attribute pill');
    }
    await expect(pill).toHaveAttribute('data-variable-pill-size', 'sm');

    // `currentCSSZoom` is the zoom the pill is drawn at, its ancestors'
    // included; the computed `zoom` is the pill's own.
    await expect(getComputedStyle(pill).zoom).toBe('1');
    await expect(pill.currentCSSZoom).toBe(1);

    // `sm` is 1.625rem tall (`h-6.5`). The drawn height is read once the
    // list has finished laying itself out: a row that has just arrived is
    // still being scaled into place.
    const rem = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
    await waitFor(() =>
      expect(pill.getBoundingClientRect().height).toBeCloseTo(1.625 * rem, 1),
    );
  },
};

/**
 * A stored rule that names a layout rather than an attribute. A layout is a
 * codebook entry of its own, so the rule is read back by the layout's name,
 * as whether the node has been placed in it, and no new rule can be written
 * about one.
 */
export const ARuleNamingALayout: Story = {
  args: { seedEdit: holdingSkipLogic([PLACED]) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('button', {
        name: /^Edit rule: person placed in the layout \(layout\) layout$/u,
      }),
    ).toBeInTheDocument();
  },
};

/**
 * Writing a rule: what it is about, which type, whether it asks about that
 * type's presence or one of its attributes, and the comparison. The dialog is
 * where a rule is assembled, and the list is where it is read back.
 */
export const AddingARule: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Add new skip logic rule' }),
    );
    // The dialog is portalled out of the story root, so it is reached through
    // the document rather than the canvas.
    const dialog = await screen.findByRole('dialog', {
      name: 'Construct a Rule',
    });

    await userEvent.click(
      within(dialog).getByRole('radio', {
        name: 'Node - match a node type or one of its attributes.',
      }),
    );
    // The types are the protocol's own, drawn as a participant will see them.
    await userEvent.click(
      await within(dialog).findByRole('radio', { name: 'person' }),
    );
    await userEvent.click(
      await within(dialog).findByRole('option', { name: /Presence/ }),
    );
    await userEvent.click(
      await within(dialog).findByRole('radio', { name: 'exists' }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Finish and Close' }),
    );

    await waitFor(async () => {
      await expect(
        screen.queryByRole('dialog', { name: 'Construct a Rule' }),
      ).toBeNull();
    });

    // The rule reads as the sentence it is, and carries the controls that
    // reopen and delete it.
    await expect(
      await canvas.findByRole('button', { name: /^Edit rule:/ }),
    ).toBeInTheDocument();
    await expect(canvas.getByText('person')).toBeInTheDocument();
    await expect(canvas.getByText('exists')).toBeInTheDocument();
  },
};

/**
 * After a rule is deleted, focus goes to the Delete button of the rule that
 * takes its place: the next rule, or the one before it when the last rule
 * was deleted. When no rules are left, it goes to the button that adds one.
 */
export const FocusAfterDeletingARule: Story = {
  args: {
    seedEdit: holdingSkipLogic(
      [OLDER_THAN_65, KNOWS_SOMEBODY, NAME_UNANSWERED],
      'AND',
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    const deleteButtons = () =>
      canvas.queryAllByRole('button', { name: /^Delete rule:/ });
    const deleteRule = async (index: number, left: number) => {
      const button = deleteButtons()[index];
      if (button === undefined) throw new Error(`No rule ${index + 1}`);
      await userEvent.click(button);
      const question = await screen.findByRole('dialog', {
        name: 'Are you sure?',
      });
      await userEvent.click(
        within(question).getByRole('button', { name: 'Delete' }),
      );
      await waitFor(() => expect(deleteButtons()).toHaveLength(left));
    };
    await expect(
      await canvas.findAllByRole('button', { name: /^Delete rule:/ }),
    ).toHaveLength(3);

    // The second of three: on to the rule that was third.
    const third = deleteButtons()[2];
    await deleteRule(1, 2);
    await waitFor(() => expect(document.activeElement).toBe(third));

    // The last: back to the rule before it.
    const first = deleteButtons()[0];
    await deleteRule(1, 1);
    await waitFor(() => expect(document.activeElement).toBe(first));

    // The only one: to the button that adds a rule.
    await deleteRule(0, 0);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        canvas.getByRole('button', { name: 'Add new skip logic rule' }),
      ),
    );
  },
};

/**
 * Held elsewhere: every rule is there to read, and none of them can be opened,
 * reordered or deleted. The rows stay rather than being replaced by a summary
 * — what the rules SAY is the thing a spectator came to read.
 */
export const ASpectator: Story = {
  args: {
    readOnly: true,
    seedEdit: holdingSkipLogic([OLDER_THAN_65, KNOWS_SOMEBODY], 'AND'),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const edits = await canvas.findAllByRole('button', {
      name: /^Edit rule:/,
    });
    for (const edit of edits) await expect(edit).toBeDisabled();
    // The switch says how they combine, and choosing the other does nothing.
    const any = canvas.getByRole('button', { name: 'Any rule can match' });
    await userEvent.click(any);
    await expect(any).toHaveAttribute('aria-pressed', 'false');
    await expect(joinWords(canvasElement)).toEqual(['and']);
  },
};

/**
 * Skip logic switched on and no rule written: the save is refused, because an
 * action with nothing to decide it would either always fire or never.
 *
 * The refusal arrives at the submit rather than while the researcher is still
 * deciding — the set's verdict is the section's `custom` validation, and a
 * form runs that when the stage is saved.
 */
export const TheSaveIsRefusedWithNoRules: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Save stage' }),
    );

    await expect(
      await canvas.findByText('Please create at least one rule.'),
    ).toBeInTheDocument();
    await waitFor(async () => {
      await expect(
        canvas.getByRole('group', { name: /Rules/ }),
      ).toHaveAttribute('aria-invalid', 'true');
    });
    // And nothing was written: the refusal is what the researcher gets, not a
    // stage saved with skip logic that decides nothing.
    await expect(
      canvas.getByRole('status', { name: 'Save status' }),
    ).toHaveTextContent('Nothing saved yet.');
  },
};

/**
 * The same builder narrowing a stage rather than deciding whether it runs.
 *
 * A filter's rules may only be about nodes and edges. An ego rule inside one is
 * degenerate — it keeps every entity or none — so the target is not offered at
 * all, rather than offered and refused afterwards.
 */
export const AFilterCannotAskAboutTheEgo: Story = {
  args: {
    stageId: fixtureStageId('name-generator-1'),
    sectionTitle: 'Filter network',
    children: <StageFilterRules />,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Add new filter rule' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Construct a Rule',
    });

    await expect(
      within(dialog).getByRole('radio', {
        name: 'Node - match a node type or one of its attributes.',
      }),
    ).toBeInTheDocument();
    await expect(
      within(dialog).queryByRole('radio', {
        name: 'Ego - compare one of the attributes of the ego.',
      }),
    ).toBeNull();
  },
};

/**
 * Rules on an attribute the participant's passphrase protects.
 *
 * Rules are checked without the passphrase, so one comparing the answers would
 * only ever compare encrypted text, and the schema refuses it. Whether the
 * attribute was answered survives encryption, so a rule asking only that is
 * allowed. The field's error says which rule makes the comparison; the presence
 * rule beside it is not reported.
 */
export const RulesOnAnEncryptedAttribute: Story = {
  args: {
    seedEdit: (host) => {
      encryptingNames(host);
      holdingSkipLogic([NAME_UNANSWERED, NAMED_ADA], 'OR')(host);
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findAllByRole('button', { name: /^Edit rule:/ }),
    ).toHaveLength(2);
    await expect(
      await rulesDescribedBy(canvasElement),
    ).toHaveAccessibleDescription(
      /Rule 2: This rule compares the answers to an encrypted attribute\./,
    );
    await expect(canvas.queryByText(/Rule 1:/)).toBeNull();
  },
};

/**
 * Writing a rule on an encrypted attribute: the attribute is offered, with only
 * the two operators that ask whether it was answered, and a hint saying why.
 */
export const WritingARuleOnAnEncryptedAttribute: Story = {
  args: { seedEdit: encryptingNames },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Add new skip logic rule' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Construct a Rule',
    });
    await userEvent.click(
      within(dialog).getByRole('radio', {
        name: 'Node - match a node type or one of its attributes.',
      }),
    );
    await userEvent.click(
      await within(dialog).findByRole('radio', { name: 'person' }),
    );
    await userEvent.click(
      await within(dialog).findByRole('option', { name: /Attribute/ }),
    );
    await userEvent.click(
      await within(dialog).findByRole('combobox', {
        name: /^Node attribute/u,
      }),
    );
    // The attribute window opens over the rule dialog, so it is found by its
    // own marker: the dialog underneath is still in the accessibility tree.
    const attributes = await waitFor(() => {
      const opened = document.body.querySelector<HTMLElement>(
        '[data-attribute-picker-popup][data-open]',
      );
      if (opened === null) throw new Error('The attribute window is closed.');
      return opened;
    });
    await userEvent.click(
      within(attributes).getByRole('option', { name: 'name' }),
    );

    const operator = await within(dialog).findByRole<HTMLSelectElement>(
      'combobox',
      { name: /Operator/ },
    );
    await expect(
      Array.from(operator.options).flatMap((option) =>
        option.value === '' ? [] : [option.value],
      ),
    ).toEqual(['EXISTS', 'NOT_EXISTS']);
    await expect(
      within(dialog).getByText(
        'This attribute is encrypted. Rules are checked without the participant’s passphrase, so a rule can only check whether it is answered.',
      ),
    ).toBeInTheDocument();

    await userEvent.selectOptions(operator, 'EXISTS');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Finish and Close' }),
    );
    await waitFor(async () => {
      await expect(
        screen.queryByRole('dialog', { name: 'Construct a Rule' }),
      ).toBeNull();
    });

    await expect(
      await canvas.findByRole('button', { name: /^Edit rule:/ }),
    ).toBeInTheDocument();
    await expect(canvasElement.querySelector(RULES)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  },
};

const WAVE = testId('dynamic-attribute-wave');
const NAME_LENGTH = testId('dynamic-attribute-nickname');
const COUNT = testId('function-number-of-nodes');

/** A dynamic attribute of a person and one of the interview. */
const definingDynamicAttributes = (host: InMemoryHost) => {
  const { document } = host.store.read(PERSON_TYPE);
  host.store.applyAsCollaborator(PERSON_TYPE, {
    ...document,
    dynamicAttributes: {
      [NAME_LENGTH]: {
        name: 'nickname',
        type: 'text',
        value: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'node',
            variableId: NAME,
          }),
        },
      },
    },
  });
  host.store.applyAsCollaborator(sectionId({ kind: 'codebookInterview' }), {
    dynamicAttributes: {
      [WAVE]: { name: 'wave', type: 'number', value: { number: 2 } },
    },
  });
};

/**
 * Skip logic can also compare a dynamic attribute of a node, an edge, the ego
 * or the interview, and the result of a function that the stage declares.
 */
export const RulesOnDynamicAttributesAndFunctions: Story = {
  args: {
    seedEdit: (host) => {
      definingDynamicAttributes(host);
      holdingSkipLogic(
        [
          {
            id: testId('rule-nickname'),
            type: 'node',
            options: {
              type: PERSON,
              attribute: NAME_LENGTH,
              operator: 'EXACTLY',
              value: 'Ada',
            },
          },
          {
            id: testId('rule-wave'),
            type: 'interview',
            options: { attribute: WAVE, operator: 'GREATER_THAN', value: 1 },
          },
          {
            id: testId('rule-count'),
            type: 'function',
            options: { function: COUNT, operator: 'GREATER_THAN', value: 3 },
          },
        ],
        'AND',
      )(host);
      const { document } = host.store.read(SKIP_LOGIC_STAGE);
      host.store.applyAsCollaborator(SKIP_LOGIC_STAGE, {
        ...document,
        functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
      });
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await expect(
      await canvas.findByRole('button', {
        name: /^Edit rule: Interview where .*wave.* is greater than 1/,
      }),
    ).toBeInTheDocument();
    await expect(canvasElement.querySelector(RULES)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Add new skip logic rule' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Construct a Rule',
    });
    for (const target of [/^Ego/, /^Interview/, /^Function/]) {
      await expect(
        within(dialog).getByRole('radio', { name: target }),
      ).toBeInTheDocument();
    }
  },
};

const CLOSENESS = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'closeness',
);
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);
const FLAGGED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'flagged',
);
const COMPARED = testId('function-compared');

/** An edge type can be compared by one of its attributes too. */
const VERY_CLOSE: RuleDraft = {
  id: testId('rule-close'),
  type: 'edge',
  options: {
    type: KNOWS,
    attribute: CLOSENESS,
    operator: 'EXACTLY',
    value: 3,
  },
};

/** The kinds of rule that skip logic and a stage filter both allow. */
const OF_EACH_KIND: readonly RuleDraft[] = [
  OLDER_THAN_65,
  VERY_CLOSE,
  {
    id: testId('rule-contact'),
    type: 'node',
    options: {
      type: PERSON,
      attribute: CONTACT_TYPE,
      operator: 'INCLUDES',
      value: ['in_person', 'call'],
    },
  },
  {
    id: testId('rule-flagged'),
    type: 'node',
    options: {
      type: PERSON,
      attribute: FLAGGED,
      operator: 'EXACTLY',
      value: true,
    },
  },
];

const COMPARED_STAGE = fixtureStageId('sociogram-1');

/** Puts `fields`, and the function that a rule compares, into a stage. */
const holdingFunctionRule =
  (compared: object, fields: object) => (host: InMemoryHost) => {
    const stage = sectionId({ kind: 'stage', stageId: COMPARED_STAGE });
    const { document } = host.store.read(stage);
    host.store.applyAsCollaborator(stage, {
      ...document,
      ...fields,
      functions: { [COMPARED]: compared },
    });
  };

const functionRule = (operator: string, value?: number): RuleDraft => ({
  id: testId('rule-function'),
  type: 'function',
  options: {
    function: COMPARED,
    operator,
    ...(value !== undefined && { value }),
  },
});

/**
 * What each rule is about, what it compares and each value have a form of
 * their own; `values` is how many values the function's rule has.
 */
const readsOfEachKind =
  (values: number): Story['play'] =>
  async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      await canvas.findAllByRole('button', { name: /^Edit rule:/ }),
    ).toHaveLength(OF_EACH_KIND.length + 1);
    const rules = Array.from(
      canvasElement.querySelectorAll('[data-rule-preview]'),
    );
    const drawn = (part: string) =>
      rules.map((rule) => rule.querySelectorAll(part).length);
    await expect(drawn('[data-rule-entity-glyph]')).toEqual([1, 1, 1, 1, 0]);
    await expect(drawn('.variable-pill')).toEqual([1, 1, 1, 1, 1]);
    await expect(drawn('[data-rule-part="value"]')).toEqual([
      1,
      1,
      2,
      1,
      values,
    ]);
    await expect(rules[3]).toHaveTextContent(/is exactly equal to true$/);
    await expect(canvasElement.querySelector(RULES)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  };

/** Skip logic with rules of several kinds, each read back as a sentence. */
export const SkipLogicOfSeveralKinds: Story = {
  args: {
    stageId: COMPARED_STAGE,
    seedEdit: holdingFunctionRule(
      { function: 'numberOfNodes', nodeType: PERSON },
      {
        skipLogic: {
          action: 'SKIP',
          filter: {
            join: 'AND',
            rules: [...OF_EACH_KIND, functionRule('GREATER_THAN', 3)],
          },
        },
      },
    ),
  },
  play: readsOfEachKind(1),
};

/** The same kinds of rule as the filter of a stage. */
export const AFilterOfSeveralKinds: Story = {
  args: {
    stageId: COMPARED_STAGE,
    sectionTitle: 'Filter network',
    children: <StageFilterRules />,
    seedEdit: holdingFunctionRule(
      { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
      {
        filter: { join: 'AND', rules: [...OF_EACH_KIND, functionRule('MOST')] },
      },
    ),
  },
  play: readsOfEachKind(0),
};

/**
 * What is wrong with the rules is the error of the field, which says which rule
 * each problem is about. Each of these rules has a border that shows an error.
 */
export const RulesWithProblems: Story = {
  args: {
    seedEdit: holdingSkipLogic(
      [
        OLDER_THAN_65,
        {
          ...VERY_CLOSE,
          options: { ...VERY_CLOSE.options, operator: 'GREATER_THAN' },
        },
        {
          id: testId('rule-unfinished'),
          type: 'node',
          options: { type: PERSON, attribute: AGE, operator: 'EXACTLY' },
        },
      ],
      'AND',
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      await canvas.findAllByRole('button', { name: /^Edit rule:/ }),
    ).toHaveLength(3);
    const rules = await rulesDescribedBy(canvasElement);
    await expect(rules).toHaveAccessibleDescription(
      /Rule 2: This rule uses an operator that is not valid for its attribute type\./,
    );
    await expect(rules).toHaveAccessibleDescription(
      /Rule 3: This rule is not complete\./,
    );
    await expect(canvas.queryByText(/Rule 1:/)).toBeNull();
    // Nothing is written in the rows but the rules.
    await expect(within(rules).queryByText(/This rule/)).toBeNull();
    const borders = Array.from(ruleRows(canvasElement), (row) =>
      row.classList.contains('border-destructive'),
    );
    await expect(borders).toEqual([false, true, true]);
  },
};

const CONSENT = testId('variable-consent');

/** A Boolean attribute of the ego, which the shared protocol has none of. */
const definingConsent = (host: InMemoryHost) => {
  const ego = sectionId({ kind: 'codebookEgo' });
  const { document } = host.store.read(ego);
  host.store.applyAsCollaborator(ego, {
    ...document,
    variables: {
      ...(isRecord(document.variables) ? document.variables : {}),
      [CONSENT]: { name: 'consent', type: 'boolean' },
    },
  });
};

const CONSENT_IS_FALSE: RuleDraft = {
  id: testId('rule-consent'),
  type: 'ego',
  options: { attribute: CONSENT, operator: 'EXACTLY', value: false },
};

/** As `holdingSkipLogic`, in a protocol that `CONSENT_IS_FALSE` can be in. */
const holdingRules =
  (rules: readonly RuleDraft[], join?: string) => (host: InMemoryHost) => {
    definingConsent(host);
    holdingSkipLogic(rules, join)(host);
  };

/** Three kinds of rule, one of which takes more than one line. */
const THREE_KINDS: readonly RuleDraft[] = [
  OLDER_THAN_65,
  CONSENT_IS_FALSE,
  ...OF_EACH_KIND.filter(({ id }) => id === testId('rule-contact')),
];

/** Rows that are together have no space between them, and rows apart do. */
const gapsBetween = (rows: readonly HTMLElement[]) =>
  rows
    .slice(1)
    .map(
      (row, index) =>
        row.getBoundingClientRect().top -
        (rows[index]?.getBoundingClientRect().bottom ?? 0),
    );

const roundCorners = (row: HTMLElement) => {
  const style = getComputedStyle(row);
  return {
    top: Number.parseFloat(style.borderTopLeftRadius) > 0,
    bottom: Number.parseFloat(style.borderBottomRightRadius) > 0,
  };
};

const drawnRows = async (canvasElement: HTMLElement, count: number) => {
  await awaitPassiveEffects();
  await expect(
    await within(canvasElement).findAllByRole('button', {
      name: /^Edit rule:/,
    }),
  ).toHaveLength(count);
  return Array.from(ruleRows(canvasElement));
};

const isOneBlock =
  (count: number): Story['play'] =>
  async ({ canvasElement }) => {
    const rows = await drawnRows(canvasElement, count);
    for (const gap of gapsBetween(rows)) {
      await expect(gap).toBeGreaterThanOrEqual(0);
      await expect(gap).toBeLessThan(2);
    }
    await expect(rows.map(roundCorners)).toEqual(
      rows.map((_, index) => ({
        top: index === 0,
        bottom: index === count - 1,
      })),
    );
    await expect(joinWords(canvasElement)).toEqual(
      Array.from({ length: count - 1 }, () => 'and'),
    );
    const list = within(canvasElement).getByRole('list', {
      name: 'All of these rules must match',
    });
    await expect(within(list).getAllByRole('listitem')).toHaveLength(count);
  };

const isSeparateCards =
  (count: number): Story['play'] =>
  async ({ canvasElement }) => {
    const rows = await drawnRows(canvasElement, count);
    for (const gap of gapsBetween(rows)) {
      await expect(gap).toBeGreaterThan(16);
    }
    for (const row of rows) {
      await expect(roundCorners(row)).toEqual({ top: true, bottom: true });
    }
    await expect(joinWords(canvasElement)).toEqual(
      Array.from({ length: count - 1 }, () => 'or'),
    );
    const list = within(canvasElement).getByRole('list', {
      name: 'Any of these rules can match',
    });
    await expect(within(list).getAllByRole('listitem')).toHaveLength(count);
  };

/** Rules that must all match are one block, with “and” on each seam. */
export const TwoRulesAllMustMatch: Story = {
  args: { seedEdit: holdingRules([OLDER_THAN_65, CONSENT_IS_FALSE], 'AND') },
  play: isOneBlock(2),
};

/** Rules of which any can match are separate, with “or” in each gap. */
export const TwoRulesAnyCanMatch: Story = {
  args: { seedEdit: holdingRules([OLDER_THAN_65, CONSENT_IS_FALSE], 'OR') },
  play: isSeparateCards(2),
};

export const ThreeRulesAllMustMatch: Story = {
  args: { seedEdit: holdingRules(THREE_KINDS, 'AND') },
  play: isOneBlock(3),
};

export const ThreeRulesAnyCanMatch: Story = {
  args: { seedEdit: holdingRules(THREE_KINDS, 'OR') },
  play: isSeparateCards(3),
};

/** One rule combines with nothing, so there is no switch and no label. */
export const OneRule: Story = {
  args: { seedEdit: holdingRules([OLDER_THAN_65]) },
  play: async ({ canvasElement }) => {
    const [row] = await drawnRows(canvasElement, 1);
    if (row === undefined) throw new Error('There is no rule');
    await expect(roundCorners(row)).toEqual({ top: true, bottom: true });
    await expect(joinWords(canvasElement)).toEqual([]);
    await expect(
      within(canvasElement).queryByRole('group', { name: 'Rule matching' }),
    ).toBeNull();
  },
};

/**
 * Several rules that were stored without saying how they combine. Nothing is
 * chosen in the switch, the rules are separate with nothing between them, and
 * the error of the field asks for the choice when the stage is saved.
 */
export const MatchingNotChosen: Story = {
  args: { seedEdit: holdingRules(THREE_KINDS) },
  play: async ({ canvasElement }) => {
    const rows = await drawnRows(canvasElement, 3);
    for (const gap of gapsBetween(rows)) await expect(gap).toBeGreaterThan(4);
    await expect(joinWords(canvasElement)).toEqual([]);
    const choices = within(canvasElement).getByRole('group', {
      name: 'Rule matching',
    });
    for (const choice of within(choices).getAllByRole('button')) {
      await expect(choice).toHaveAttribute('aria-pressed', 'false');
    }
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Save stage' }),
    );
    await expect(
      await rulesDescribedBy(canvasElement),
    ).toHaveAccessibleDescription(
      /Please choose how these rules should be combined\./,
    );
  },
};

/** What the browser makes of a color, as it reports the colors of elements. */
const resolvedColor = (parent: HTMLElement, color: string) => {
  const probe = parent.appendChild(document.createElement('span'));
  probe.style.color = color;
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  return resolved;
};

/** A rule with a problem has a red border on all sides, also inside a block. */
export const AProblemInABlock: Story = {
  args: {
    seedEdit: holdingRules(
      [
        OLDER_THAN_65,
        {
          id: testId('rule-unfinished'),
          type: 'node',
          options: { type: PERSON, attribute: AGE, operator: 'EXACTLY' },
        },
        CONSENT_IS_FALSE,
      ],
      'AND',
    ),
  },
  play: async (context) => {
    const { canvasElement } = context;
    await isOneBlock(3)?.(context);
    await expect(
      await rulesDescribedBy(canvasElement),
    ).toHaveAccessibleDescription(/Rule 2: This rule is not complete\./);
    const borders = () =>
      Array.from(ruleRows(canvasElement), (row) => {
        const style = getComputedStyle(row);
        return (['Top', 'Right', 'Bottom', 'Left'] as const).map((side) =>
          style[`border${side}Width`] === '2px'
            ? style[`border${side}Color`]
            : 'none',
        );
      });
    const color = resolvedColor(canvasElement, 'var(--destructive)');
    // The border takes its color in a transition.
    await waitFor(() => {
      const [before, broken, after] = borders();
      expect(broken).toEqual([color, color, color, color]);
      expect(before).not.toContain(color);
      expect(after).not.toContain(color);
    });
  },
};

export const ReadOnlyBlock: Story = {
  args: { ...ThreeRulesAllMustMatch.args, readOnly: true },
  play: isOneBlock(3),
};

export const ReadOnlyCards: Story = {
  args: { ...ThreeRulesAnyCanMatch.args, readOnly: true },
  play: isSeparateCards(3),
};

/** As wide as the filter of a side panel can be. */
const narrow = (
  <div data-narrow="" className="w-96 max-w-full">
    <SkipLogicRules />
  </div>
);

const fitsItsWidth =
  (play: Story['play']): Story['play'] =>
  async (context) => {
    await play?.(context);
    const box =
      context.canvasElement.querySelector<HTMLElement>('[data-narrow]');
    await expect(box?.scrollWidth).toBe(box?.clientWidth);
  };

export const NarrowBlock: Story = {
  args: { ...ThreeRulesAllMustMatch.args, children: narrow },
  play: fitsItsWidth(isOneBlock(3)),
};

export const NarrowCards: Story = {
  args: { ...ThreeRulesAnyCanMatch.args, children: narrow },
  play: fitsItsWidth(isSeparateCards(3)),
};

/** The same rules in a stage that can only be read. */
export const RulesWithProblemsReadOnly: Story = {
  ...RulesWithProblems,
  args: { ...RulesWithProblems.args, readOnly: true },
};

/**
 * A filter by the number of edges of a node, which is a function: it counts the
 * edges of any type until an edge type is chosen in it, and its result can also
 * be compared with the results of the other nodes of the same type. That
 * comparison takes no value.
 */
export const AFilterByTheNumberOfEdges: Story = {
  args: {
    stageId: fixtureStageId('sociogram-1'),
    sectionTitle: 'Filter network',
    children: <StageFilterRules />,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Add new filter rule' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Construct a Rule',
    });
    await userEvent.click(
      within(dialog).getByRole('radio', { name: /^Function/ }),
    );
    await userEvent.click(
      await within(dialog).findByRole('option', { name: /^Number of edges/ }),
    );
    const types = await screen.findByRole('listbox', {
      name: 'Choose a value',
    });
    await userEvent.click(within(types).getByRole('option', { name: 'knows' }));
    await userEvent.selectOptions(
      await within(dialog).findByRole('combobox', { name: /Operator/ }),
      'is the highest among nodes of its type',
    );
    await expect(within(dialog).getByText(/Nodes that tie/)).toBeVisible();
    await expect(within(dialog).queryByRole('spinbutton')).toBeNull();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Finish and Close' }),
    );
    await expect(
      await canvas.findByRole('button', {
        name: /^Edit rule: Number of edges \(knows\) \(function\) is the highest among nodes of its type/,
      }),
    ).toBeVisible();
    await expect(canvasElement.querySelector(RULES)).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
  },
};
