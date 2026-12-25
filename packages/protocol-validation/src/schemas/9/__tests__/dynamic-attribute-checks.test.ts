import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { findLabelCollisions } from '../../../localization/labelCollisions.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import type { DefinitionOwner } from '../definition-graph.ts';
import { findDynamicAttributeProblems } from '../dynamic-attribute-checks.ts';
import { dynamicValueNameFor, optionCaseKey } from '../dynamic-value-names.ts';
import { FUNCTION_DEFINITIONS, type FunctionDefinition } from '../functions.ts';
import { dynamicAttributeTypesFor } from '../owner-values.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import {
  KNOWS,
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

const DYNAMIC = testId('dynamic');
const SECOND = testId('second');
const OTHER_OWNER = testId('of another owner');
const CONDITION = testId('condition');
const FUNCTION = testId('function');
const WAVE = testId('wave');

const PERSON_VARIABLES = createBaseProtocol().codebook.node.person.variables;

type OwnerKind = DefinitionOwner['entity'];
type Definition = Readonly<Record<string, unknown>>;

const OWNERS: Readonly<Record<OwnerKind, DefinitionOwner>> = {
  node: { entity: 'node', type: PERSON },
  edge: { entity: 'edge', type: KNOWS },
  ego: { entity: 'ego' },
  interview: { entity: 'interview' },
};

const OWNER_PATHS: Readonly<Record<OwnerKind, string>> = {
  node: `codebook.node.${PERSON}`,
  edge: `codebook.edge.${KNOWS}`,
  ego: 'codebook.ego',
  interview: 'codebook.interview',
};

/** The option by which `protocolWithDefinitions` is given each owner. */
const OPTION_OF_OWNER = {
  node: 'person',
  edge: 'knows',
  ego: 'ego',
  interview: 'interview',
} as const;

const optionsFor = (owner: OwnerKind, definition: Definition) => ({
  [OPTION_OF_OWNER[owner]]: definition,
});

const attribute = (role: 'node' | 'edge' | 'ego' | 'focal', variable: string) =>
  dynamicValueNameFor({
    kind: 'attribute',
    role,
    variableId: testVariableId(variable),
  });
const dynamic = (role: 'node' | 'edge' | 'ego', id: string) =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', role, id });
const interviewValue = (id: string) =>
  dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id });
const functionName = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });

const reading = (value: string, type = 'text', name = 'Derived') => ({
  name,
  type,
  value: { value },
});

const SOURCE = 'reading';

/** The name of every kind of value, of every owner. */
const NAMES: Readonly<Record<string, string>> = {
  'node attribute': attribute('node', 'name'),
  'node dynamic attribute': dynamic('node', testId(`${SOURCE} node`)),
  'edge attribute': attribute('edge', 'note'),
  'edge dynamic attribute': dynamic('edge', testId(`${SOURCE} edge`)),
  'participant attribute': attribute('ego', 'egoName'),
  'participant dynamic attribute': dynamic('ego', testId(`${SOURCE} ego`)),
  'interview dynamic attribute': interviewValue(testId(`${SOURCE} interview`)),
  'function of its own': functionName(FUNCTION),
  'label': dynamicValueNameFor({ kind: 'label', role: 'node' }),
  'attribute of the focal node': attribute('focal', 'name'),
  'interview language': 'interviewLanguage',
  'protocol name': 'protocolName',
};

/** What each owner's dynamic attributes can read. */
const READABLE: Readonly<Record<OwnerKind, readonly string[]>> = {
  node: [
    'node attribute',
    'node dynamic attribute',
    'interview dynamic attribute',
    'function of its own',
  ],
  edge: [
    'edge attribute',
    'edge dynamic attribute',
    'interview dynamic attribute',
    'function of its own',
  ],
  ego: [
    'participant attribute',
    'participant dynamic attribute',
    'interview dynamic attribute',
    'function of its own',
  ],
  interview: ['interview dynamic attribute', 'function of its own'],
};

/**
 * A protocol whose every owner has a Date dynamic attribute that can be read,
 * and in which `owner` also has one that reads `value`.
 */
const protocolReading = (owner: OwnerKind, value: string) => {
  const readable = (kind: OwnerKind) => ({
    [testId(`${SOURCE} ${kind}`)]: reading(
      functionName(FUNCTION),
      'datetime',
      `Of ${kind}`,
    ),
  });
  const definition = (kind: OwnerKind): Definition => ({
    functions: { [FUNCTION]: { function: 'today' } },
    dynamicAttributes: {
      ...readable(kind),
      ...(kind === owner && { [DYNAMIC]: reading(value, 'datetime') }),
    },
  });
  return protocolWithDefinitions({
    person: {
      ...definition('node'),
      variables: {
        ...PERSON_VARIABLES,
        name: { name: 'Name', type: 'datetime', component: 'DatePicker' },
      },
    },
    knows: {
      ...definition('edge'),
      variables: {
        ...createBaseProtocol().codebook.edge.knows.variables,
        note: { name: 'Note', type: 'datetime', component: 'DatePicker' },
      },
    },
    ego: {
      ...definition('ego'),
      variables: {
        egoName: { name: 'EgoName', type: 'datetime', component: 'DatePicker' },
      },
    },
    interview: definition('interview'),
    stages: [
      {
        id: testId('information'),
        type: 'Information',
        label: 'Welcome',
        content: localized('Hello'),
      },
    ],
  });
};

describe('what the dynamic attributes of each owner can read', () => {
  const pairs = (Object.keys(READABLE) as OwnerKind[]).flatMap((owner) =>
    Object.keys(NAMES).map(
      (kind) => [owner, kind, READABLE[owner].includes(kind)] as const,
    ),
  );

  it.each(pairs)('%s, %s: %s', (owner, kind, readable) => {
    const problems = problemsOf(protocolReading(owner, NAMES[kind] ?? ''));
    const path = `${OWNER_PATHS[owner]}.dynamicAttributes.${DYNAMIC}.value.value`;
    expect(problems.map((problem) => problem.path)).toEqual(
      readable ? [] : [path],
    );
  });

  it('says why a value cannot be read', () => {
    const messageOf = (owner: OwnerKind, kind: string) =>
      problemsOf(protocolReading(owner, NAMES[kind] ?? '')).map(
        ({ message }) => message,
      );
    expect(messageOf('node', 'label')).toEqual([
      'This dynamic attribute cannot read a label.',
    ]);
    expect(messageOf('interview', 'participant attribute')).toEqual([
      'This dynamic attribute can only read a dynamic attribute of the interview.',
    ]);
    expect(messageOf('ego', 'interview language')).toEqual([
      'This dynamic attribute cannot read an interview attribute.',
    ]);
  });
});

describe('the types of the dynamic attributes of each owner', () => {
  it('are all of them, but not Text for the interview', () => {
    for (const owner of ['node', 'edge', 'ego'] as const) {
      expect(dynamicAttributeTypesFor(owner)).toEqual([
        'text',
        'number',
        'boolean',
        'datetime',
        'categorical',
      ]);
    }
    expect(dynamicAttributeTypesFor('interview')).toEqual([
      'number',
      'boolean',
      'datetime',
      'categorical',
    ]);
  });

  // A function that gives the interview text without reading any would be a
  // reason to offer it Text.
  it('leave Text out because each function that gives text reads a node or text', () => {
    const definitions: readonly FunctionDefinition[] =
      Object.values(FUNCTION_DEFINITIONS);
    const givingText = definitions.filter(({ result }) => result === 'text');
    expect(givingText).not.toEqual([]);
    expect(
      givingText.filter(
        ({ about, parameters }) =>
          !about &&
          !parameters.some(
            ({ values, literals }) =>
              values === 'text' && literals.length === 0,
          ),
      ),
    ).toEqual([]);
  });
});

describe('the value of a dynamic attribute', () => {
  const problemsWith = (definition: Definition, owner: Definition = {}) =>
    problemsOf(
      protocolWithDefinitions({
        person: { ...owner, dynamicAttributes: { [DYNAMIC]: definition } },
      }),
    );
  const at = (...path: (string | number)[]) =>
    [OWNER_PATHS.node, 'dynamicAttributes', DYNAMIC, ...path].join('.');
  const RULED = {
    [CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'node',
          id: testId('ruled'),
          options: { type: 'person', attribute: 'age', operator: 'EXISTS' },
        },
      ],
    },
  };

  it('must be of the type of the dynamic attribute', () => {
    expect(problemsWith(reading(attribute('node', 'age')))).toEqual([
      {
        path: at('value', 'value'),
        message: 'The value of this dynamic attribute must be text.',
      },
    ]);
    expect(problemsWith(reading(attribute('node', 'age'), 'number'))).toEqual(
      [],
    );
    // An ordinal answer is the value of an option, not a number.
    expect(
      problemsWith(reading(attribute('node', 'strength'), 'number')),
    ).toHaveLength(1);
  });

  it('must still exist', () => {
    expect(problemsWith(reading(attribute('node', 'gone')))).toEqual([
      {
        path: at('value', 'value'),
        message:
          'This dynamic attribute reads an attribute that no longer exists.',
      },
    ]);
    expect(
      problemsWith({
        name: 'Is known',
        type: 'boolean',
        conditionId: CONDITION,
      }),
    ).toEqual([
      {
        path: at('conditionId'),
        message: 'This dynamic attribute uses rules that no longer exist.',
      },
    ]);
  });

  it('can be only one of its own options, not one of another attribute', () => {
    const option = (label: string) => ({
      id: testId(`option ${label}`),
      value: label.toLowerCase(),
      label: localized(label),
    });
    const categorical = (chosen: string) => ({
      name: 'Group',
      type: 'categorical',
      options: [option('Child'), option('Adult')],
      value: {
        cases: [
          { conditionId: CONDITION, when: 'met', value: { option: chosen } },
        ],
        otherwise: { option: testId('option Child') },
      },
    });
    const withStranger = {
      conditions: RULED,
      variables: {
        ...PERSON_VARIABLES,
        category: {
          ...PERSON_VARIABLES.category,
          options: [option('Stranger'), option('Friend')],
        },
      },
    };
    expect(
      problemsWith(categorical(testId('option Adult')), withStranger),
    ).toEqual([]);
    expect(
      problemsWith(categorical(testId('option Stranger')), withStranger),
    ).toEqual([
      {
        path: at('value', 'cases', 0, 'value', 'option'),
        message:
          'The value of this dynamic attribute is not one of its own options.',
      },
    ]);
  });
});

describe('a dynamic attribute that reads itself', () => {
  const cycleMessage = expect.stringContaining('itself');

  it('is refused, directly and through another of the interview', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: { [DYNAMIC]: reading(dynamic('node', DYNAMIC)) },
          },
        }),
      ),
    ).toEqual([
      {
        path: expect.stringContaining(
          `${OWNER_PATHS.node}.dynamicAttributes.${DYNAMIC}`,
        ),
        message: cycleMessage,
      },
    ]);
    // Reported once for the two that read each other.
    expect(
      problemsOf(
        protocolWithDefinitions({
          interview: {
            dynamicAttributes: {
              [DYNAMIC]: reading(interviewValue(SECOND)),
              [SECOND]: reading(interviewValue(DYNAMIC), 'text', 'Second'),
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: expect.stringContaining('codebook.interview.dynamicAttributes.'),
        message: cycleMessage,
      },
    ]);
  });

  it('is refused through a condition, even one that only tests for a value', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          interview: {
            dynamicAttributes: {
              [DYNAMIC]: {
                name: 'Derived',
                type: 'boolean',
                conditionId: CONDITION,
              },
            },
            conditions: {
              [CONDITION]: {
                rules: [
                  {
                    type: 'interview',
                    id: testId('own rule'),
                    options: { attribute: DYNAMIC, operator: 'EXISTS' },
                  },
                ],
              },
            },
          },
        }),
      ),
    ).toHaveLength(1);
  });

  it('is not a node’s that reads two of the interview, one from the other', () => {
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: {
            dynamicAttributes: {
              [DYNAMIC]: reading(interviewValue(WAVE), 'datetime'),
            },
          },
          interview: {
            functions: { [FUNCTION]: { function: 'today' } },
            dynamicAttributes: {
              [WAVE]: reading(interviewValue(SECOND), 'datetime', 'Wave'),
              [SECOND]: reading(functionName(FUNCTION), 'datetime', 'Second'),
            },
          },
        }),
      ),
    ).toEqual([]);
  });
});

describe('findDynamicAttributeProblems', () => {
  /**
   * Each owner with a dynamic attribute whose condition has one bad rule and
   * whose function has one bad parameter, and another whose value is unknown.
   */
  const broken = (functionId: string, conditionId: string) => ({
    functions: {
      [functionId]: {
        function: 'add',
        values: [{ number: 1 }, { value: interviewValue(testId('gone')) }],
      },
    },
    conditions: {
      [conditionId]: {
        rules: [
          {
            type: 'interview',
            id: testId(`bad rule ${conditionId}`),
            options: { attribute: testId('gone'), operator: 'EXISTS' },
          },
        ],
      },
    },
    dynamicAttributes: {
      [DYNAMIC]: {
        name: 'Derived',
        type: 'number',
        value: {
          cases: [
            {
              conditionId,
              when: 'met',
              value: { value: functionName(functionId) },
            },
          ],
        },
      },
      [OTHER_OWNER]: {
        name: 'Other',
        type: 'number',
        value: { value: interviewValue(testId('gone')) },
      },
    },
  });

  it.each(['node', 'edge', 'ego', 'interview'] as const)(
    'gives one problem for one bad rule and one for one bad parameter, with paths from the owner: %s',
    (owner) => {
      const { codebook } = protocolWithDefinitions(
        optionsFor(owner, broken(FUNCTION, CONDITION)),
      );
      const problems = findDynamicAttributeProblems(
        // The fixture is typed by its literals, which the schema has not read.
        codebook as Parameters<typeof findDynamicAttributeProblems>[0],
        OWNERS[owner],
        DYNAMIC,
      );
      expect(problems.map(({ path, code }) => ({ path, code }))).toEqual([
        {
          path: ['conditions', CONDITION, 'rules', 0, 'options', 'attribute'],
          code: 'ruleInvalid',
        },
        {
          path: ['functions', FUNCTION, 'values', 1, 'value'],
          code: 'functionInvalid',
        },
      ]);
    },
  );

  it('names what is wrong by a code', () => {
    const codeOf = (definition: Definition, owner: Definition = {}) => {
      const { codebook } = protocolWithDefinitions({
        person: {
          label: localized('Someone'),
          variables: {
            ...PERSON_VARIABLES,
            secret: { name: 'Secret', type: 'text', encrypted: true },
          },
          ...owner,
          dynamicAttributes: { [DYNAMIC]: definition },
        },
      });
      return findDynamicAttributeProblems(
        codebook as Parameters<typeof findDynamicAttributeProblems>[0],
        OWNERS.node,
        DYNAMIC,
      ).map(({ code }) => code);
    };
    expect(codeOf(reading(attribute('node', 'name')))).toEqual([]);
    expect(codeOf(reading(''))).toEqual(['valueMissing']);
    expect(codeOf(reading(attribute('node', 'gone')))).toEqual([
      'valueUnknown',
    ]);
    expect(codeOf(reading(attribute('ego', 'egoName')))).toEqual([
      'valueOutOfScope',
    ]);
    expect(codeOf(reading(attribute('node', 'age')))).toEqual(['valueType']);
    expect(
      codeOf(reading(dynamicValueNameFor({ kind: 'label', role: 'node' }))),
    ).toEqual(['valueIsLabel']);
    expect(codeOf(reading(dynamic('node', DYNAMIC)))).toEqual(['cycle']);
    expect(
      codeOf(reading(functionName(FUNCTION)), {
        functions: {
          [FUNCTION]: {
            function: 'findAttribute',
            about: 'node',
            search: { value: attribute('node', 'secret') },
          },
        },
      }),
    ).toEqual(['encryptedControl']);
  });
});

describe('the options of a dynamic attribute', () => {
  const FRIEND = testId('option friend');
  const PAL = testId('option pal');
  const group = (second: string) => ({
    conditions: {
      [CONDITION]: {
        rules: [
          {
            type: 'interview',
            id: testId('wave rule'),
            options: { attribute: WAVE, operator: 'EXISTS' },
          },
        ],
      },
    },
    dynamicAttributes: {
      [DYNAMIC]: {
        name: 'Group',
        type: 'categorical',
        options: [
          { id: FRIEND, value: 'friend', label: localized('Friend') },
          { id: PAL, value: 'pal', label: localized(second) },
        ],
        value: {
          cases: [
            { conditionId: CONDITION, when: 'met', value: { option: FRIEND } },
          ],
        },
      },
    },
  });
  const wave = {
    functions: { [FUNCTION]: { function: 'today' } },
    dynamicAttributes: {
      [WAVE]: reading(functionName(FUNCTION), 'datetime', 'Wave'),
    },
  };
  const protocolOf = (owner: OwnerKind, second: string) => {
    const definition = group(second);
    return ProtocolSchemaV9.parse(
      protocolWithDefinitions({
        ...optionsFor(owner, definition),
        interview: {
          ...wave,
          ...(owner === 'interview' && definition),
          dynamicAttributes: {
            ...wave.dynamicAttributes,
            ...(owner === 'interview' && definition.dynamicAttributes),
          },
        },
      }),
    );
  };

  it.each(['node', 'edge', 'ego', 'interview'] as const)(
    'cannot have one label twice in one language: %s',
    (owner) => {
      expect(findLabelCollisions(protocolOf(owner, 'Pal'))).toEqual([]);
      const labelAt = (index: number) =>
        `${OWNER_PATHS[owner]}.dynamicAttributes.${DYNAMIC}.options.${index}.label`;
      expect(
        findLabelCollisions(protocolOf(owner, 'Friend')).map((collision) => ({
          kind: collision.kind,
          subject: 'subject' in collision ? collision.subject : undefined,
          paths: collision.paths.map((path) => path.join('.')),
        })),
      ).toEqual([
        {
          kind: 'option',
          subject: OWNERS[owner],
          paths: [labelAt(0), labelAt(1)],
        },
      ]);
    },
  );

  it('can choose the version of a prompt, and only by an option that exists', () => {
    const choosing = (optionId: string) => {
      const [stage] = createBaseProtocol().stages;
      const definition = group('Pal');
      return problemsOf(
        protocolWithDefinitions({
          interview: {
            ...wave,
            ...definition,
            dynamicAttributes: {
              ...wave.dynamicAttributes,
              ...definition.dynamicAttributes,
            },
          },
          stages: [
            {
              ...stage,
              prompts: [
                {
                  id: testId('prompt'),
                  text: localized(
                    `{${interviewValue(DYNAMIC)}, select, missing {Who?} ${optionCaseKey(optionId)} {Which friend?} other {Who else?}}`,
                  ),
                },
              ],
            },
          ],
        }),
      ).map(({ path }) => path);
    };
    expect(choosing(FRIEND)).toEqual([]);
    expect(choosing(testId('option gone'))).toEqual([
      'stages.0.prompts.0.text.en',
    ]);
  });
});
