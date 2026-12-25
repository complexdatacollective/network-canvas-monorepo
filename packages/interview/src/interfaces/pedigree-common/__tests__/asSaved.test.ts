import { describe, expect, it } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testVariableId } from '../../../__tests__/testIds';
import { person } from '../../FamilyPedigree/__tests__/fixtures';
import { nodesAsSaved, withBreaksOf } from '../asSaved';

const NAME = testVariableId('name');
const RELATIONSHIP = testVariableId('relationship');

const attributesOf = (nodes: readonly NcNode[], id: string) =>
  nodes.find((node) => node[entityPrimaryKeyProperty] === id)?.[
    entityAttributesProperty
  ];

describe('nodesAsSaved', () => {
  it('fills in the words, without soft hyphens, and leaves everyone else the same object', () => {
    const nan = person('nan');
    const tom = person('tom', { name: 'Tom' });
    const nodes = nodesAsSaved([nan, tom], {
      nameAttribute: NAME,
      unnamed: new Map([['nan', 'Grand\u00ADmother']]),
    });

    expect(attributesOf(nodes, 'nan')).toEqual({ [NAME]: 'Grandmother' });
    expect(nodes[1]).toBe(tom);
    // The interview's own node is not changed.
    expect(nan[entityAttributesProperty]).toEqual({});
  });

  it('keeps the node of someone whose name is already those words', () => {
    const mum = person('mum', { name: 'Mother' });
    const [read] = nodesAsSaved([mum], {
      nameAttribute: NAME,
      unnamed: new Map([['mum', 'Mother']]),
    });
    expect(read).toBe(mum);
  });

  it('shows words in place of a name that is stored encrypted', () => {
    const nodes = nodesAsSaved([person('mum', { name: [1, 22, 9] })], {
      nameAttribute: NAME,
      unnamed: new Map([['mum', 'Mother']]),
    });
    expect(attributesOf(nodes, 'mum')).toEqual({ [NAME]: 'Mother' });
  });

  it('writes and clears the relationship as leaving does', () => {
    const nodes = nodesAsSaved(
      [
        person('mum'),
        person('friend', { [RELATIONSHIP]: ['cousin'], name: 'Kim' }),
      ],
      {
        nameAttribute: NAME,
        unnamed: new Map(),
        relationship: {
          attribute: RELATIONSHIP,
          writes: [
            { personId: 'mum', relationship: 'parent' },
            { personId: 'friend', relationship: undefined },
          ],
        },
      },
    );
    expect(attributesOf(nodes, 'mum')).toEqual({ [RELATIONSHIP]: ['parent'] });
    expect(attributesOf(nodes, 'friend')).toEqual({ [NAME]: 'Kim' });
  });

  it('keeps the stored relationship of someone who gains only a name', () => {
    const nodes = nodesAsSaved(
      [person('mum', { [RELATIONSHIP]: ['parent'] }), person('friend')],
      {
        nameAttribute: NAME,
        unnamed: new Map([['mum', 'Mother']]),
        relationship: {
          attribute: RELATIONSHIP,
          // Leaving writes only the relationships that are not already right.
          writes: [{ personId: 'friend', relationship: undefined }],
        },
      },
    );
    expect(attributesOf(nodes, 'mum')).toEqual({
      [NAME]: 'Mother',
      [RELATIONSHIP]: ['parent'],
    });
  });

  it('reads a person and an attribute called "__proto__" like any other', () => {
    const [read] = nodesAsSaved([person('__proto__')], {
      nameAttribute: '__proto__',
      unnamed: new Map([['__proto__', 'Mother']]),
    });
    const attributes = read?.[entityAttributesProperty] ?? {};
    expect(Object.entries(attributes)).toEqual([['__proto__', 'Mother']]);
    expect(Object.getPrototypeOf(attributes)).toBe(Object.prototype);
  });
});

describe('withBreaksOf', () => {
  it('puts the break points of the words back where the label contains them', () => {
    expect(withBreaksOf('★ Stepmother (parent)', 'Step\u00ADmother')).toBe(
      '★ Step\u00ADmother (parent)',
    );
  });

  it('writes the words as they are, whatever a replacement pattern would mean', () => {
    expect(
      withBreaksOf('Stepmother of $& Co', 'Step\u00ADmother of $& Co'),
    ).toBe('Step\u00ADmother of $& Co');
  });

  it.each([
    ['words that the label does not contain', 'Tom', 'Step\u00ADmother'],
    ['blank words', 'Tom', ''],
    ['words that are only a break point', 'Tom', '\u00AD'],
    ['someone without words', 'Tom', undefined],
  ])('leaves the label as it is for %s', (_case, label, words) => {
    expect(withBreaksOf(label, words)).toBe(label);
  });
});
