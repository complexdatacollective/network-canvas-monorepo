import { describe, expect, it } from 'vitest';

import { type CodebookShape, shapeChanges } from '../shapeChanges';

const base: CodebookShape = {
  node: {
    person: {
      name: 'Person',
      variables: {
        age: { name: 'age', type: 'number' },
        close: {
          name: 'close',
          type: 'ordinal',
          options: [{ value: 1 }, { value: 2 }],
        },
        place: { name: 'place', type: 'layout' },
      },
    },
    venue: { name: 'Venue', variables: { size: { name: 's', type: 'text' } } },
  },
  edge: { friend: { name: 'Friend' } },
  ego: { variables: { consent: { name: 'consent', type: 'boolean' } } },
};

describe('shapeChanges', () => {
  it('reports nothing for additions, new names and another order', () => {
    const person = base.node?.person;
    expect(
      shapeChanges(base, {
        layouts: { circle: { name: 'Circle' } },
        ego: base.ego,
        edge: { ...base.edge, foe: { name: 'Foe' } },
        node: {
          venue: { ...base.node?.venue, name: 'Place' },
          person: {
            name: 'Someone',
            variables: {
              place: { name: 'place', type: 'layout' },
              close: {
                name: 'closeness',
                type: 'ordinal',
                options: [{ value: 3 }, { value: 2 }, { value: 1 }],
              },
              age: { ...person?.variables?.age, name: 'years', type: 'number' },
            },
          },
        },
      }),
    ).toEqual([]);
  });

  it('reports each type, attribute and option that is gone, by its id', () => {
    expect(
      shapeChanges(base, {
        node: {
          person: {
            name: 'Person',
            variables: {
              // The same name under another id is another attribute.
              other: { name: 'age', type: 'number' },
              close: {
                name: 'close',
                type: 'ordinal',
                options: [{ value: '1' }, { value: 2 }],
              },
              place: { name: 'place', type: 'layout' },
            },
          },
        },
        ego: { variables: { consent: { name: 'consent', type: 'text' } } },
      }),
    ).toEqual([
      {
        kind: 'attributeRemoved',
        entity: 'node',
        typeId: 'person',
        typeName: 'Person',
        attributeId: 'age',
        attributeName: 'age',
      },
      {
        kind: 'optionRemoved',
        entity: 'node',
        typeId: 'person',
        typeName: 'Person',
        attributeId: 'close',
        attributeName: 'close',
        value: 1,
      },
      {
        kind: 'typeRemoved',
        entity: 'node',
        typeId: 'venue',
        typeName: 'Venue',
      },
      {
        kind: 'typeRemoved',
        entity: 'edge',
        typeId: 'friend',
        typeName: 'Friend',
      },
      {
        kind: 'attributeTypeChanged',
        entity: 'ego',
        attributeId: 'consent',
        attributeName: 'consent',
        from: 'boolean',
        to: 'text',
      },
    ]);
  });

  it('does not report a layout attribute that the migration moved', () => {
    const { place: _, ...variables } = base.node?.person?.variables ?? {};
    const node = { ...base.node, person: { name: 'Person', variables } };

    expect(
      shapeChanges(base, {
        ...base,
        node,
        layouts: { place: { name: 'place' } },
      }),
    ).toEqual([]);
    expect(shapeChanges(base, { ...base, node })).toMatchObject([
      { kind: 'attributeRemoved', attributeId: 'place' },
    ]);
  });

  it('reports a layout that is gone, by its id', () => {
    const from = {
      ...base,
      layouts: { circle: { name: 'Circle' }, map: { name: 'Map' } },
    };
    expect(
      shapeChanges(from, { ...base, layouts: { map: { name: 'Village' } } }),
    ).toEqual([
      { kind: 'layoutRemoved', layoutId: 'circle', layoutName: 'Circle' },
    ]);
    expect(shapeChanges(from, base)).toHaveLength(2);
  });

  it('compares the dynamic attributes of each type, of ego and of the interview', () => {
    const attribute = { name: 'size', type: 'number' };
    const owner = { dynamicAttributes: { size: attribute } };
    const from: CodebookShape = {
      node: { person: { name: 'Person', ...owner } },
      edge: { friend: { name: 'Friend', ...owner } },
      ego: owner,
      interview: {
        dynamicAttributes: {
          size: attribute,
          season: {
            name: 'season',
            type: 'categorical',
            options: [{ value: 'summer' }, { value: 'winter' }],
          },
        },
      },
    };
    expect(shapeChanges(from, from)).toEqual([]);
    expect(
      shapeChanges(from, {
        node: { person: { name: 'Person' } },
        edge: {
          friend: {
            name: 'Friend',
            dynamicAttributes: { size: { name: 'size', type: 'text' } },
          },
        },
        interview: {
          dynamicAttributes: {
            season: {
              name: 'season',
              type: 'categorical',
              options: [{ value: 'summer' }],
            },
          },
        },
      }),
    ).toMatchObject([
      { kind: 'attributeRemoved', entity: 'node', attributeId: 'size' },
      { kind: 'attributeTypeChanged', entity: 'edge', from: 'number' },
      { kind: 'attributeRemoved', entity: 'ego', attributeId: 'size' },
      { kind: 'attributeRemoved', entity: 'interview', attributeId: 'size' },
      { kind: 'optionRemoved', entity: 'interview', value: 'winter' },
    ]);
  });
});
