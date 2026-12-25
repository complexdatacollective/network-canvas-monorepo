import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type Codebook,
  type Condition,
  DEFAULT_NODE_LABEL,
  dynamicValueNameFor,
  type LocalizedString,
  optionCaseKey,
  type ValuesCodebook,
  type ValuesOwner,
  type Variable,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '@codaco/protocol-validation/testing';

import { buildConnectivityIndex } from '../connectivity.ts';
import {
  attributesLabelMayShow,
  evaluateNodeLabel,
  labelConditionsMet,
  labelPlan,
} from '../label.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import { createValueCache } from '../valueCache.ts';
import {
  COUNT,
  countingOwner,
  formattersIn,
  SIZE,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const NAME = testVariableId('name');
const LABEL = testVariableId('label');
const ALIAS = testVariableId('alias');
const AGE = testVariableId('age');
const CLOSENESS = testVariableId('closeness');

const CLOSE = testId('option close');
const DISTANT = testId('option distant');

const VARIABLES = {
  [ALIAS]: { name: 'alias', type: 'text' },
  [LABEL]: { name: 'label', type: 'text' },
  [NAME]: { name: 'person_name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
  [CLOSENESS]: {
    name: 'closeness',
    type: 'ordinal',
    options: [
      { id: CLOSE, label: { en: 'Close' }, value: 1 },
      { id: DISTANT, label: { en: 'Distant' }, value: 0 },
    ],
  },
} as Record<string, Variable>;

const node = {
  alias: attributeName('node', ALIAS),
  age: attributeName('node', AGE),
  closeness: attributeName('node', CLOSENESS),
};

/** Network Canvas's wording of the starting Label, in English and French. */
const STARTING_WORDING = {
  en: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Node {number}}}}}',
  fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nœud {number}}}}}',
};

/**
 * A node type with the starting Label (in English, unless `wording` gives
 * it in other languages too), and anything else in `extra`.
 */
const personType = (
  extra: Record<string, unknown> = {},
  wording: Readonly<Record<string, string>> = { en: STARTING_WORDING.en },
) => ({
  ...withDefaultNodeLabel(
    {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: VARIABLES,
    },
    wording,
  ),
  ...extra,
});

/** A node type whose Label is its own text, `label`. */
const customType = (label: LocalizedString, extra = {}) =>
  personType({ label, ...extra });

const codebookWith = (definition: Record<string, unknown>) =>
  ({ node: { [PERSON]: definition } }) as unknown as Codebook;

const nodes = [
  { _uid: 'a', type: PERSON, attributes: {} },
  { _uid: 'b', type: PERSON, attributes: {} },
];

const labelOf = (
  attributes: Record<string, unknown>,
  definition: Record<string, unknown> = personType(),
  extra: Partial<Parameters<typeof evaluateNodeLabel>[0]> = {},
) =>
  evaluateNodeLabel({
    node: { _uid: 'b', type: PERSON, attributes },
    codebook: codebookWith(definition),
    locale: 'en',
    formatters: formattersIn(),
    networkIndex: createNetworkIndex(nodes),
    ...extra,
  });

/** The starting Label of a node, in English and French, read in `locale`. */
const startingLabelIn = (
  locale: string,
  attributes: Record<string, unknown> = {},
) =>
  labelOf(attributes, personType({}, STARTING_WORDING), {
    locale,
    formatters: formattersIn(locale),
  }).text;

describe('evaluateNodeLabel, with the starting Label', () => {
  it('shows a name, then a label, then the node’s number', () => {
    expect(labelOf({ [NAME]: 'Ada', [LABEL]: 'A' }).text).toBe('Ada');
    expect(labelOf({ [LABEL]: 'The lab' }).text).toBe('The lab');
    expect(labelOf({ [ALIAS]: 'Ace' }).text).toBe('Node 2');
  });

  describe('finds a name in any text attribute whose name contains "name", ignoring case', () => {
    const FOUND = testVariableId('found');
    /** The starting Label of a node whose only attribute is `variable`, answered "Li". */
    const labelWith = (variable: Variable) =>
      labelOf(
        { [FOUND]: 'Li' },
        personType({ variables: { [FOUND]: variable } }),
      ).text;

    it.each([
      'name',
      'Name',
      'NAME',
      'last_name',
      'first_name',
      'Last Name',
      'full name',
      'fullName',
      'surname',
      'Nickname',
      'person_name',
    ])('finds a text attribute called "%s"', (name) => {
      expect(labelWith({ name, type: 'text' })).toBe('Li');
    });

    it.each(['Nombre', 'naming', 'nom', 'n_a_m_e', 'Ｎａｍｅ'])(
      'does not find a text attribute called "%s"',
      (name) => {
        expect(labelWith({ name, type: 'text' })).toBe('Node 2');
      },
    );

    it('does not find an attribute that is not text, whatever its name', () => {
      expect(
        labelOf(
          { [FOUND]: 3 },
          personType({
            variables: { [FOUND]: { name: 'name_count', type: 'number' } },
          }),
        ).text,
      ).toBe('Node 2');
    });

    it('shows one attribute: "name" itself first, then the first answered in codebook order', () => {
      const FIRST = testVariableId('first_name');
      const LAST = testVariableId('last_name');
      const EXACT = testVariableId('exact name');
      const variables = {
        [FIRST]: { name: 'first_name', type: 'text' },
        [LAST]: { name: 'last_name', type: 'text' },
        [EXACT]: { name: 'Name', type: 'text' },
      } as Record<string, Variable>;
      const definition = personType({ variables });
      expect(
        labelOf({ [FIRST]: 'Wei', [LAST]: 'Li', [EXACT]: 'Wei Li' }, definition)
          .text,
      ).toBe('Wei Li');
      expect(labelOf({ [FIRST]: 'Wei', [LAST]: 'Li' }, definition).text).toBe(
        'Wei',
      );
      expect(labelOf({ [LAST]: 'Li' }, definition).text).toBe('Li');
    });
  });

  it('is shown in the interview language', () => {
    expect(startingLabelIn('fr')).toBe('Nœud 2');
    expect(startingLabelIn('fr', { [NAME]: 'Ada' })).toBe('Ada');
  });

  it('numbers a roster item that is not added yet by the number it is given', () => {
    expect(
      evaluateNodeLabel({
        node: { type: PERSON, attributes: {} },
        codebook: codebookWith(personType()),
        locale: 'en',
        formatters: formattersIn(),
        nodeNumber: 5,
      }).text,
    ).toBe('Node 5');
  });

  it('shows only a name or a label for a node with no Node number', () => {
    const outsideTheNetwork = (attributes: Record<string, unknown>) =>
      evaluateNodeLabel({
        node: { type: PERSON, attributes },
        codebook: codebookWith(personType()),
        locale: 'en',
        formatters: formattersIn(),
      }).text;
    expect(outsideTheNetwork({ [NAME]: 'Ada' })).toBe('Ada');
    expect(outsideTheNetwork({ [LABEL]: 'The lab' })).toBe('The lab');
    expect(outsideTheNetwork({ [ALIAS]: 'Ace' })).toBe('');
  });

  it('shows an encrypted name as the encrypted wording until it is decrypted', () => {
    const locked = labelOf({ [NAME]: [1, 2, 3] }, personType(), {
      readAttribute: (_role, variableId) =>
        variableId === NAME
          ? { kind: 'encrypted' }
          : { kind: 'value', value: undefined },
    });
    expect(locked).toEqual({
      text: 'Encrypted',
      showsEncrypted: true,
      waitingFor: [NAME],
    });
    const open = labelOf({ [NAME]: [1, 2, 3] }, personType(), {
      readAttribute: (_role, variableId) =>
        variableId === NAME
          ? { kind: 'encrypted', plaintext: 'Ada' }
          : { kind: 'value', value: undefined },
    });
    expect(open).toEqual({ text: 'Ada', showsEncrypted: true, waitingFor: [] });
  });

  it('does not show an encrypted attribute that was never answered', () => {
    expect(
      labelOf({}, personType(), {
        readAttribute: () => ({ kind: 'encrypted' }),
      }),
    ).toEqual({ text: 'Node 2', showsEncrypted: false, waitingFor: [] });
  });

  it('shows nothing for a node of a type without a Label', () => {
    const { label: _label, ...withoutLabel } = personType();
    expect(
      evaluateNodeLabel({
        node: { type: PERSON, attributes: { [NAME]: 'Ada' } },
        codebook: codebookWith(withoutLabel),
        locale: 'en',
        formatters: formattersIn(),
        nodeNumber: 5,
      }).text,
    ).toBe('');
  });
});

describe('evaluateNodeLabel, with a researcher’s Label', () => {
  const HAS_ALIAS = testId('condition has an alias');
  const HAS_NUMBER_TWO = testId('condition node number is two');
  const NUMBER = testId('function node number');
  const conditions = {
    [HAS_ALIAS]: {
      about: 'node',
      rules: [
        {
          type: 'node',
          id: testId('rule has an alias'),
          options: { type: PERSON, attribute: ALIAS, operator: 'EXISTS' },
        },
      ],
    },
    [HAS_NUMBER_TWO]: {
      about: 'node',
      rules: [
        {
          type: 'function',
          id: testId('rule node number is two'),
          options: { function: NUMBER, operator: 'EXACTLY', value: 2 },
        },
      ],
    },
  };
  const functions = { [NUMBER]: { function: 'nodeNumber', about: 'node' } };

  it('chooses its words by If…, else if… and otherwise', () => {
    const definition = customType(
      {
        en: `{${conditionName(HAS_NUMBER_TWO)}, select, true {Second} other {{${conditionName(HAS_ALIAS)}, select, true {*{${node.alias}}*} other {Someone}}}}`,
      },
      { conditions, functions },
    );
    // Node b is the second node in the network, and node a the first.
    const first = (attributes: Record<string, unknown>) => ({
      node: { _uid: 'a', type: PERSON, attributes },
    });
    expect(labelOf({ [ALIAS]: 'Ace' }, definition).text).toBe('Second');
    expect(labelOf({}, definition, first({ [ALIAS]: 'Ace' })).text).toBe('Ace');
    expect(labelOf({}, definition, first({})).text).toBe('Someone');
  });

  it('chooses its words by If not…', () => {
    const definition = customType(
      {
        en: `{${conditionName(HAS_ALIAS)}, select, false {Nameless} other {{${node.alias}}}}`,
      },
      { conditions },
    );
    expect(labelOf({}, definition).text).toBe('Nameless');
    expect(labelOf({ [ALIAS]: 'Ace' }, definition).text).toBe('Ace');
  });

  it('chooses its words by Each answer', () => {
    const definition = customType({
      en: `{${node.closeness}, select, ${optionCaseKey(CLOSE)} {Friend 💛} missing {Unknown} other {Acquaintance}}`,
    });
    expect(labelOf({ [CLOSENESS]: 1 }, definition).text).toBe('Friend 💛');
    expect(labelOf({ [CLOSENESS]: 0 }, definition).text).toBe('Acquaintance');
    expect(labelOf({}, definition).text).toBe('Unknown');
  });

  it('chooses its words by Singular or plural, of a number attribute and of Node number', () => {
    const definition = customType(
      {
        en: `{${node.age}, select, missing {} other {{${node.age}, plural, one {# year} other {# years}}}} · {${functionName(NUMBER)}, plural, one {first} other {number #}}`,
      },
      { functions },
    );
    expect(labelOf({ [AGE]: 1 }, definition).text).toBe('1 year · number 2');
    expect(labelOf({ [AGE]: 30 }, definition, { nodeNumber: 1 }).text).toBe(
      '30 years · first',
    );
  });

  it('follows the logic of each language’s own text', () => {
    const definition = customType(
      {
        en: `{${node.alias}}`,
        fr: `{${conditionName(HAS_ALIAS)}, select, true {« {${node.alias}} »} other {Inconnu}}`,
      },
      { conditions },
    );
    const inFrench = (attributes: Record<string, unknown>) =>
      labelOf(attributes, definition, {
        locale: 'fr',
        formatters: formattersIn('fr'),
      }).text;
    expect(inFrench({ [ALIAS]: 'Ace' })).toBe('« Ace »');
    expect(inFrench({})).toBe('Inconnu');
    expect(labelOf({}, definition).text).toBe('');
  });

  it('shows nothing where the Label comes out blank', () => {
    const definition = customType({ en: `{${node.alias}}` });
    expect(labelOf({}, definition)).toEqual({
      text: '',
      showsEncrypted: false,
      waitingFor: [],
    });
    expect(labelOf({ [ALIAS]: '  Ace \n  High ' }, definition).text).toBe(
      'Ace High',
    );
  });

  it('waits for an encrypted answer only where the words it chooses show it', () => {
    const definition = customType(
      {
        en: `{${conditionName(HAS_ALIAS)}, select, true {{${node.alias}}} other {{${functionName(NUMBER)}}}}`,
      },
      { conditions, functions },
    );
    const encryptedAlias = (_role: 'node', variableId: string) =>
      variableId === ALIAS
        ? ({ kind: 'encrypted' } as const)
        : ({ kind: 'value', value: undefined } as const);
    expect(
      labelOf({ [ALIAS]: [1, 2] }, definition, {
        readAttribute: encryptedAlias,
      }),
    ).toEqual({
      text: 'Encrypted',
      showsEncrypted: true,
      waitingFor: [ALIAS],
    });
    const byNumber = customType(
      {
        en: `{${conditionName(HAS_ALIAS)}, select, true {{${functionName(NUMBER)}}} other {?}}`,
      },
      { conditions, functions },
    );
    expect(
      labelOf({ [ALIAS]: [1, 2] }, byNumber, { readAttribute: encryptedAlias }),
    ).toEqual({ text: '2', showsEncrypted: false, waitingFor: [] });
  });

  it('shows the dynamic attributes of its node type and of the interview, and nothing of one that reads itself', () => {
    const SHORT = testId('dynamic short');
    const LOOP = testId('dynamic loop');
    const LETTERS = testId('function letters');
    const definition = customType(
      {
        en: `**{${dynamicAttributeName('node', SHORT)}}**{${dynamicAttributeName('node', LOOP)}} of {${interviewDynamicAttributeName(SIZE)}}`,
      },
      {
        functions: {
          [LETTERS]: {
            function: 'firstLetters',
            from: { value: node.alias },
            count: { number: 2 },
          },
        },
        dynamicAttributes: {
          [SHORT]: {
            name: 'short',
            type: 'text',
            value: { value: functionName(LETTERS) },
          },
          [LOOP]: {
            name: 'loop',
            type: 'text',
            value: { value: dynamicAttributeName('node', LOOP) },
          },
        },
      },
    );
    const codebook = {
      ...codebookWith(definition),
      interview: countingOwner(PERSON),
    } as Codebook;
    expect(labelOf({ [ALIAS]: 'Ace' }, definition, { codebook }).text).toBe(
      'Ac of 2',
    );
  });

  it('works out a value of the interview once for all the Labels that share a cache', () => {
    const definition = customType({
      en: `{${interviewDynamicAttributeName(SIZE)}}`,
    });
    const codebook: ValuesCodebook = {
      ...codebookWith(definition),
      interview: countingOwner(PERSON),
    };
    const index = createNetworkIndex(nodes);
    const countOf = vi.fn(index.countOf);
    const shared = {
      codebook,
      networkIndex: { ...index, countOf },
      values: createValueCache(),
    };
    expect(labelOf({}, definition, shared).text).toBe('2');
    expect(labelOf({}, definition, shared).text).toBe('2');
    expect(countOf).toHaveBeenCalledTimes(1);
  });

  it('shows today’s date as it is given', () => {
    const TODAY = testId('function today');
    const definition = customType(
      { en: `{${functionName(TODAY)}}` },
      { functions: { [TODAY]: { function: 'today' } } },
    );
    expect(labelOf({}, definition, { today: '2025-01-02' }).text).toBe(
      'January 2, 2025',
    );
  });

  it('shows no Label inside a Label', () => {
    const nodeLabel = dynamicValueNameFor({ kind: 'label', role: 'node' });
    const definition = customType({ en: `[{${nodeLabel}}|{${node.alias}}]` });
    expect(labelOf({ [ALIAS]: 'Ace' }, definition).text).toBe('[|Ace]');
  });
});

describe('labelPlan', () => {
  /** The plan of the Label of `definition`, in a codebook with `others`. */
  const planOf = (
    definition: ValuesOwner,
    others: Omit<ValuesCodebook, 'node'> = {},
  ) => labelPlan({ node: { [PERSON]: definition }, ...others }, PERSON);

  it('says what the starting Label reads', () => {
    expect(planOf(personType())).toEqual({
      conditions: Object.keys(DEFAULT_NODE_LABEL.conditions),
      countedTypes: [],
      countedEdgeTypes: [],
      readsEdges: false,
      // Through Node number.
      readsNodeOrder: true,
    });
  });

  it('says what a Label reads through its functions and dynamic attributes', () => {
    const LETTERS = testId('letters');
    const SHORT = testId('dynamic short');
    expect(
      planOf(
        customType(
          { en: 'Someone', fr: `{${dynamicAttributeName('node', SHORT)}}` },
          {
            dynamicAttributes: {
              [SHORT]: {
                name: 'short',
                type: 'text',
                value: { value: functionName(LETTERS) },
              },
            },
            conditions: {},
            functions: {
              [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
              [LETTERS]: {
                function: 'firstLetters',
                from: { value: node.alias },
                count: { value: functionName(COUNT) },
              },
            },
          },
        ),
      ),
    ).toEqual({
      conditions: [],
      countedTypes: [PERSON],
      countedEdgeTypes: [],
      readsEdges: false,
      readsNodeOrder: false,
    });
  });

  it('counts the types that a dynamic attribute of the interview counts, and lists only the node type’s own conditions', () => {
    const LARGE = testId('condition large');
    const IS_LARGE = testId('dynamic is large');
    const definition = customType({
      en: `{${interviewDynamicAttributeName(IS_LARGE)}}`,
    });
    expect(
      planOf(definition, {
        interview: {
          functions: countingOwner(PLACE).functions,
          conditions: {
            [LARGE]: {
              rules: [
                {
                  type: 'function',
                  id: testId('rule large'),
                  options: {
                    function: COUNT,
                    operator: 'GREATER_THAN',
                    value: 3,
                  },
                },
              ],
            },
          },
          dynamicAttributes: {
            [IS_LARGE]: {
              name: 'is large',
              type: 'boolean',
              conditionId: LARGE,
            },
          },
        },
      }),
    ).toEqual({
      conditions: [],
      countedTypes: [PLACE],
      countedEdgeTypes: [],
      readsEdges: false,
      readsNodeOrder: false,
    });
  });

  it('follows a rule about a dynamic attribute of the node type and of an edge type', () => {
    const CHOSEN = testId('condition chosen');
    const planWithRule = (rule: Condition['rules'][number]) =>
      planOf(
        customType(
          {
            en: `{${conditionName(CHOSEN)}, select, true {One} other {Other}}`,
          },
          {
            ...countingOwner(PLACE),
            conditions: { [CHOSEN]: { about: 'node', rules: [rule] } },
          },
        ),
        { edge: { [KNOWS]: countingOwner(PLACE) } },
      );
    const options = {
      attribute: asEntityAttributeReference(SIZE),
      operator: 'GREATER_THAN',
      value: 3,
    } as const;
    expect(
      planWithRule({
        type: 'node',
        id: testId('rule node'),
        options: { ...options, type: PERSON },
      }),
    ).toEqual({
      conditions: [CHOSEN],
      countedTypes: [PLACE],
      countedEdgeTypes: [],
      readsEdges: false,
      readsNodeOrder: false,
    });
    expect(
      planWithRule({
        type: 'edge',
        id: testId('rule edge'),
        options: { ...options, type: KNOWS },
      }),
    ).toEqual({
      conditions: [CHOSEN],
      countedTypes: [PLACE],
      countedEdgeTypes: [],
      readsEdges: true,
      readsNodeOrder: false,
    });
  });

  it('names each edge type whose edges a Label counts, and every type as undefined', () => {
    const KNOWN = testId('function people known');
    const ALL = testId('function all edges');
    const NEXT = testId('function one more than all edges');
    const KNOWN_ATTRIBUTE = testId('dynamic known');
    expect(
      planOf(
        customType(
          {
            en: `{${dynamicAttributeName('node', KNOWN_ATTRIBUTE)}} {${functionName(KNOWN)}} {${functionName(NEXT)}}`,
          },
          {
            conditions: {},
            functions: {
              [KNOWN]: {
                function: 'numberOfEdges',
                about: 'node',
                edgeType: KNOWS,
              },
              [ALL]: { function: 'numberOfEdges', about: 'node' },
              [NEXT]: {
                function: 'add',
                values: [{ value: functionName(ALL) }, { number: 1 }],
              },
            },
            dynamicAttributes: {
              [KNOWN_ATTRIBUTE]: {
                name: 'known',
                type: 'number',
                value: { value: functionName(KNOWN) },
              },
            },
          },
        ),
      ),
    ).toEqual({
      conditions: [],
      countedTypes: [],
      countedEdgeTypes: [KNOWS, undefined],
      readsEdges: true,
      readsNodeOrder: false,
    });
  });

  it('is worked out once for a node type of a codebook, and reads nothing for a type that it does not have', () => {
    const codebook = { node: { [PERSON]: personType() } };
    expect(labelPlan(codebook, PERSON)).toBe(labelPlan(codebook, PERSON));
    expect(labelPlan(codebook, PLACE)).toEqual({
      conditions: [],
      countedTypes: [],
      countedEdgeTypes: [],
      readsEdges: false,
      readsNodeOrder: false,
    });
  });
});

describe('labelConditionsMet', () => {
  it('judges the conditions that a Label reads on its node, each in its place', () => {
    const KNOWN = testId('condition known');
    const NAMED = testId('condition named');
    const conditions: Record<string, Condition> = {
      [KNOWN]: {
        about: 'node',
        rules: [
          {
            type: 'edge',
            id: testId('rule known'),
            options: { type: KNOWS, operator: 'EXISTS' },
          },
        ],
      },
      [NAMED]: {
        about: 'node',
        rules: [
          {
            type: 'node',
            id: testId('rule named'),
            options: {
              type: PERSON,
              attribute: asEntityAttributeReference(NAME),
              operator: 'EXISTS',
            },
          },
        ],
      },
    };
    const codebook = codebookWith(
      customType(
        {
          en: `{${conditionName(KNOWN)}, select, true {known} other {}}{${conditionName(NAMED)}, select, true {named} other {}}`,
        },
        { conditions },
      ),
    );
    const connectivity = buildConnectivityIndex(nodes, [
      { _uid: 'e', type: KNOWS, from: 'b', to: 'b', attributes: {} },
    ]);
    const metOn = (_uid: string, attributes: Record<string, unknown>) =>
      labelConditionsMet({
        node: { _uid, type: PERSON, attributes },
        codebook,
        connectivity,
      });
    expect(metOn('b', {})).toEqual([true, false]);
    expect(metOn('a', { [NAME]: 'Ada' })).toEqual([false, true]);
    // An answer that is stored encrypted is an answer.
    expect(metOn('a', { [NAME]: [1, 2] })).toEqual([false, true]);
  });

  it('gives nothing where there is no codebook', () => {
    expect(
      labelConditionsMet({
        node: { type: PERSON, attributes: {} },
        codebook: undefined,
      }),
    ).toEqual([]);
  });
});

describe('attributesLabelMayShow', () => {
  it('lists the text attributes the starting Label can find, exact names first', () => {
    const NAME_EXACT = testVariableId('exact name');
    expect(
      attributesLabelMayShow(personType(), {
        ...VARIABLES,
        [NAME_EXACT]: { name: 'Name', type: 'text' },
      }),
    ).toEqual([NAME_EXACT, NAME, LABEL]);
  });

  it('lists the attributes a researcher’s Label shows, in any language', () => {
    const INITIALS = testId('initials');
    expect(
      attributesLabelMayShow(
        customType(
          { en: `{${functionName(INITIALS)}}`, fr: `{${node.age}}` },
          {
            functions: {
              [INITIALS]: { function: 'initials', from: { value: node.alias } },
            },
          },
        ),
        VARIABLES,
      ),
    ).toEqual([AGE, ALIAS]);
  });

  it('lists the attributes that a dynamic attribute takes its value from', () => {
    const SHORT = testId('dynamic short');
    expect(
      attributesLabelMayShow(
        customType(
          { en: `{${dynamicAttributeName('node', SHORT)}}` },
          {
            dynamicAttributes: {
              [SHORT]: {
                name: 'short',
                type: 'text',
                value: { value: node.alias },
              },
            },
          },
        ),
        VARIABLES,
      ),
    ).toEqual([ALIAS]);
  });

  it('lists only the matches of a pattern, and every text attribute for a search taken from an answer, through a parameter', () => {
    const FIND = testId('find');
    const LETTERS = testId('letters');
    // The Label shows First letters of Find attribute: it reaches Find
    // attribute only through a parameter.
    const labelFinding = (search: unknown) =>
      customType(
        { en: `{${functionName(LETTERS)}}` },
        {
          functions: {
            [LETTERS]: {
              function: 'firstLetters',
              from: { value: functionName(FIND) },
              count: { number: 2 },
            },
            [FIND]: { function: 'findAttribute', about: 'node', search },
          },
        },
      );
    expect(
      attributesLabelMayShow(
        labelFinding({ pattern: '^(alias|label)$' }),
        VARIABLES,
      ),
    ).toEqual([ALIAS, LABEL]);
    expect(
      attributesLabelMayShow(labelFinding({ value: node.alias }), VARIABLES),
    ).toEqual([ALIAS, LABEL, NAME]);
  });
});
