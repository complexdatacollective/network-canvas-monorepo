import { describe, expect, it } from 'vitest';

import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type AttributeDynamicValueRole,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  type LabelledDynamicValueRole,
} from '@codaco/protocol-validation';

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
      : { [NICKNAME]: { name: 'Nickname' } },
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
    // Drawn as the dynamic attribute that it is.
    expect(naming.pillFor(name)).toMatchObject({
      name: shown,
      kind: 'dynamic',
    });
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
      expect(pill).toMatchObject({ name: shown, kind: 'dynamic' });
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
    expect(naming.pillFor(name)).toMatchObject({
      kind: 'dynamic',
      missing: true,
    });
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
        value: dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'dyadTarget',
          id: NICKNAME,
        }),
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
  const name = (id: string) => dynamicValueNameFor({ kind: 'function', id });

  it.each([
    [NUMBER, 'First node: Node number'],
    [LETTERS, 'First letters (Second node: Nickname, 2)'],
    [FIND, 'Find attribute (name)'],
  ])('names %s with its settings, as “%s”', (id, shown) => {
    expect(presentationalTextValue(withFunctions.recordedLabel(name(id)))).toBe(
      shown,
    );
    expect(withFunctions.pillFor(name(id))).toMatchObject({
      name: shown,
      kind: 'function',
    });
  });

  it('names a use that the owner no longer declares as deleted', () => {
    expect(read(name(NUMBER))).toBe('Deleted function');
    expect(naming.pillFor(name(NUMBER))).toMatchObject({
      kind: 'function',
      missing: true,
    });
  });

  it('draws Today’s date as a function, and the interview’s other values as text', () => {
    expect(naming.pillFor('now')).toMatchObject({
      name: 'Today’s date',
      kind: 'function',
    });
    expect(naming.pillFor('protocolName')).toMatchObject({
      name: 'Protocol name',
      kind: 'text',
    });
  });
});
