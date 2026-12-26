import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook, Functions } from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';

import { enIntl, readMessage } from '../../testing/i18n.ts';
import type { FunctionRuleSource } from '../dynamicText/editorEnvironment.ts';
import { functionRowValue } from '../dynamicText/entityGroups.ts';
import { namingFor } from '../dynamicText/valueNaming.ts';
import {
  orderedEntries,
  sortRuleGroups,
  sortRuleKey,
  sortRulesIssue,
  type SortSubjectChoice,
  storedSortRule,
  unofferedSortOptions,
  withFunctions,
} from '../sortRules.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = testVariableId('name');
const CLOSENESS = testVariableId('closeness');
const NICKNAME = testId('dynamic/nickname');
const SECRET = testId('dynamic/secret');
const DEGREE = testId('function/degree');
const LETTERS = testId('function/letters');

const DEGREE_KEY = functionRowValue('numberOfEdges', 'node');

const subject = (
  id: string,
  label: string,
  attributes: SortSubjectChoice['attributes'],
): SortSubjectChoice => ({
  nodeType: {
    id,
    label,
    color: 'node-color-seq-1',
    shape: 'circle',
  },
  attributes,
});

const PERSON_CHOICE = subject(PERSON, 'Person', [
  { id: NAME, label: 'Name', type: 'text' },
  {
    id: CLOSENESS,
    label: 'Closeness',
    type: 'ordinal',
    values: [
      { value: 1, label: 'Near' },
      { value: 2, label: 'Far' },
    ],
  },
  { id: NICKNAME, label: 'Nickname', type: 'text', dynamic: true },
  {
    id: SECRET,
    label: 'Secret',
    type: 'text',
    dynamic: true,
    readsEncrypted: true,
  },
]);
const PLACE_CHOICE = subject(PLACE, 'Place', [
  { id: NAME, label: 'Address', type: 'text' },
]);

const FUNCTIONS: Functions = {
  [DEGREE]: { function: 'numberOfEdges', about: 'node' },
  [LETTERS]: {
    function: 'firstLetters',
    from: { value: attributeName('node', NAME) },
    count: { number: 2 },
  },
};

const CODEBOOK: Codebook = {};
const source: FunctionRuleSource = {
  naming: namingFor(enIntl, {
    context: { roles: new Set(['node']), variablesFor: () => ({}) },
  }),
  choices: [],
  entities: [{ role: 'node', entity: 'node', type: PERSON }],
  codebook: CODEBOOK,
  functions: FUNCTIONS,
};

const groupsOf = (options: Partial<Parameters<typeof sortRuleGroups>[0]>) =>
  sortRuleGroups({
    site: 'nodes',
    subjects: [PERSON_CHOICE, PLACE_CHOICE],
    source,
    typed: true,
    nodeTypeRuleExists: false,
    intl: enIntl,
    ...options,
  });

const outline = (groups: ReturnType<typeof groupsOf>) =>
  groups.map(({ entity, label, options }) => [
    entity?.label,
    label,
    options.map((option) => option.label),
  ]);

describe('the groups of the “Sort by” list', () => {
  it('are what nodes of every type have, the attributes of each node type, dynamic ones included, then the functions', () => {
    const groups = outline(groupsOf({}));
    const functions = groups.at(-1);
    const others = groups.slice(0, -1);
    expect(functions?.slice(0, 2)).toEqual([undefined, 'Functions']);
    expect(functions?.[2]).not.toContain('Existing order');
    expect(functions?.[2]).not.toContain('Node number');
    expect(others).toEqual([
      [
        'All node types',
        'Attributes',
        ['Node type', 'Existing order', 'Node number'],
      ],
      ['Person', 'Attributes', ['Name', 'Closeness', 'Nickname', 'Secret']],
      ['Place', 'Attributes', ['Address']],
    ]);
  });

  it('offer the rows of a data file no value that it does not contain, and describe Existing order as the order of the rows', () => {
    const groups = groupsOf({
      site: 'dataFile',
      typed: false,
      subjects: [PLACE_CHOICE],
    });
    expect(outline(groups)).toEqual([
      [
        'All node types',
        'Attributes',
        ['Node type', 'Existing order', 'Node number'],
      ],
      ['Place', 'Attributes', ['Address']],
    ]);
    expect(
      groups[0]?.options.map(({ label, unusable }) => [
        label,
        unusable?.reason,
      ]),
    ).toEqual([
      ['Node type', 'A data file does not contain this value.'],
      ['Existing order', undefined],
      ['Node number', 'A data file does not contain this value.'],
    ]);
    expect(groups[0]?.options[1]?.description).toBe(
      'The order of the rows in the data file.',
    );
    // The rules of a roster do not name a node type.
    expect(groups[1]?.options[0]).toMatchObject({
      key: NAME,
      rule: { property: NAME },
    });
  });

  it('have a function that is no longer offered at the end, never above the attributes', () => {
    const deleted = {
      key: 'deleted',
      label: 'Deleted function',
      isFunction: true,
      rule: {},
    } as const;
    const groups = groupsOf({});
    const added = withFunctions(groups, [deleted], enIntl);
    expect(added.slice(0, -1)).toEqual(groups.slice(0, -1));
    expect(added.at(-1)?.options).toEqual([
      ...(groups.at(-1)?.options ?? []),
      deleted,
    ]);
    expect(
      outline([...withFunctions(groups.slice(0, 1), [deleted], enIntl)]),
    ).toEqual([
      [
        'All node types',
        'Attributes',
        ['Node type', 'Existing order', 'Node number'],
      ],
      [undefined, 'Functions', ['Deleted function']],
    ]);
  });

  it('offer the node type to a stage of one type only for a rule that it already has', () => {
    const labels = (nodeTypeRuleExists: boolean) =>
      groupsOf({ subjects: [PERSON_CHOICE], nodeTypeRuleExists }).flatMap(
        ({ options }) => options.map(({ label }) => label),
      );
    expect(labels(false)).not.toContain('Node type');
    expect(labels(true)).toContain('Node type');
  });

  it('refuse a dynamic attribute that reads an encrypted answer, and no other', () => {
    const unusable = groupsOf({})
      .flatMap(({ options }) => options)
      .filter((option) => option.unusable !== undefined);
    expect(unusable.map(({ label }) => label)).toEqual(['Secret']);
    expect(unusable[0]?.unusable?.reason).toBe(
      'This value uses an encrypted answer, so it cannot be used to sort.',
    );
  });
});

describe('what a rule sorts by', () => {
  it('is the same choice for every use of a function', () => {
    expect(sortRuleKey({ function: DEGREE }, true, FUNCTIONS)).toBe(DEGREE_KEY);
    // One that is still being completed is in the rule, not in the stage.
    const draft = {
      function: LETTERS,
      uses: {
        [LETTERS]: { function: 'firstLetters', role: 'node', parameters: {} },
      },
    };
    expect(sortRuleKey(draft, true, {})).toBe(
      functionRowValue('firstLetters', 'node'),
    );
  });

  it('is the contextual attribute, whatever the rule stores with it', () => {
    expect(
      sortRuleKey({ contextual: 'nodeNumber', direction: 'asc' }, true, {}),
    ).toBe('nodeNumber');
    expect(sortRuleKey({ contextual: 'gone' }, true, {})).toBeUndefined();
  });

  it('is the attribute with its node type, only where rules name one', () => {
    const rule = { type: PERSON, property: NAME };
    expect(sortRuleKey(rule, true, {})).toBe(JSON.stringify([PERSON, NAME]));
    expect(sortRuleKey(rule, false, {})).toBe(NAME);
    expect(sortRuleKey({ property: NAME }, true, {})).toBeUndefined();
    expect(sortRuleKey({}, false, {})).toBeUndefined();
  });

  it('stays shown, as deleted, once the stage no longer has the function or the codebook the attribute', () => {
    const unoffered = unofferedSortOptions({
      rules: [
        { contextual: 'existingOrder' },
        { function: testId('function/gone') },
        { type: PERSON, property: 'gone' },
        { type: PERSON, property: NAME },
      ],
      offered: groupsOf({}).flatMap(({ options }) => options),
      typed: true,
      functions: FUNCTIONS,
      intl: enIntl,
    });
    expect(
      unoffered.map(({ label, unusable }) => [label, unusable?.reason]),
    ).toEqual([
      [
        'Deleted function',
        'The function that this rule sorts by is no longer in the protocol. Choose another one or delete the rule.',
      ],
      [
        'gone',
        'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.',
      ],
    ]);
  });
});

describe('a function that a rule sorts by and that is no longer offered', () => {
  // As First letters is on a list of node types that have no Text attribute.
  it('has its own name, and is not said to be deleted', () => {
    const [option, ...others] = unofferedSortOptions({
      rules: [
        {
          function: LETTERS,
          uses: {
            [LETTERS]: {
              function: 'firstLetters',
              role: 'node',
              parameters: {},
            },
          },
        },
      ],
      offered: groupsOf({}).flatMap(({ options }) => options),
      typed: true,
      functions: {},
      intl: enIntl,
    });
    expect(others).toEqual([]);
    expect(option).toMatchObject({
      key: functionRowValue('firstLetters', 'node'),
      label: 'First letters (text, how many)',
      isFunction: true,
    });
    expect(option).not.toHaveProperty('unusable');
  });
});

describe('the refusal of a list of sort rules', () => {
  const refuses = (
    rules: readonly unknown[],
    refusalOf: (rule: unknown) => string | undefined = () => undefined,
  ) => {
    const issue = sortRulesIssue(true, {
      functions: () => FUNCTIONS,
      refusalOf,
    })(rules);
    return issue === undefined ? undefined : readMessage(issue);
  };
  const INCOMPLETE =
    'Choose what to sort by, and a direction, for every sort rule.';

  it('accepts a complete rule of each shape', () => {
    expect(
      refuses([
        { function: DEGREE, direction: 'asc' },
        { contextual: 'existingOrder', direction: 'desc' },
        { type: PERSON, property: NAME, direction: 'desc' },
        { type: PERSON, property: CLOSENESS, order: [2, 1] },
        { contextual: 'nodeType', order: [PERSON, PLACE] },
      ]),
    ).toBeUndefined();
  });

  it.each([
    ['nothing to sort by', { direction: 'asc' }],
    ['a function without a direction', { function: DEGREE }],
    [
      'a contextual attribute without a direction',
      { contextual: 'nodeNumber' },
    ],
  ])('refuses %s', (_name, rule) => {
    expect(refuses([rule])).toBe(INCOMPLETE);
  });

  it('refuses a function that is not complete', () => {
    expect(
      refuses([
        {
          function: LETTERS,
          direction: 'asc',
          uses: {
            [LETTERS]: {
              function: 'firstLetters',
              role: 'node',
              parameters: {},
            },
          },
        },
      ]),
    ).toBe('Complete the function in every sort rule.');
  });

  it('refuses a complete rule that cannot be sorted by', () => {
    expect(
      refuses([{ function: LETTERS, direction: 'asc' }], () => 'Refused.'),
    ).toBe('Refused.');
  });
});

describe('the order of a rule’s entries', () => {
  it('lists the entries that the rule names first, then the rest, and drops the unknown', () => {
    const entries = [
      { value: 1, label: 'One' },
      { value: 2, label: 'Two' },
      { value: 3, label: 'Three' },
    ];
    expect(
      orderedEntries([3, 'gone', 1], entries).map(({ label }) => label),
    ).toEqual(['Three', 'One', 'Two']);
  });
});

describe('a rule as the protocol stores it', () => {
  it('has only the keys of its own shape', () => {
    const stored = storedSortRule({
      id: 'rule',
      function: DEGREE,
      direction: 'asc',
      type: undefined,
      property: undefined,
      order: undefined,
      uses: undefined,
    });
    expect(Object.keys(stored)).toEqual(['id', 'function', 'direction']);
    expect(
      storedSortRule({
        id: 'rule',
        contextual: 'nodeType',
        order: [PERSON, PLACE],
        direction: undefined,
        property: undefined,
      }),
    ).toStrictEqual({
      id: 'rule',
      contextual: 'nodeType',
      order: [PERSON, PLACE],
    });
  });
});
