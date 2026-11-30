import { describe, expect, it } from 'vitest';

import { presentationalTextValue } from '@codaco/fresco-ui/PresentationalText';
import {
  type AttributeDynamicValueRole,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  type LabelledDynamicValueRole,
} from '@codaco/protocol-validation';

import { enIntl } from '../../../testing/i18n.ts';
import { testId } from '../../../testing/testId.ts';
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

describe('the names of a node’s Label and dynamic attributes', () => {
  it.each<readonly [LabelledDynamicValueRole, string]>([
    ['node', 'Label'],
    ['dyadSource', 'First node: Label'],
    ['dyadTarget', 'Second node: Label'],
    ['edgeFrom', 'First node: Label'],
    ['edgeTo', 'Second node: Label'],
  ])('names the Label of %s as “%s”', (role, shown) => {
    const name = dynamicValueNameFor({ kind: 'label', role });
    expect(read(name)).toBe(shown);
    expect(naming.pillFor(name)).toMatchObject({ name: shown, kind: 'text' });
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
