import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  DEFAULT_NODE_LABEL,
  dynamicValueNameFor,
  type LocalizedString,
  optionCaseKey,
  type Variable,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import {
  attributesLabelMayShow,
  evaluateNodeLabel,
  labelPlan,
} from '../label.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import {
  attributeName,
  type DefaultLabelProtocol,
  formattersIn,
  functionName,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

const PERSON = testTypeId('person');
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
  alias: attributeName(ALIAS, 'node'),
  age: attributeName(AGE, 'node'),
  closeness: attributeName(CLOSENESS, 'node'),
};

const conditionName = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

const dynamicName = (id: string) =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id });

/** A node type with the default Label, and anything else in `extra`. */
const personType = (extra: Record<string, unknown> = {}) => ({
  ...withDefaultNodeLabel({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables: VARIABLES,
  }),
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
    network: createNetworkIndex(nodes),
    ...extra,
  });

/** The default Label of a node, read in `locale` for `protocol`. */
const defaultLabelIn = (
  locale: string,
  protocol: DefaultLabelProtocol,
  attributes: Record<string, unknown> = {},
) =>
  labelOf(attributes, personType(), {
    locale,
    formatters: formattersIn(locale, protocol),
  }).text;

describe('evaluateNodeLabel, with the default Label', () => {
  it('shows a name, then a label, then the node’s number', () => {
    expect(labelOf({ [NAME]: 'Ada', [LABEL]: 'A' }).text).toBe('Ada');
    expect(labelOf({ [LABEL]: 'The lab' }).text).toBe('The lab');
    expect(labelOf({ [ALIAS]: 'Ace' }).text).toBe('Node 2');
  });

  describe('finds a name in any text attribute whose name contains "name", ignoring case', () => {
    const FOUND = testVariableId('found');
    /** The default Label of a node whose only attribute is `variable`, answered "Li". */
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

  it('is worded as Network Canvas supplies it in the interview language', () => {
    const localization = { defaultLocale: 'en', locales: ['en', 'fr'] };
    expect(defaultLabelIn('fr', { localization })).toBe('Nœud 2');
    expect(defaultLabelIn('fr', { localization }, { [NAME]: 'Ada' })).toBe(
      'Ada',
    );
  });

  it('is worded as the protocol rewords it', () => {
    const localization = { defaultLocale: 'en', locales: ['en', 'fr'] };
    const interfaceText = {
      messages: {
        defaultNodeLabel: {
          en: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Person {number}}}}}',
        },
      },
    };
    expect(defaultLabelIn('en', { localization, interfaceText })).toBe(
      'Person 2',
    );
    // French is still Network Canvas's own.
    expect(defaultLabelIn('fr', { localization, interfaceText })).toBe(
      'Nœud 2',
    );
  });

  it('is worded in the fallback language where Network Canvas supplies none', () => {
    const localization = {
      defaultLocale: 'hu',
      locales: ['hu'],
      fallbackLocale: 'fr',
    };
    expect(defaultLabelIn('hu', { localization })).toBe('Nœud 2');
    expect(
      defaultLabelIn('hu', {
        localization: { ...localization, fallbackLocale: undefined },
      }),
    ).toBe('');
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

  it('labels a node of a type without a Label as the default Label would', () => {
    const { label, ...withoutLabel } = personType();
    expect(label).toBe('default');
    expect(labelOf({ [NAME]: 'Ada' }, withoutLabel).text).toBe('Ada');
    expect(labelOf({}, withoutLabel).text).toBe('Node 2');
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
      waitingFor: [{ variableId: NAME }],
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

  it('shows nothing where the default Label has no wording', () => {
    expect(
      evaluateNodeLabel({
        node: { type: PERSON, attributes: {} },
        codebook: codebookWith(personType()),
        locale: 'en',
        formatters: { ...formattersIn(), defaultNodeLabel: () => undefined },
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
      waitingFor: [{ variableId: ALIAS }],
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

  it('shows the dynamic attributes it contains, and stops where one shows itself', () => {
    const TITLE = testId('dynamic title');
    const LOOP = testId('dynamic loop');
    const FULL = testId('dynamic full');
    const definition = customType(
      { en: `**{${dynamicName(FULL)}}** {${dynamicName(LOOP)}}` },
      {
        dynamicAttributes: {
          [TITLE]: { name: 'title', text: { en: `Dr {${node.alias}}` } },
          [FULL]: { name: 'full', text: { en: `{${dynamicName(TITLE)}} 🌟` } },
          [LOOP]: { name: 'loop', text: { en: `and {${dynamicName(LOOP)}}` } },
        },
      },
    );
    expect(labelOf({ [ALIAS]: 'Ace' }, definition).text).toBe('Dr Ace 🌟 and');
  });

  it('shows nothing of a dynamic attribute that shows the Label back', () => {
    const ECHO = testId('dynamic echo');
    const definition = customType(
      { en: `[{${dynamicName(ECHO)}}]` },
      {
        dynamicAttributes: {
          [ECHO]: {
            name: 'echo',
            text: {
              en: `echo {${dynamicValueNameFor({ kind: 'label', role: 'node' })}}`,
            },
          },
        },
      },
    );
    expect(labelOf({}, definition).text).toBe('[echo]');
  });
});

describe('labelPlan', () => {
  it('says what the default Label reads', () => {
    const plan = labelPlan(personType());
    expect(plan.conditions).toEqual(Object.keys(DEFAULT_NODE_LABEL.conditions));
    expect(plan.functions.toSorted()).toEqual(
      Object.keys(DEFAULT_NODE_LABEL.functions).toSorted(),
    );
    expect(plan).toMatchObject({
      readsEdges: false,
      // Through Node number.
      readsNodeOrder: true,
      readsCounts: false,
    });
  });

  it('says what a Label reads through its functions and dynamic attributes', () => {
    const COUNT = testId('count');
    const LETTERS = testId('letters');
    const SHORT = testId('dynamic short');
    const plan = labelPlan(
      customType(
        { en: 'Someone', fr: `{${dynamicName(SHORT)}}` },
        {
          dynamicAttributes: {
            [SHORT]: {
              name: 'short',
              text: { fr: `{${functionName(LETTERS)}}` },
            },
          },
          functions: {
            [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
            [LETTERS]: {
              function: 'firstLetters',
              from: { value: functionName(COUNT) },
              count: { number: 1 },
            },
          },
        },
      ),
    );
    expect(plan).toMatchObject({
      conditions: [],
      functions: [LETTERS, COUNT],
      readsEdges: false,
      readsNodeOrder: false,
      readsCounts: true,
    });
  });

  it('is worked out once for a node type', () => {
    const definition = personType();
    expect(labelPlan(definition)).toBe(labelPlan(definition));
  });
});

describe('attributesLabelMayShow', () => {
  it('lists the text attributes the default Label can find, exact names first', () => {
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
