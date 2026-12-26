import { describe, expect, it } from 'vitest';

import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type AttributeDynamicValueRole,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  optionCaseKey,
  type LabelledDynamicValueRole,
} from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  functionName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import { enIntl } from '../../../testing/i18n.ts';
import { namingFor } from '../valueNaming.ts';

const NICKNAME = testId('dynamic/nickname');
const GONE = testId('dynamic/gone');

/**
 * Text about two nodes of a pair, the node it is on and an edge's two ends,
 * where every node type has the dynamic attribute "Nickname".
 */
const context: DynamicValueSiteContext = {
  roles: new Set<DynamicValueRole>([
    'node',
    'dyadSource',
    'dyadTarget',
    'edgeFrom',
    'edgeTo',
  ]),
  variablesFor: () => ({}),
  dynamicAttributesFor: (role) =>
    role === 'edge' || role === 'ego'
      ? undefined
      : { [NICKNAME]: { name: 'Nickname', type: 'text' } },
};

const naming = namingFor(enIntl, { context });

const read = (name: string) =>
  presentationalTextValue(naming.recordedLabel(name));

describe('the names of a node’s label and dynamic attributes', () => {
  it.each<readonly [LabelledDynamicValueRole, string]>([
    ['node', 'label'],
    ['dyadSource', 'First node: label'],
    ['dyadTarget', 'Second node: label'],
    ['edgeFrom', 'First node: label'],
    ['edgeTo', 'Second node: label'],
  ])('names the label of %s as “%s”', (role, shown) => {
    const name = dynamicValueNameFor({ kind: 'label', role });
    expect(read(name)).toBe(shown);
    const pill = naming.pillFor(name);
    expect(pill).toMatchObject({ name: shown, kind: 'label' });
    expect(pill).not.toHaveProperty('dynamic');
  });

  it.each<readonly [AttributeDynamicValueRole, string]>([
    ['node', 'Nickname'],
    ['dyadSource', 'First node: Nickname'],
    ['dyadTarget', 'Second node: Nickname'],
  ])(
    'names a dynamic attribute of %s’s node type by its name, as “%s”',
    (role, shown) => {
      const name = dynamicValueNameFor({
        kind: 'dynamicAttribute',
        role,
        id: NICKNAME,
      });
      expect(read(name)).toBe(shown);
      const pill = naming.pillFor(name);
      expect(pill).toMatchObject({
        name: shown,
        kind: 'text',
        dynamic: true,
      });
      expect(pill).not.toHaveProperty('missing');
    },
  );

  it('names a dynamic attribute that its entity type does not have as deleted', () => {
    const name = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: GONE,
    });
    expect(read(name)).toBe('Deleted dynamic attribute');
    const pill = naming.pillFor(name);
    expect(pill).toMatchObject({ missing: true });
    // Nothing says what type it had.
    expect(pill).not.toHaveProperty('kind');
  });
});

describe('the names of a dynamic attribute that the place does not offer', () => {
  it('names one that a node type in the codebook has by its name', () => {
    const named = namingFor(enIntl, {
      context,
      codebook: {
        node: {
          [testId('type/person')]: nodeTypeFixture({
            name: 'Person',
            dynamicAttributes: {
              [GONE]: {
                name: 'Age',
                type: 'number',
                value: { value: functionName(testId('function/age')) },
              },
            },
          }),
        },
      },
    }).pillFor(dynamicAttributeName('node', GONE));
    expect(named).toMatchObject({ name: 'Age', kind: 'number', dynamic: true });
    expect(named).not.toHaveProperty('missing');
  });
});

describe('the names of the uses of functions', () => {
  const NUMBER = testId('function/number');
  const LETTERS = testId('function/letters');
  const FIND = testId('function/find');
  const functions = {
    [NUMBER]: { function: 'nodeNumber', about: 'dyadSource' },
    [LETTERS]: {
      function: 'firstLetters',
      from: {
        value: dynamicAttributeName('dyadTarget', NICKNAME),
      },
      count: { number: 2 },
    },
    [FIND]: {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'name' },
    },
  } as const;
  const withFunctions = namingFor(enIntl, {
    context: { ...context, functions },
  });

  it.each([
    [NUMBER, 'First node: Node number'],
    [LETTERS, 'First letters (Second node: Nickname, 2)'],
    [FIND, 'Find attribute (name)'],
  ])('names %s with its settings, as “%s”', (id, shown) => {
    expect(
      presentationalTextValue(withFunctions.recordedLabel(functionName(id))),
    ).toBe(shown);
    expect(withFunctions.pillFor(functionName(id))).toMatchObject({
      name: shown,
      kind: 'function',
    });
  });

  it('names a use that the owner no longer declares as deleted', () => {
    expect(read(functionName(NUMBER))).toBe('Deleted function');
    expect(naming.pillFor(functionName(NUMBER))).toMatchObject({
      kind: 'function',
      missing: true,
    });
  });

  it('draws the function Today’s date as a function, and Protocol name as text', () => {
    const TODAY = testId('function/today');
    const withToday = namingFor(enIntl, {
      context: { ...context, functions: { [TODAY]: { function: 'today' } } },
    });
    expect(withToday.pillFor(functionName(TODAY))).toMatchObject({
      name: 'Today’s date',
      kind: 'function',
    });
    expect(naming.pillFor('protocolName')).toMatchObject({
      name: 'Protocol name',
      kind: 'text',
    });
  });
});

describe('the names of contextual attributes', () => {
  const PERSON = testId('type/person');
  const named = namingFor(enIntl, {
    context,
    codebook: { node: { [PERSON]: nodeTypeFixture({ name: 'Person' }) } },
  });

  it('are pills of their type with the mark, which say which node of a pair they are of', () => {
    expect(named.pillFor('today')).toMatchObject({
      name: 'Today’s date',
      kind: 'datetime',
      contextual: true,
    });
    expect(named.pillFor('dyadTarget_number')).toMatchObject({
      name: 'Second node: Node number',
      kind: 'number',
      contextual: true,
    });
  });

  it('name each answer of the node type by the name of the type', () => {
    expect(
      named.answerLabel('dyadSource_type', optionCaseKey(PERSON)),
    ).toMatchObject({ text: 'Person' });
  });
});

it('names an edge type by its id where it has no name', () => {
  const { edgeTypeName } = namingFor(enIntl, {
    context,
    codebook: {
      edge: {
        friend: { name: 'Friend', color: 'edge-color-seq-1' },
        unnamed: { name: '', color: 'edge-color-seq-1' },
      },
      // A node type's key is never read as an edge type's.
      node: { person: nodeTypeFixture({ name: 'Person' }) },
    },
  });
  expect(['friend', 'unnamed', 'gone', 'person'].map(edgeTypeName)).toEqual([
    'Friend',
    'unnamed',
    'gone',
    'person',
  ]);
});

// The schema accepts an empty name, which would leave a gap in a sentence.
it('names a node type by its id where it has no name', () => {
  const { nodeTypeName } = namingFor(enIntl, {
    context,
    codebook: {
      node: {
        person: nodeTypeFixture({ name: 'Person' }),
        unnamed: nodeTypeFixture({ name: '' }),
      },
    },
  });
  expect(['person', 'unnamed', 'gone'].map(nodeTypeName)).toEqual([
    'Person',
    'unnamed',
    'gone',
  ]);
});
