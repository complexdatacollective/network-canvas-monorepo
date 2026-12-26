import { render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { type Codebook, type Variable } from '@codaco/protocol-validation';

import {
  conditionCodebook,
  conditionTargets,
} from '../../localization/conditionText.ts';
import {
  attributeField,
  chooseAttributeById,
  offeredAttributes,
  openAttributePicker,
} from '../../testing/attributePicker.ts';
import { attributeValue } from '../../testing/dynamicAttributeProtocol.ts';
import { enIntl } from '../../testing/i18n.ts';
import {
  unmappedRuleProblem,
  withUnmappedAttributesUnavailable,
} from '../dataFileRuleAttributes.ts';
import type { RuleDraft } from '../rule.ts';
import {
  isDynamicRuleVariable,
  ruleOperatorSubject,
  ruleVariableOptions,
  ruleVariables,
} from '../ruleCodebook.ts';
import { describeRule } from '../ruleDescription.ts';
import RuleEditorDialog from '../RuleEditorDialog.tsx';
import { shortRuleSentence } from '../shortRuleSentence.ts';
import { ruleSections, testCodebook } from './fixtures.ts';
import { RuleEditorHost } from './ruleEditorHost.tsx';
import { findRuleEditor, pressFinishAndClose } from './ruleEditorSteps.ts';

const PERSON = testTypeId('person');
const FRIEND = testTypeId('friend');
const AGE = testVariableId('age');
const NOTE = testVariableId('note');
const SECRET = testVariableId('secret');

const DOUBLE = testId('dynamic/double');
const ALIAS = testId('dynamic/alias');
const GROUP = testId('dynamic/group');
const YOUNG = testId('option/young');
const OLD = testId('option/old');
const ADULT = testId('condition/adult');
const EGO_TOTAL = testId('dynamic/ego total');
const HOUSEHOLD = testId('dynamic/household');

const PERSON_DYNAMIC = {
  [DOUBLE]: {
    name: 'Double',
    type: 'number',
    value: attributeValue('node', AGE),
  },
  // Its value comes from an encrypted attribute.
  [ALIAS]: {
    name: 'Alias',
    type: 'text',
    value: attributeValue('node', SECRET),
  },
  [GROUP]: {
    name: 'Age group',
    type: 'categorical',
    options: [
      { id: YOUNG, value: 'young', label: { en: 'Young' } },
      { id: OLD, value: 'old', label: { en: 'Old' } },
    ],
    value: {
      cases: [{ conditionId: ADULT, when: 'met', value: { option: OLD } }],
      otherwise: { option: YOUNG },
    },
  },
} as const;
const EGO_DYNAMIC = {
  [EGO_TOTAL]: { name: 'Total', type: 'number', value: { number: 1 } },
} as const;
const INTERVIEW_DYNAMIC = {
  [HOUSEHOLD]: { name: 'Household size', type: 'number', value: { number: 4 } },
} as const;

const codebook = {
  ...testCodebook,
  node: {
    ...testCodebook.node,
    [PERSON]: {
      ...testCodebook.node?.[PERSON],
      dynamicAttributes: PERSON_DYNAMIC,
    },
  },
  ego: { ...testCodebook.ego, dynamicAttributes: EGO_DYNAMIC },
  interview: { dynamicAttributes: INTERVIEW_DYNAMIC },
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the test's codebook, with definitions that the rules read
} as unknown as Readonly<Codebook>;

const rule = (type: string, options: Record<string, unknown>): RuleDraft => ({
  id: testId('rule'),
  type,
  options,
});
const nodeRule = (options: Record<string, unknown>) =>
  rule('node', { type: PERSON, ...options });

describe('the attributes that a rule can compare', () => {
  it('are an owner’s attributes, then its dynamic attributes', () => {
    const options = ruleVariableOptions(
      ruleVariables(codebook, 'node', PERSON),
    );
    expect(options.slice(-3)).toEqual([
      { value: DOUBLE, label: 'Double', type: 'number', dynamic: true },
      { value: ALIAS, label: 'Alias', type: 'text', dynamic: true },
      { value: GROUP, label: 'Age group', type: 'categorical', dynamic: true },
    ]);
    expect(options.slice(0, -3).some(({ dynamic }) => dynamic)).toBe(false);
  });

  it('are the dynamic attributes alone for the interview', () => {
    expect(
      Object.keys(ruleVariables(codebook, 'interview', undefined)),
    ).toEqual([HOUSEHOLD]);
    expect(ruleVariables(testCodebook, 'interview', undefined)).toEqual({});
  });

  it('are the codebook’s own where the owner has no dynamic attributes', () => {
    const read: Readonly<Record<string, Variable>> | undefined =
      testCodebook.node?.[PERSON]?.variables;
    expect(ruleVariables(testCodebook, 'node', PERSON)).toBe(read);
  });

  it('only check for an answer where a dynamic attribute reads an encrypted one', () => {
    const variables = ruleVariables(codebook, 'node', PERSON);
    expect(isDynamicRuleVariable(variables[ALIAS])).toBe(true);
    expect(ruleOperatorSubject(variables, ALIAS)).toBe('encrypted');
    expect(ruleOperatorSubject(variables, DOUBLE)).toBe('number');
  });
});

describe('a rule on a dynamic attribute', () => {
  const read = (draft: RuleDraft) => describeRule({ rule: draft, codebook });

  it('reads as one on an attribute of its type does', () => {
    const double = read(
      nodeRule({ attribute: DOUBLE, operator: 'GREATER_THAN', value: 3 }),
    );
    expect(double.text).toBe('Person where Double is greater than 3');
    expect(double.problems).toEqual([]);
    expect(double.attribute).toMatchObject({ type: 'number', dynamic: true });

    const group = read(
      nodeRule({ attribute: GROUP, operator: 'INCLUDES', value: ['old'] }),
    );
    expect(group.text).toBe('Person where Age group includes Old');
    expect(group.problems).toEqual([]);
  });

  it('is refused where the options or the type do not allow it', () => {
    const codes = (draft: RuleDraft) =>
      read(draft).problems.map(({ code }) => code);
    expect(
      codes(
        nodeRule({ attribute: GROUP, operator: 'INCLUDES', value: ['gone'] }),
      ),
    ).toEqual(['missingOption']);
    expect(
      codes(nodeRule({ attribute: DOUBLE, operator: 'CONTAINS', value: 'a' })),
    ).toEqual(['invalidOperator']);
  });

  it('says that one that reads an encrypted attribute can only be checked for an answer', () => {
    expect(
      read(nodeRule({ attribute: ALIAS, operator: 'EXACTLY', value: 'a' }))
        .problems,
    ).toEqual([
      {
        code: 'encryptedAttribute',
        message:
          'This rule compares a dynamic attribute that reads an encrypted attribute. Rules are checked without the participant’s passphrase, so they can only check whether the dynamic attribute has an answer. Edit or delete the rule.',
      },
    ]);
    expect(
      read(nodeRule({ attribute: ALIAS, operator: 'EXISTS' })).problems,
    ).toEqual([]);
  });

  it('of the interview reads as about the interview', () => {
    const household = rule('interview', {
      attribute: HOUSEHOLD,
      operator: 'GREATER_THAN',
      value: 3,
    });
    const description = read(household);
    expect(description.text).toBe(
      'Interview where Household size is greater than 3',
    );
    expect(description.entity).toEqual({
      kind: 'interview',
      label: 'Interview',
      missing: false,
    });
    expect(description.problems).toEqual([]);
    expect(shortRuleSentence(enIntl, household, { codebook })).toBe(
      'Household size is greater than 3',
    );
  });

  it('of the interview is unfinished with no attribute, and refused in a filter', () => {
    expect(
      read(rule('interview', {})).problems.map(({ code }) => code),
    ).toEqual(['incomplete']);
    expect(
      describeRule({
        rule: rule('interview', { attribute: HOUSEHOLD, operator: 'EXISTS' }),
        codebook,
        targets: ['node', 'edge'],
      }).problems,
    ).toEqual([
      {
        code: 'targetNotOffered',
        message:
          'This rule is about the interview, but the rules in this rule set cannot ask about the interview. Edit or delete the rule.',
      },
    ]);
  });
});

describe('the rows of a data file', () => {
  const ROWS = { nodeType: PERSON, attributes: new Set([AGE]) };

  it('have no value for a dynamic attribute', () => {
    const options = withUnmappedAttributesUnavailable(
      ruleVariableOptions(ruleVariables(codebook, 'node', PERSON)),
      ROWS,
      'node',
      PERSON,
      enIntl,
    );
    expect(options.find(({ value }) => value === DOUBLE)).toMatchObject({
      unavailableReason:
        'The data file does not contain the values of dynamic attributes, so this panel cannot be filtered by one.',
    });
    expect(
      options.find(({ value }) => value === AGE)?.unavailableReason,
    ).toBeUndefined();

    const stored = nodeRule({ attribute: DOUBLE, operator: 'EXISTS' });
    expect(unmappedRuleProblem(stored, ROWS, codebook, enIntl)).toBe(
      'This rule compares a dynamic attribute, but the data file does not contain the values of dynamic attributes. Choose another attribute, or delete the rule.',
    );
    expect(unmappedRuleProblem(stored, undefined, codebook, enIntl)).toBe(
      undefined,
    );
  });
});

describe('what a condition’s rules can be about', () => {
  it('ends with the interview, whoever the condition is asked of', () => {
    const node = { entity: 'node', type: PERSON } as const;
    const edge = { entity: 'edge', type: FRIEND } as const;
    expect(conditionTargets(node, 'node', false)).toEqual([
      'node',
      'edge',
      'interview',
    ]);
    expect(conditionTargets(edge, 'edge', false)).toEqual([
      'edge',
      'interview',
    ]);
    expect(conditionTargets(undefined, undefined, true)).toEqual([
      'ego',
      'interview',
    ]);
    expect(conditionTargets(undefined, undefined, false)).toEqual([
      'interview',
    ]);
    for (const subject of [node, edge, undefined]) {
      expect(
        conditionCodebook(codebook, subject, subject?.entity, false).interview,
      ).toBe(codebook.interview);
    }
  });
});

const sections = (interview: SectionDoc | undefined) => {
  const base = ruleSections();
  const person = sectionId({ kind: 'codebookNode', typeId: PERSON });
  return {
    ...base,
    [person]: { ...base[person], dynamicAttributes: PERSON_DYNAMIC },
    ...(interview !== undefined && {
      [sectionId({ kind: 'codebookInterview' })]: interview,
    }),
  };
};

const openEditor = async (
  seed: RuleDraft,
  interview?: SectionDoc,
  onSave = vi.fn<(saved: RuleDraft) => void>(),
) => {
  render(
    <RuleEditorHost sections={sections(interview)}>
      <RuleEditorDialog
        open
        seed={seed}
        ruleTypes={[
          { value: 'node', label: 'Node' },
          { value: 'interview', label: 'Interview' },
        ]}
        allowedTargets={['node', 'interview']}
        onSave={onSave}
        onCancel={() => undefined}
      />
    </RuleEditorHost>,
  );
  return {
    user: userEvent.setup(),
    onSave,
    dialog: await findRuleEditor(),
  };
};

const KNOWN: ReadonlySet<string> = new Set([AGE, NOTE, GROUP, ALIAS]);

describe('the rule editor', () => {
  it('lists the dynamic attributes of a node type among its other attributes', async () => {
    const { user, dialog } = await openEditor(nodeRule({ attribute: AGE }));
    const field = await waitFor(() => attributeField('Node attribute', dialog));
    expect(await offeredAttributes(user, field)).toEqual(
      expect.arrayContaining([AGE, NOTE, DOUBLE, ALIAS, GROUP]),
    );

    const popup = await openAttributePicker(user, field);
    const rows = within(popup).getAllByRole('option');
    // The ordinary attributes, then the dynamic ones, each in the order of their
    // names, then the contextual ones.
    const listed = rows.map((row) => row.dataset.attributeId);
    expect(listed.filter((id) => id !== undefined && KNOWN.has(id))).toEqual([
      AGE,
      NOTE,
      GROUP,
      ALIAS,
    ]);
    expect(
      within(popup).getByRole('option', { name: /Double/ }),
    ).toHaveAccessibleDescription('Dynamic attribute, type: Number');
  });

  it('offers the options of a categorical dynamic attribute', async () => {
    const { user, dialog } = await openEditor(
      nodeRule({ attribute: GROUP, operator: 'INCLUDES' }),
    );
    expect(
      await within(dialog).findByRole('checkbox', { name: 'Old' }),
    ).toBeInTheDocument();
    const field = attributeField('Node attribute', dialog);
    await chooseAttributeById(user, field, ALIAS);
    expect(
      await within(dialog).findByText(
        /^This dynamic attribute reads an encrypted attribute\./,
      ),
    ).toBeInTheDocument();
  });

  it('offers the interview only where it has a dynamic attribute', async () => {
    const { dialog } = await openEditor({ type: '' });
    expect(
      within(dialog).getByRole('radio', { name: 'Node' }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: 'Interview' })).toBe(
      null,
    );
  });

  it('shows the interview for a stored rule whose dynamic attribute was deleted', async () => {
    const { dialog } = await openEditor(
      rule('interview', { attribute: HOUSEHOLD, operator: 'EXISTS' }),
    );
    expect(
      within(dialog).getByRole('radio', { name: 'Interview' }),
    ).toBeChecked();
  });

  it('builds a rule about the interview', async () => {
    const { user, dialog, onSave } = await openEditor(
      { id: testId('new rule'), type: '' },
      { dynamicAttributes: INTERVIEW_DYNAMIC },
    );
    await user.click(within(dialog).getByRole('radio', { name: 'Interview' }));
    await chooseAttributeById(
      user,
      await waitFor(() => attributeField('Interview attribute', dialog)),
      HOUSEHOLD,
    );
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: /Operator/ }),
      'GREATER_THAN',
    );
    await user.type(await within(dialog).findByRole('spinbutton'), '3');
    await pressFinishAndClose(user);
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith({
      id: testId('new rule'),
      type: 'interview',
      options: { attribute: HOUSEHOLD, operator: 'GREATER_THAN', value: 3 },
    });
  });
});
