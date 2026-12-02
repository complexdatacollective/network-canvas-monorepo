import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import { formOf } from '../../../testing/fixtures.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import {
  KNOWS,
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

const FUNCTION = testId('function');
const OTHER_FUNCTION = testId('other-function');
const DYNAMIC = testId('dynamic');
const CONDITION = testId('condition');

const functionName = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });
const nodeValue = (variable: string) =>
  dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: testVariableId(variable),
  });
const egoValue = (variable: string) =>
  dynamicValueNameFor({
    kind: 'attribute',
    role: 'ego',
    variableId: testVariableId(variable),
  });

/** A dynamic attribute of the person type that shows `wording`. */
const showing = (wording: string, name = 'Nickname') => ({
  [DYNAMIC]: { name, text: { en: wording } },
});

const at = (...path: (string | number)[]) => path.join('.');

describe('the functions of a node type', () => {
  it('accepts the default Label and its functions', () => {
    expect(problemsOf(protocolWithDefinitions())).toEqual([]);
  });

  it('refuses Find attribute and Node number about a node other than the node itself', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            functions: {
              [FUNCTION]: { function: 'nodeNumber', about: 'dyadSource' },
            },
            dynamicAttributes: showing(`{${functionName(FUNCTION)}}`),
          },
        }),
      ),
    ).toContainEqual({
      path: at('codebook', 'node', PERSON, 'functions', FUNCTION, 'about'),
      message:
        'In a node type’s Label and dynamic attributes, the "Node number" function must be about the node that they describe.',
    });
  });

  it.each([
    ['a text attribute', nodeValue('name')],
    ['the Label', dynamicValueNameFor({ kind: 'label', role: 'node' })],
    [
      'a dynamic attribute',
      dynamicValueNameFor({
        kind: 'dynamicAttribute',
        role: 'node',
        id: DYNAMIC,
      }),
    ],
    ['a function whose result is text', functionName(OTHER_FUNCTION)],
  ])('lets First letters read %s', (_, value) => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            functions: {
              [FUNCTION]: {
                function: 'firstLetters',
                from: { value },
                count: { number: 1 },
              },
              [OTHER_FUNCTION]: {
                function: 'findAttribute',
                about: 'node',
                search: { text: 'name' },
              },
            },
            dynamicAttributes: showing('Pal'),
          },
        }),
      ),
    ).toEqual([]);
  });

  it.each([
    [
      'a number attribute',
      nodeValue('age'),
      'The "Initials" function can only take text as "Attribute": an attribute that contains text, a Label, a dynamic attribute, or the result of a function that gives text.',
    ],
    [
      'a function whose result is a number',
      functionName(OTHER_FUNCTION),
      'The "Initials" function can only take text as "Attribute": an attribute that contains text, a Label, a dynamic attribute, or the result of a function that gives text.',
    ],
    [
      'an attribute of the participant',
      egoValue('egoName'),
      'The "Initials" function can only read a value of the node that this node type’s Label and dynamic attributes describe.',
    ],
    [
      'an attribute that does not exist',
      nodeValue('gone'),
      'The "Initials" function reads an attribute that no longer exists.',
    ],
    [
      'a dynamic attribute that does not exist',
      dynamicValueNameFor({
        kind: 'dynamicAttribute',
        role: 'node',
        id: testId('gone'),
      }),
      'The "Initials" function reads a dynamic attribute that no longer exists.',
    ],
    [
      'a function that does not exist',
      functionName(testId('gone')),
      'The "Initials" function reads a function that no longer exists.',
    ],
  ])('refuses Initials of %s', (_, value, message) => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            functions: {
              [FUNCTION]: { function: 'initials', from: { value } },
              [OTHER_FUNCTION]: { function: 'nodeNumber', about: 'node' },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: at(
          'codebook',
          'node',
          PERSON,
          'functions',
          FUNCTION,
          'from',
          'value',
        ),
        message,
      },
    ]);
  });

  it('refuses functions that read each other', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            functions: {
              [FUNCTION]: {
                function: 'initials',
                from: { value: functionName(OTHER_FUNCTION) },
              },
              [OTHER_FUNCTION]: {
                function: 'initials',
                from: { value: functionName(FUNCTION) },
              },
            },
          },
        }),
      ).map(({ path }) => path),
    ).toEqual([
      at('codebook', 'node', PERSON, 'functions', FUNCTION, 'from', 'value'),
      at(
        'codebook',
        'node',
        PERSON,
        'functions',
        OTHER_FUNCTION,
        'from',
        'value',
      ),
    ]);
  });

  it('refuses a function that reads a dynamic attribute that shows the function', () => {
    const problems = problemsOf(
      protocolWithDefinitions({
        person: {
          functions: {
            [FUNCTION]: {
              function: 'initials',
              from: {
                value: dynamicValueNameFor({
                  kind: 'dynamicAttribute',
                  role: 'node',
                  id: DYNAMIC,
                }),
              },
            },
          },
          dynamicAttributes: showing(`Dr {${functionName(FUNCTION)}}`),
        },
      }),
    );
    expect(problems).toContainEqual({
      path: at(
        'codebook',
        'node',
        PERSON,
        'functions',
        FUNCTION,
        'from',
        'value',
      ),
      message:
        'A function cannot read its own result, either directly or through other functions or dynamic attributes.',
    });
    // The dynamic attribute shows itself through the function.
    expect(problems).toContainEqual({
      path: at(
        'codebook',
        'node',
        PERSON,
        'dynamicAttributes',
        DYNAMIC,
        'text',
        'en',
      ),
      message:
        'A dynamic attribute cannot show itself. Remove it from its own value.',
    });
  });

  it('refuses Number of nodes of a node type that does not exist', () => {
    const problems = problemsOf(
      protocolWithDefinitions({
        person: {
          functions: {
            [FUNCTION]: {
              function: 'numberOfNodes',
              nodeType: testTypeId('gone'),
            },
          },
        },
      }),
    );
    expect(problems).toEqual([
      {
        path: at('codebook', 'node', PERSON, 'functions', FUNCTION, 'nodeType'),
        message:
          'The "Number of nodes" function counts the nodes of a node type that no longer exists.',
      },
    ]);
  });
});

describe('the functions of an edge type and of the participant', () => {
  it('refuses a function about a node', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          knows: {
            functions: {
              [FUNCTION]: { function: 'nodeNumber', about: 'node' },
            },
          },
          ego: {
            functions: {
              [FUNCTION]: {
                function: 'findAttribute',
                about: 'node',
                search: { text: 'name' },
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: at('codebook', 'edge', KNOWS, 'functions', FUNCTION, 'function'),
        message:
          'The "Node number" function is about a node, so an edge type’s dynamic attributes cannot use it.',
      },
      {
        path: at('codebook', 'ego', 'functions', FUNCTION, 'function'),
        message:
          'The "Find attribute" function is about a node, so the participant’s dynamic attributes cannot use it.',
      },
    ]);
  });

  it('refuses Node number in the text of an edge type and of the participant', () => {
    const numbered = {
      functions: { [FUNCTION]: { function: 'nodeNumber', about: 'node' } },
      dynamicAttributes: showing(`No. {${functionName(FUNCTION)}}`),
    };
    const problems = problemsOf(
      protocolWithDefinitions({ knows: numbered, ego: numbered }),
    );
    expect(problems).toContainEqual({
      path: at('codebook', 'edge', KNOWS, 'functions', FUNCTION, 'function'),
      message:
        'The "Node number" function is about a node, so an edge type’s dynamic attributes cannot use it.',
    });
    expect(problems).toContainEqual({
      path: at('codebook', 'ego', 'functions', FUNCTION, 'function'),
      message:
        'The "Node number" function is about a node, so the participant’s dynamic attributes cannot use it.',
    });
  });

  it('accepts Initials of the participant’s own text attribute, and Number of nodes', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          ego: {
            functions: {
              [FUNCTION]: {
                function: 'initials',
                from: { value: egoValue('egoName') },
              },
              [OTHER_FUNCTION]: {
                function: 'numberOfNodes',
                nodeType: testTypeId('person'),
              },
            },
          },
        }),
      ),
    ).toEqual([]);
  });
});

describe('the functions of a stage', () => {
  const FIELD = testId('field-name');
  /** The base protocol's Name Generator, whose form's question is `prompt`. */
  const nameGenerator = (
    prompt: string,
    extra: Readonly<Record<string, unknown>>,
  ) => {
    const [stage] = createBaseProtocol().stages;
    return {
      ...stage,
      form: {
        title: localized('Add person'),
        ...formOf([{ id: FIELD, variable: 'name', prompt: localized(prompt) }]),
      },
      ...extra,
    };
  };

  it('accepts a function that its text shows where the node that it is about is on screen', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(`Name of person {${functionName(FUNCTION)}}?`, {
              functions: {
                [FUNCTION]: { function: 'nodeNumber', about: 'node' },
              },
            }),
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('refuses a function about a node that the text does not refer to', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(`Name of person {${functionName(FUNCTION)}}?`, {
              functions: {
                [FUNCTION]: { function: 'nodeNumber', about: 'dyadSource' },
              },
            }),
          ],
        }),
      ),
    ).toEqual([
      expect.objectContaining({
        path: 'stages.0.form.fields.0.prompt.en',
        message: expect.stringContaining('the first node of the pair'),
      }),
      {
        path: at('stages', 0, 'functions', FUNCTION, 'about'),
        message:
          'The "Node number" function is about the first node of the pair, but no wording on this stage refers to that node.',
      },
    ]);
  });

  // A function that no text on the stage could ever read is refused where it
  // is declared, even when nothing shows it (design §18).
  it.each([
    ['the focal node', 'focal'],
    ['the first node of an edge', 'edgeFrom'],
  ])(
    'refuses a function about %s on a Name Generator, even when nothing shows it',
    (_, about) => {
      expect(
        problemsOf(
          protocolWithDefinitions({
            stages: [
              nameGenerator('Name of person?', {
                functions: { [FUNCTION]: { function: 'nodeNumber', about } },
              }),
            ],
          }),
        ),
      ).toEqual([
        {
          path: at('stages', 0, 'functions', FUNCTION, 'about'),
          message: expect.stringContaining(
            'but no wording on this stage refers to that node',
          ),
        },
      ]);
    },
  );

  it('reports a function that reads a value of a node that no text on the stage refers to, where it is declared and where it is shown', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            {
              id: testId('information'),
              type: 'Information',
              label: localized('Welcome'),
              functions: {
                [FUNCTION]: {
                  function: 'initials',
                  from: { value: nodeValue('name') },
                },
              },
              content: localized(`Hello {${functionName(FUNCTION)}}`),
            },
            ...createBaseProtocol().stages,
          ],
        }),
      ),
    ).toEqual([
      {
        path: 'stages.0.content.en',
        message: expect.stringContaining('the node this stage is about'),
      },
      {
        path: at('stages', 0, 'functions', FUNCTION, 'from', 'value'),
        message:
          'The "Initials" function reads a value of the node this stage is about, but no wording on this stage refers to that node.',
      },
    ]);
  });

  it('refuses text that shows a function the stage does not have', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(`Name of person {${functionName(FUNCTION)}}?`, {}),
          ],
        }),
      ),
    ).toEqual([
      {
        path: 'stages.0.form.fields.0.prompt.en',
        message: 'This wording refers to a function that no longer exists.',
      },
    ]);
  });
});

describe('rules that compare a function', () => {
  const ruleOn = (functionId: string, operator: string, value?: unknown) => ({
    about: 'node',
    rules: [
      {
        type: 'function',
        id: testId('rule'),
        options: {
          function: functionId,
          operator,
          ...(value === undefined ? {} : { value }),
        },
      },
    ],
  });
  /** A Label whose one condition is `condition`. */
  const labelChoosingBy = (
    condition: unknown,
    functions: Readonly<Record<string, unknown>>,
  ) => ({
    label: {
      en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION })}, select, true {Big} other {Small}}`,
    },
    conditions: { [CONDITION]: condition },
    functions,
  });
  const RULE = at(
    'codebook',
    'node',
    PERSON,
    'conditions',
    CONDITION,
    'rules',
    0,
    'options',
  );

  it('accepts an operator of the function’s result type, with a value of that type', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: labelChoosingBy(ruleOn(FUNCTION, 'GREATER_THAN', 3), {
            [FUNCTION]: { function: 'nodeNumber', about: 'node' },
          }),
        }),
      ),
    ).toEqual([]);
  });

  it('refuses a rule on a function that the owner does not have', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: labelChoosingBy(ruleOn(testId('gone'), 'EXISTS'), {}),
        }),
      ),
    ).toEqual([
      {
        path: `${RULE}.function`,
        message: 'This rule uses a function that no longer exists.',
      },
    ]);
  });

  it('refuses an operator that cannot compare the function’s result', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: labelChoosingBy(ruleOn(FUNCTION, 'GREATER_THAN', 3), {
            [FUNCTION]: {
              function: 'findAttribute',
              about: 'node',
              search: { text: 'name' },
            },
          }),
        }),
      ),
    ).toEqual([
      {
        path: `${RULE}.operator`,
        message:
          'Operator "GREATER_THAN" cannot compare the result of the "Find attribute" function, which is text. Valid operators: EXISTS, NOT_EXISTS, EXACTLY, NOT, CONTAINS, DOES_NOT_CONTAIN',
      },
    ]);
  });

  it('refuses a value that the operator cannot compare with the result', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: labelChoosingBy(ruleOn(FUNCTION, 'EXACTLY', 'three'), {
            [FUNCTION]: { function: 'nodeNumber', about: 'node' },
          }),
        }),
      ),
    ).toEqual([
      {
        path: `${RULE}.value`,
        message:
          'Operator "EXACTLY" compares the result of the "Node number" function with a number, so its value must be a number.',
      },
    ]);
  });

  it('refuses a rule on a function that reads a Label or a dynamic attribute, at any depth', () => {
    const readsLabel = {
      [FUNCTION]: {
        function: 'initials',
        from: { value: functionName(OTHER_FUNCTION) },
      },
      [OTHER_FUNCTION]: {
        function: 'firstLetters',
        from: { value: dynamicValueNameFor({ kind: 'label', role: 'node' }) },
        count: { number: 2 },
      },
    };
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: labelChoosingBy(ruleOn(FUNCTION, 'EXISTS'), readsLabel),
        }),
      ),
    ).toContainEqual({
      path: `${RULE}.function`,
      message:
        'Rules cannot read a dynamic attribute or a Label, so this rule cannot use the "Initials" function, which reads one.',
    });
  });
});

describe('rules that compare a function of an encrypted attribute', () => {
  const PERSON_VARIABLES = createBaseProtocol().codebook.node.person.variables;
  /** The person type's variables, with an encrypted text attribute. */
  const withSecret = {
    ...PERSON_VARIABLES,
    secret: { name: 'Secret', type: 'text', encrypted: true },
  };
  const ruleOn = (operator: string, value?: unknown) => ({
    about: 'node',
    rules: [
      {
        type: 'function',
        id: testId('rule'),
        options: {
          function: FUNCTION,
          operator,
          ...(value === undefined ? {} : { value }),
        },
      },
    ],
  });
  const chooser = `{${dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION })}, select, true {Big} other {Small}}`;
  /** The person type, whose Label chooses by one condition, `condition`. */
  const personChoosingBy = (
    condition: unknown,
    functions: Readonly<Record<string, unknown>>,
  ) => ({
    variables: withSecret,
    label: { en: chooser },
    conditions: { [CONDITION]: condition },
    functions,
  });
  const RULE = at(
    'codebook',
    'node',
    PERSON,
    'conditions',
    CONDITION,
    'rules',
    0,
    'options',
    'operator',
  );
  const refusal = (path: string, shown: string, verb: string) => ({
    path,
    message: `Attribute "Secret" is encrypted, and the "${shown}" function ${verb} it, so a rule can only check whether the function gives a result (EXISTS or NOT_EXISTS): rules are checked without the participant's passphrase, so they cannot compare its answers.`,
  });
  const firstLettersOfSecret = {
    [FUNCTION]: {
      function: 'firstLetters',
      from: { value: nodeValue('secret') },
      count: { number: 1 },
    },
  };

  it('refuses a rule that compares First letters of an encrypted attribute', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: personChoosingBy(
            ruleOn('EXACTLY', 'J'),
            firstLettersOfSecret,
          ),
        }),
      ),
    ).toEqual([refusal(RULE, 'First letters', 'reads')]);
  });

  it('refuses a rule that compares Initials of a function that reads an encrypted attribute', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: personChoosingBy(ruleOn('CONTAINS', 'J'), {
            [FUNCTION]: {
              function: 'initials',
              from: { value: functionName(OTHER_FUNCTION) },
            },
            [OTHER_FUNCTION]: {
              function: 'firstLetters',
              from: { value: nodeValue('secret') },
              count: { number: 3 },
            },
          }),
        }),
      ),
    ).toEqual([refusal(RULE, 'Initials', 'reads')]);
  });

  it('refuses a rule that compares Find attribute when one of the attributes that it looks at is encrypted', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: personChoosingBy(ruleOn('CONTAINS', 'J'), {
            [FUNCTION]: {
              function: 'findAttribute',
              about: 'node',
              search: { text: 'secret' },
            },
          }),
        }),
      ),
    ).toEqual([refusal(RULE, 'Find attribute', 'may read')]);
  });

  it.each(['EXISTS', 'NOT_EXISTS'])(
    'accepts a rule that asks with %s whether First letters of an encrypted attribute gives a result',
    (operator) => {
      expect(
        problemsOf(
          protocolWithDefinitions({
            person: personChoosingBy(ruleOn(operator), firstLettersOfSecret),
          }),
        ),
      ).toEqual([]);
    },
  );

  it('accepts a rule that compares Find attribute when none of the attributes that it looks at is encrypted', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: personChoosingBy(ruleOn('CONTAINS', 'J'), {
            [FUNCTION]: {
              function: 'findAttribute',
              about: 'node',
              search: { text: 'name' },
            },
          }),
        }),
      ),
    ).toEqual([]);
  });

  it('refuses the same rule in a stage’s conditions', () => {
    const [stage] = createBaseProtocol().stages;
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { variables: withSecret },
          stages: [
            {
              ...stage,
              conditions: { [CONDITION]: ruleOn('EXACTLY', 'J') },
              functions: firstLettersOfSecret,
            },
          ],
        }),
      ),
    ).toEqual([
      refusal(
        at(
          'stages',
          0,
          'conditions',
          CONDITION,
          'rules',
          0,
          'options',
          'operator',
        ),
        'First letters',
        'reads',
      ),
    ]);
  });
});

describe('rules that ask whether a node is the participant', () => {
  const participantRule = {
    about: 'node',
    rules: [{ type: 'participant', id: testId('rule'), options: { is: true } }],
  };
  const REFUSAL =
    'A rule can ask whether a node is the participant only in the fields of a Family Pedigree stage’s person form. Remove this rule.';
  const TEXT_REFUSAL =
    'This wording has logic whose rules ask whether the node is the participant, which is known only in the fields of a Family Pedigree stage’s person form.';
  const ruleAt = (...owner: (string | number)[]) =>
    at(...owner, 'conditions', CONDITION, 'rules', 0, 'type');

  const asksParticipant = `{${dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION })}, select, true {You} other {Them}}`;

  // Codebook text has no stage, so no node in it may be the participant
  // (design §18).
  it('is refused in a node type’s dynamic attributes', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: showing(asksParticipant),
            conditions: { [CONDITION]: participantRule },
          },
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        { path: ruleAt('codebook', 'node', PERSON), message: REFUSAL },
        {
          path: at(
            'codebook',
            'node',
            PERSON,
            'dynamicAttributes',
            DYNAMIC,
            'text',
            'en',
          ),
          message: TEXT_REFUSAL,
        },
      ]),
    );
  });

  it('is refused in a node type’s Label', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            label: { en: asksParticipant },
            conditions: { [CONDITION]: participantRule },
          },
        }),
      ),
    ).toEqual(
      expect.arrayContaining([
        { path: ruleAt('codebook', 'node', PERSON), message: REFUSAL },
        {
          path: at('codebook', 'node', PERSON, 'label', 'en'),
          message: TEXT_REFUSAL,
        },
      ]),
    );
  });

  it('is refused on a stage other than a Family Pedigree', () => {
    const [nameGenerator, ...rest] = createBaseProtocol().stages;
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            { ...nameGenerator, conditions: { [CONDITION]: participantRule } },
            ...rest,
          ],
        }),
      ),
    ).toEqual([{ path: ruleAt('stages', 0), message: REFUSAL }]);
  });

  it('is refused in an edge type’s definitions', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          knows: {
            conditions: {
              [CONDITION]: { ...participantRule, about: 'edge' },
            },
          },
        }),
      ),
    ).toEqual([{ path: ruleAt('codebook', 'edge', KNOWS), message: REFUSAL }]);
  });
});

describe('a rule about the participant in a node or an edge type’s definitions', () => {
  const egoRule = {
    rules: [
      {
        type: 'ego',
        id: testId('rule'),
        options: {
          attribute: testVariableId('egoName'),
          operator: 'EXISTS',
        },
      },
    ],
  };

  it('is refused for a node type, saying why', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { conditions: { [CONDITION]: egoRule } },
        }),
      ),
    ).toEqual([
      {
        path: at(
          'codebook',
          'node',
          PERSON,
          'conditions',
          CONDITION,
          'rules',
          0,
          'type',
        ),
        message:
          'A node type’s Label and dynamic attributes can test only the node itself, so they cannot use a rule about the participant. Remove this rule.',
      },
    ]);
  });

  it('is refused for an edge type, saying why', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          knows: { conditions: { [CONDITION]: egoRule } },
        }),
      ),
    ).toEqual([
      {
        path: at(
          'codebook',
          'edge',
          KNOWS,
          'conditions',
          CONDITION,
          'rules',
          0,
          'type',
        ),
        message:
          'An edge type’s dynamic attributes can test only the edge itself, so they cannot use a rule about the participant. Remove this rule.',
      },
    ]);
  });
});

describe('the conditions of a node type', () => {
  it('are about the node itself', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            conditions: {
              [CONDITION]: {
                about: 'dyadSource',
                rules: [
                  {
                    type: 'node',
                    id: testId('rule'),
                    options: {
                      type: 'person',
                      attribute: 'name',
                      operator: 'EXISTS',
                    },
                  },
                ],
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: at('codebook', 'node', PERSON, 'conditions', CONDITION, 'about'),
        message:
          'This condition must be about the node that the Label or dynamic attribute describes.',
      },
    ]);
  });
});

// The interview works out a node's Label from the answers that a form's
// logic shows, so the form's logic cannot read the Label first. Logic never
// chooses by a Label or a dynamic attribute, nor by a function of one, as
// rules never compare one.
describe('logic that chooses by a function', () => {
  const FIELD = testId('field-name');
  const nameGenerator = (
    prompt: string,
    extra: Readonly<Record<string, unknown>>,
  ) => {
    const [stage] = createBaseProtocol().stages;
    return {
      ...stage,
      form: {
        title: localized('Add person'),
        ...formOf([{ id: FIELD, variable: 'name', prompt: localized(prompt) }]),
      },
      ...extra,
    };
  };
  const choosingBy = (name: string) =>
    `{${name}, select, missing {Their name?} other {Their name ({${name}})?}}`;
  const PROMPT = at('stages', 0, 'form', 'fields', 0, 'prompt', 'en');

  it('refuses logic that chooses by a function of the Label', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(choosingBy(functionName(FUNCTION)), {
              functions: {
                [FUNCTION]: {
                  function: 'initials',
                  from: {
                    value: dynamicValueNameFor({ kind: 'label', role: 'node' }),
                  },
                },
              },
            }),
          ],
        }),
      ),
    ).toEqual([
      {
        path: PROMPT,
        message:
          'This wording chooses between versions by the "Initials" function, but that function reads a Label or a dynamic attribute, so it cannot choose which version is shown.',
      },
    ]);
  });

  it('refuses logic that chooses by a function of a function of a dynamic attribute', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { dynamicAttributes: showing(`{${nodeValue('name')}}`) },
          stages: [
            nameGenerator(choosingBy(functionName(FUNCTION)), {
              functions: {
                [FUNCTION]: {
                  function: 'initials',
                  from: { value: functionName(OTHER_FUNCTION) },
                },
                [OTHER_FUNCTION]: {
                  function: 'firstLetters',
                  count: { number: 3 },
                  from: {
                    value: dynamicValueNameFor({
                      kind: 'dynamicAttribute',
                      role: 'node',
                      id: DYNAMIC,
                    }),
                  },
                },
              },
            }),
          ],
        }),
      ),
    ).toEqual([
      {
        path: PROMPT,
        message:
          'This wording chooses between versions by the "Initials" function, but that function reads a Label or a dynamic attribute, so it cannot choose which version is shown.',
      },
    ]);
  });

  it('accepts text that shows a function of the Label', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(`Their name ({${functionName(FUNCTION)}})?`, {
              functions: {
                [FUNCTION]: {
                  function: 'initials',
                  from: {
                    value: dynamicValueNameFor({ kind: 'label', role: 'node' }),
                  },
                },
              },
            }),
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('accepts logic that chooses by a function of an attribute', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(choosingBy(functionName(FUNCTION)), {
              functions: {
                [FUNCTION]: {
                  function: 'initials',
                  from: { value: nodeValue('name') },
                },
              },
            }),
          ],
        }),
      ),
    ).toEqual([]);
  });
});

describe('the values that a function’s parameters read', () => {
  const PERSON_VARIABLES = createBaseProtocol().codebook.node.person.variables;
  const FIELD = testId('parameter-field');
  const LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
  const path = (id: string, key: string) =>
    at('codebook', 'node', PERSON, 'functions', id, key, 'value');
  /** The person type's functions, with variables over its own. */
  const person = (
    functions: Readonly<Record<string, unknown>>,
    variables: Readonly<Record<string, unknown>> = {},
  ) =>
    protocolWithDefinitions({
      person: { variables: { ...PERSON_VARIABLES, ...variables }, functions },
    });
  const findBy = (search: unknown) => ({
    function: 'findAttribute',
    about: 'node',
    search,
  });
  const lettersCounting = (count: unknown) => ({
    function: 'firstLetters',
    from: { value: nodeValue('name') },
    count,
  });
  /** A Name Generator whose form's question shows `prompt`. */
  const nameGenerator = (
    prompt: string,
    extra: Readonly<Record<string, unknown>>,
  ) => {
    const [stage] = createBaseProtocol().stages;
    return {
      ...stage,
      form: {
        title: localized('Add person'),
        ...formOf([{ id: FIELD, variable: 'name', prompt: localized(prompt) }]),
      },
      ...extra,
    };
  };

  it('takes a value whose type is the type that the parameter takes, and no other', () => {
    expect(
      problemsOf(
        person({
          [FUNCTION]: findBy({ value: nodeValue('name') }),
          [OTHER_FUNCTION]: lettersCounting({ value: nodeValue('age') }),
        }),
      ),
    ).toEqual([]);
    expect(
      problemsOf(
        person({
          [FUNCTION]: findBy({ value: nodeValue('age') }),
          [OTHER_FUNCTION]: lettersCounting({ value: nodeValue('name') }),
        }),
      ),
    ).toEqual([
      {
        path: path(FUNCTION, 'search'),
        message:
          'The "Find attribute" function can only take text as "Text to look for": an attribute that contains text, a Label, a dynamic attribute, or the result of a function that gives text.',
      },
      {
        path: path(OTHER_FUNCTION, 'count'),
        message:
          'The "First letters" function can only take a number as "How many letters": an attribute that contains a number, or the result of a function that gives a number.',
      },
    ]);
  });

  it('refuses a value whose type is near the type that the parameter takes', () => {
    expect(
      problemsOf(
        person(
          {
            [FUNCTION]: findBy({ value: 'now' }),
            [OTHER_FUNCTION]: lettersCounting({ value: nodeValue('rating') }),
          },
          {
            rating: {
              name: 'Rating',
              type: 'scalar',
              component: 'VisualAnalogScale',
            },
          },
        ),
      ).map((problem) => problem.path),
    ).toEqual(
      expect.arrayContaining([
        path(FUNCTION, 'search'),
        path(OTHER_FUNCTION, 'count'),
      ]),
    );
  });

  it('refuses a search that reads an encrypted attribute, directly or through a Label that may show one', () => {
    const secret = {
      secret: { name: 'Secret', type: 'text', encrypted: true },
    };
    const encryptedMessage =
      'The "Find attribute" function cannot use the answer to an encrypted attribute as "Text to look for", because that answer cannot be read without the participant’s passphrase.';
    expect(
      problemsOf(
        person({ [FUNCTION]: findBy({ value: nodeValue('secret') }) }, secret),
      ),
    ).toEqual([{ path: path(FUNCTION, 'search'), message: encryptedMessage }]);
    // The default Label shows Find attribute (name), which may find "name".
    const encryptedName = {
      name: { ...PERSON_VARIABLES.name, encrypted: true },
    };
    expect(
      problemsOf(
        person({ [FUNCTION]: findBy({ value: LABEL }) }, encryptedName),
      ),
    ).toEqual([{ path: path(FUNCTION, 'search'), message: encryptedMessage }]);
    expect(
      problemsOf(person({ [FUNCTION]: findBy({ value: LABEL }) })),
    ).toEqual([]);
    // On a stage, the Label of the stage's node is its node type's Label.
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { variables: { ...PERSON_VARIABLES, ...encryptedName } },
          stages: [
            nameGenerator(`Name of person {${functionName(FUNCTION)}}?`, {
              functions: { [FUNCTION]: findBy({ value: LABEL }) },
            }),
          ],
        }),
      ),
    ).toContainEqual({
      path: at('stages', 0, 'functions', FUNCTION, 'search', 'value'),
      message: encryptedMessage,
    });
  });

  it('lets First letters change the answer to an encrypted attribute', () => {
    expect(
      problemsOf(
        person(
          {
            [FUNCTION]: {
              function: 'firstLetters',
              from: { value: nodeValue('secret') },
              count: { number: 1 },
            },
          },
          { secret: { name: 'Secret', type: 'text', encrypted: true } },
        ),
      ),
    ).toEqual([]);
  });

  it('refuses a cycle through a search', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            label: { en: `{${functionName(FUNCTION)}}` },
            functions: {
              [FUNCTION]: {
                function: 'firstLetters',
                from: { value: functionName(OTHER_FUNCTION) },
                count: { number: 2 },
              },
              [OTHER_FUNCTION]: findBy({ value: LABEL }),
            },
          },
        }),
      ),
    ).toContainEqual({
      path: path(OTHER_FUNCTION, 'search'),
      message:
        'A function cannot read its own result, either directly or through other functions or dynamic attributes.',
    });
  });

  it('refuses the result of a function as a parameter of two functions', () => {
    const SHARED = testId('shared-function');
    expect(
      problemsOf(
        person({
          [SHARED]: { function: 'nodeNumber', about: 'node' },
          [FUNCTION]: lettersCounting({ value: functionName(SHARED) }),
          [OTHER_FUNCTION]: lettersCounting({ value: functionName(SHARED) }),
        }),
      ),
    ).toEqual([
      {
        path: path(OTHER_FUNCTION, 'count'),
        message:
          'The result of a function can be a parameter of only one other function.',
      },
    ]);
  });

  it('takes an interview attribute only on a stage', () => {
    expect(
      problemsOf(person({ [FUNCTION]: findBy({ value: 'protocolName' }) })),
    ).toEqual([
      {
        path: path(FUNCTION, 'search'),
        message:
          'The "Find attribute" function cannot read an interview attribute, because a dynamic attribute, including the Label, cannot show one.',
      },
    ]);
    expect(
      problemsOf(
        protocolWithDefinitions({
          stages: [
            nameGenerator(`Name of person {${functionName(FUNCTION)}}?`, {
              functions: { [FUNCTION]: findBy({ value: 'protocolName' }) },
            }),
          ],
        }),
      ),
    ).toEqual([]);
  });
});
