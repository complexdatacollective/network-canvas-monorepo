import { describe, expect, it } from 'vitest';

import { formatMessageError } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  type CodebookDynamicAttribute,
  type Condition,
  CurrentProtocolSchema,
  dynamicValueNameFor,
  type FunctionUse,
  optionCaseKey,
  type Stage,
  withoutVersionsForRemovedOptions,
} from '@codaco/protocol-validation';

import type { CodebookSubject } from '../../../protocol-context.ts';
import {
  AGE,
  attributeValue,
  BORN,
  dynamicAttributeCodebook,
  dynamicAttributeProtocol,
  dynamicValue,
  FRIEND,
  FRIEND_OWNER,
  functionValue,
  HOUSEHOLD,
  informationStage,
  INTERVIEW_OWNER,
  interviewValue,
  KNOWS_OWNER,
  NAME,
  NICKNAME,
  type OwnerDefinitions,
  type OwnersDefinitions,
  SECRET,
} from '../../../testing/dynamicAttributeProtocol.ts';
import { enIntl } from '../../../testing/i18n.ts';
import { testId } from '../../../testing/testId.ts';
import { codebookOwnerOf } from '../../codebookOwners.ts';
import {
  type AttributeForm,
  attributeFromForm,
  formFromAttribute,
  startingCases,
  startingRules,
  UNCHOSEN,
} from '../attributeForm.ts';
import {
  attributeNameProblem,
  attributeValueProblem,
  codebookWithResult,
  encryptedUseProblem,
} from '../attributeProblems.ts';

const EDITED = testId('edited');
const SECOND = testId('second');
const CONDITION = testId('condition');
const FUNCTION = testId('function');
const INNER = testId('inner');
const CHILD = testId('child');
const ADULT = testId('adult');

const schemaProblems = (codebook: Codebook, stages?: readonly Stage[]) =>
  CurrentProtocolSchema.safeParse(dynamicAttributeProtocol(codebook, stages))
    .error?.issues ?? [];

const definitionsOf = (codebook: Codebook, owner: CodebookSubject) => {
  const { conditions = {}, functions = {} } =
    codebookOwnerOf(codebook, owner) ?? {};
  return { conditions, functions };
};

const said = (message: string | undefined) =>
  message === undefined ? undefined : formatMessageError(message, enIntl);

/** What the editor says of the attribute `EDITED` that a codebook contains. */
const editorProblem = (codebook: Codebook, owner: CodebookSubject) => {
  const attribute = codebookOwnerOf(codebook, owner)?.dynamicAttributes?.[
    EDITED
  ];
  const definitions = definitionsOf(codebook, owner);
  return said(
    attributeValueProblem(
      formFromAttribute(attribute, definitions),
      { codebook, owner, id: EDITED },
      definitions,
    )?.message,
  );
};

const nodeRule = (attribute: string, operator: string, value?: unknown) =>
  ({
    id: testId('rule'),
    type: 'node',
    options: {
      type: FRIEND,
      attribute,
      operator,
      ...(value !== undefined && { value }),
    },
  }) as Condition['rules'][number];

const interviewRule = (attribute: string, id = 'interview rule') =>
  ({
    id: testId(id),
    type: 'interview',
    options: { attribute, operator: 'GREATER_THAN', value: 1 },
  }) as Condition['rules'][number];

const number = (
  value: Extract<CodebookDynamicAttribute, { type: 'number' }>['value'],
  name = 'Edited',
): CodebookDynamicAttribute => ({ name, type: 'number', value });

const text = (value: { value: string }, name = 'Edited') =>
  ({ name, type: 'text', value }) satisfies CodebookDynamicAttribute;

const edited = (
  attribute: CodebookDynamicAttribute,
  rest: Omit<OwnerDefinitions, 'dynamicAttributes'> &
    Readonly<{ others?: OwnerDefinitions['dynamicAttributes'] }> = {},
): OwnerDefinitions => {
  const { others, ...definitions } = rest;
  return {
    dynamicAttributes: { [EDITED]: attribute, ...others },
    ...definitions,
  };
};

const addOf = (value: { value: string }): FunctionUse => ({
  function: 'add',
  values: [value, { number: 1 }],
});

const ITSELF =
  'It cannot use itself, either directly or through another dynamic attribute.';

/** Each with what the editor says of it, or undefined where it is valid. */
const VALUES: Readonly<
  Record<
    string,
    readonly [OwnersDefinitions, CodebookSubject, string | undefined]
  >
> = {
  'a Text attribute of the node': [
    { friend: edited(text(attributeValue('node', NAME))) },
    FRIEND_OWNER,
    undefined,
  ],
  'an encrypted Text attribute as a Text': [
    { friend: edited(text(attributeValue('node', SECRET))) },
    FRIEND_OWNER,
    undefined,
  ],
  'an attribute of another type': [
    { friend: edited(number(attributeValue('node', NAME))) },
    FRIEND_OWNER,
    'It uses a value of the wrong type.',
  ],
  'an attribute that no longer exists': [
    { friend: edited(text(attributeValue('node', testId('gone')))) },
    FRIEND_OWNER,
    'It uses an attribute or a function that no longer exists.',
  ],
  'an attribute of a node, read by an edge': [
    { knows: edited(text(attributeValue('node', NAME))) },
    KNOWS_OWNER,
    'It uses an attribute that is not available to it.',
  ],
  'itself': [
    { interview: edited(number(interviewValue(EDITED))) },
    INTERVIEW_OWNER,
    ITSELF,
  ],
  'another of the interview that reads it': [
    {
      interview: edited(number(interviewValue(SECOND)), {
        others: { [SECOND]: number(interviewValue(EDITED), 'Second') },
      }),
    },
    INTERVIEW_OWNER,
    ITSELF,
  ],
  'another of the interview that reads it through its rules': [
    {
      interview: edited(number(interviewValue(SECOND)), {
        others: {
          [SECOND]: {
            name: 'Second',
            type: 'number',
            value: {
              cases: [
                { conditionId: CONDITION, when: 'met', value: { number: 1 } },
              ],
            },
          },
        },
        conditions: { [CONDITION]: { rules: [interviewRule(EDITED)] } },
      }),
    },
    INTERVIEW_OWNER,
    ITSELF,
  ],
  'another of the interview that reads it through a function of a function': [
    {
      interview: edited(number(interviewValue(SECOND)), {
        others: { [SECOND]: number(functionValue(FUNCTION), 'Second') },
        functions: {
          [FUNCTION]: addOf(functionValue(INNER)),
          [INNER]: addOf(interviewValue(EDITED)),
        },
      }),
    },
    INTERVIEW_OWNER,
    ITSELF,
  ],
  'one of the interview that reads another of the interview': [
    {
      friend: edited(number(interviewValue(SECOND))),
      interview: {
        dynamicAttributes: {
          [SECOND]: number(interviewValue(HOUSEHOLD), 'Second'),
        },
      },
    },
    FRIEND_OWNER,
    undefined,
  ],
  'a function of a function': [
    {
      friend: edited(number(functionValue(FUNCTION)), {
        functions: {
          [FUNCTION]: addOf(functionValue(INNER)),
          [INNER]: {
            function: 'yearsSince',
            date: attributeValue('node', BORN),
          },
        },
      }),
    },
    FRIEND_OWNER,
    undefined,
  ],
  'an option that no longer exists': [
    {
      friend: edited(
        {
          name: 'Edited',
          type: 'categorical',
          options: [
            { id: CHILD, label: { en: 'Child' }, value: 'child' },
            { id: ADULT, label: { en: 'Adult' }, value: 'adult' },
          ],
          value: {
            cases: [
              {
                conditionId: CONDITION,
                when: 'met',
                value: { option: testId('gone') },
              },
            ],
          },
        },
        {
          conditions: {
            [CONDITION]: {
              about: 'node',
              rules: [nodeRule(AGE, 'LESS_THAN', 18)],
            },
          },
        },
      ),
    },
    FRIEND_OWNER,
    'Give each case at least one rule and a value.',
  ],
  'a Boolean whose rule compares an encrypted attribute': [
    {
      friend: edited(
        { name: 'Edited', type: 'boolean', conditionId: CONDITION },
        {
          conditions: {
            [CONDITION]: {
              about: 'node',
              rules: [nodeRule(SECRET, 'EXACTLY', 'A')],
            },
          },
        },
      ),
    },
    FRIEND_OWNER,
    'One of its rules is incomplete or not valid.',
  ],
  'a Boolean whose rule asks whether an encrypted attribute has an answer': [
    {
      friend: edited(
        { name: 'Edited', type: 'boolean', conditionId: CONDITION },
        {
          conditions: {
            [CONDITION]: { about: 'node', rules: [nodeRule(SECRET, 'EXISTS')] },
          },
        },
      ),
    },
    FRIEND_OWNER,
    undefined,
  ],
};

describe('what is wrong with the value of a dynamic attribute', () => {
  it.each(Object.entries(VALUES))(
    'agrees with the schema about %s',
    (_name, [definitions, owner, message]) => {
      const codebook = dynamicAttributeCodebook(definitions);
      expect(editorProblem(codebook, owner)).toBe(message);
      expect(schemaProblems(codebook).length > 0).toBe(message !== undefined);
    },
  );

  const NONE = { conditions: {}, functions: {} };
  const incomplete = (form: AttributeForm) => {
    const problem = attributeValueProblem(
      form,
      {
        codebook: dynamicAttributeCodebook(),
        owner: FRIEND_OWNER,
        id: EDITED,
      },
      NONE,
    );
    return problem && [problem.field, said(problem.message)];
  };

  it('says what each type still needs, at its own field', () => {
    expect(incomplete({})).toBeUndefined();
    expect(incomplete({ type: 'text', textValue: UNCHOSEN })).toEqual([
      'textValue',
      'Choose a value.',
    ]);
    expect(incomplete({ type: 'number', numberValue: UNCHOSEN })?.[0]).toBe(
      'numberValue',
    );
    expect(incomplete({ type: 'datetime', datetimeValue: UNCHOSEN })?.[0]).toBe(
      'datetimeValue',
    );
    expect(incomplete({ type: 'boolean', rules: startingRules(NONE) })).toEqual(
      ['rules', 'Add at least one rule.'],
    );
    const cases = 'Give each case at least one rule and a value.';
    for (const type of ['text', 'number', 'datetime']) {
      expect(
        incomplete({
          type,
          [`${type}ByRules`]: true,
          [`${type}Cases`]: startingCases(NONE),
        }),
      ).toEqual([`${type}Cases`, cases]);
    }
    expect(
      incomplete({ type: 'categorical', optionCases: startingCases(NONE) }),
    ).toEqual(['optionCases', cases]);
  });
});

describe('the name of a dynamic attribute', () => {
  const codebook = dynamicAttributeCodebook({
    friend: { dynamicAttributes: { [EDITED]: number({ number: 1 }, 'mine') } },
  });
  const nameProblem = (name: string, owner = FRIEND_OWNER) =>
    said(
      attributeNameProblem(
        enIntl,
        name,
        { codebook, owner, id: EDITED },
        'number',
      ),
    );

  it('must be free among everything that is exported with it', () => {
    expect(nameProblem('mine')).toBeUndefined();
    expect(nameProblem('another')).toBeUndefined();
    expect(nameProblem(' Age ')).toBe(
      'An attribute named “Age” already exists.',
    );
    expect(nameProblem('Label')).toBe(
      'The name “label” is reserved for the label that every node type has. Choose another name.',
    );
    expect(nameProblem('label', KNOWS_OWNER)).toBeUndefined();
    // The interview's attributes are exported with those of the ego.
    expect(nameProblem('hours worked', INTERVIEW_OWNER)).toBe(
      'An attribute named “hours worked” already exists.',
    );
  });
});

describe('a dynamic attribute that is in use', () => {
  const skipLogic = (rule: unknown) => ({
    skipLogic: { action: 'SKIP', filter: { rules: [rule] } },
  });

  /** What Save says, and the codebook that it would write. */
  const saved = (
    codebook: Codebook,
    owner: CodebookSubject,
    form: AttributeForm,
    stages: readonly Stage[],
  ) => {
    const definitions = definitionsOf(codebook, owner);
    const result = attributeFromForm(form, definitions);
    if (result === undefined) throw new Error('The form is not complete');
    const site = { codebook, owner, id: EDITED };
    return {
      problem: encryptedUseProblem(enIntl, site, result, stages),
      codebook: codebookWithResult(site, result),
    };
  };

  it('cannot change its type, because a rule that compares it would not be valid', () => {
    const before = dynamicAttributeCodebook({
      interview: { dynamicAttributes: { [EDITED]: number({ number: 1 }) } },
    });
    const stages = [informationStage('Many', skipLogic(interviewRule(EDITED)))];
    expect(schemaProblems(before, stages)).toEqual([]);
    const changed = dynamicAttributeCodebook({
      interview: {
        dynamicAttributes: {
          [EDITED]: {
            name: 'Edited',
            type: 'boolean',
            conditionId: CONDITION,
          },
        },
        conditions: { [CONDITION]: { rules: [interviewRule(HOUSEHOLD)] } },
      },
    });
    expect(schemaProblems(changed, stages)).not.toEqual([]);
  });

  it('cannot begin to read an encrypted answer that a rule compares, or another attribute decides by', () => {
    const FIRST = testId('first');
    const before = dynamicAttributeCodebook({
      friend: {
        dynamicAttributes: {
          [EDITED]: text(attributeValue('node', NICKNAME)),
          [FIRST]: {
            name: 'is known',
            type: 'boolean',
            conditionId: CONDITION,
          },
        },
        conditions: {
          [CONDITION]: {
            about: 'node',
            rules: [nodeRule(EDITED, 'EXACTLY', 'A')],
          },
        },
      },
    });
    const stages = [
      informationStage(
        'Known',
        skipLogic({
          ...nodeRule(EDITED, 'EXACTLY', 'B'),
          id: testId('skip rule'),
        }),
      ),
    ];
    expect(schemaProblems(before, stages)).toEqual([]);

    const refused = saved(
      before,
      FRIEND_OWNER,
      {
        name: 'Edited',
        type: 'text',
        textValue: { uses: {}, value: attributeValue('node', SECRET) },
      },
      stages,
    );
    expect(refused.problem).toMatch(
      /^This value uses the encrypted attribute “secret name”, but the answers to an encrypted attribute cannot be used by a rule in the stage “Known”/,
    );
    expect(refused.problem).toContain(
      'a rule in the label or a dynamic attribute of the node type “Friend”',
    );
    expect(schemaProblems(refused.codebook, stages)).not.toEqual([]);

    const allowed = saved(
      before,
      FRIEND_OWNER,
      {
        name: 'Edited',
        type: 'text',
        textValue: { uses: {}, value: attributeValue('node', NAME) },
      },
      stages,
    );
    expect(allowed.problem).toBeUndefined();
    expect(schemaProblems(allowed.codebook, stages)).toEqual([]);
  });

  it('can begin to read an encrypted answer that only unused rules and functions would read', () => {
    const { value: shown } = dynamicValue('node', EDITED);
    const problemWith = (label: string) => {
      const before = dynamicAttributeCodebook({
        friend: {
          dynamicAttributes: {
            [EDITED]: text(attributeValue('node', NICKNAME)),
          },
          // Left in the draft of the node type by what has been deleted.
          conditions: {
            [CONDITION]: {
              about: 'node',
              rules: [nodeRule(EDITED, 'EXACTLY', 'A')],
            },
          },
          functions: {
            [FUNCTION]: {
              function: 'findAttribute',
              about: 'node',
              search: dynamicValue('node', EDITED),
            },
          },
        },
      });
      const friend = before.node?.[FRIEND];
      if (friend === undefined) throw new Error('No node type');
      friend.label = { en: label };
      return saved(
        before,
        FRIEND_OWNER,
        {
          name: 'Edited',
          type: 'text',
          textValue: { uses: {}, value: attributeValue('node', SECRET) },
        },
        [],
      ).problem;
    };
    expect(problemWith(`{${shown}}`)).toBeUndefined();
    // The same rule and function are refused where the label uses them.
    const condition = dynamicValueNameFor({
      kind: 'condition',
      conditionId: CONDITION,
    });
    expect(problemWith(`{${condition}, select, true {A} other {B}}`)).toContain(
      'a rule in the label or a dynamic attribute of the node type “Friend”',
    );
    expect(problemWith(`{${functionValue(FUNCTION).value}}`)).toContain(
      'a function in the label or a dynamic attribute of the node type “Friend”',
    );
  });

  it('can begin to read an encrypted answer where it is only shown', () => {
    const shown = dynamicValue('node', EDITED).value;
    const before = {
      ...dynamicAttributeCodebook({
        friend: {
          dynamicAttributes: {
            [EDITED]: text(attributeValue('node', NICKNAME)),
          },
        },
      }),
    };
    const friend = before.node?.[FRIEND];
    if (friend === undefined) throw new Error('No node type');
    friend.label = { en: `{${shown}}` };
    const changed = saved(
      before,
      FRIEND_OWNER,
      {
        name: 'Edited',
        type: 'text',
        textValue: { uses: {}, value: attributeValue('node', SECRET) },
      },
      [],
    );
    expect(changed.problem).toBeUndefined();
    expect(schemaProblems(changed.codebook)).toEqual([]);
  });

  it('can lose an option, whose case is then taken out of text', () => {
    const OTHER = testId('other option');
    const name = dynamicValueNameFor({
      kind: 'interviewDynamicAttribute',
      id: EDITED,
    });
    const option = (id: ReturnType<typeof testId>, value: string) => ({
      id,
      label: { en: value },
      value,
    });
    const options = [
      option(CHILD, 'child'),
      option(ADULT, 'adult'),
      option(OTHER, 'other'),
    ];
    const attribute = {
      name: 'Edited',
      type: 'categorical',
      options,
      value: {
        cases: [
          { conditionId: CONDITION, when: 'met', value: { option: CHILD } },
        ],
        otherwise: { option: ADULT },
      },
    } satisfies CodebookDynamicAttribute;
    const before = dynamicAttributeCodebook({
      interview: edited(attribute, {
        conditions: { [CONDITION]: { rules: [interviewRule(HOUSEHOLD)] } },
      }),
    });
    const stage = informationStage('Shown', {
      content: {
        en: `So{${name}, select, missing {} ${optionCaseKey(CHILD)} { hi} ${optionCaseKey(OTHER)} { hm} other { hello}}.`,
      },
    });
    expect(schemaProblems(before, [stage])).toEqual([]);

    const form = formFromAttribute(
      attribute,
      definitionsOf(before, INTERVIEW_OWNER),
    );
    const { codebook, problem } = saved(
      before,
      INTERVIEW_OWNER,
      { ...form, options: options.slice(0, 2) },
      [stage],
    );
    expect(problem).toBeUndefined();
    // As it stands, the text chooses by an option that is gone.
    expect(schemaProblems(codebook, [stage])).not.toEqual([]);
    const written = withoutVersionsForRemovedOptions(
      dynamicAttributeProtocol(codebook, [stage]),
      [before.interview],
      [codebook.interview],
    );
    expect(CurrentProtocolSchema.safeParse(written).error?.issues).toBe(
      undefined,
    );
    expect(JSON.stringify(written.stages)).not.toContain('{ hm}');
    expect(JSON.stringify(written.stages)).toContain('{ hi}');
  });
});
