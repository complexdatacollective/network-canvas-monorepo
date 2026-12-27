import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  exportedAttributes,
  type ExportedAttributesCodebook,
} from '../exportedAttributes.ts';

const OPTIONS = [{ value: 'a' }, { value: 'b' }];

const codebook: ExportedAttributesCodebook = {
  node: {
    person: {
      variables: {
        name: { name: 'Name', type: 'text', encrypted: true },
        mood: { name: 'Mood', type: 'categorical', options: OPTIONS },
      },
      dynamicAttributes: {
        group: { name: 'Group', type: 'categorical', options: OPTIONS },
      },
    },
    place: {},
  },
  edge: {
    knows: {
      dynamicAttributes: { strong: { name: 'Strong', type: 'boolean' } },
    },
  },
  ego: {
    variables: { age: { name: 'Age', type: 'number' } },
    dynamicAttributes: { older: { name: 'Older', type: 'boolean' } },
  },
  interview: { dynamicAttributes: { size: { name: 'Size', type: 'number' } } },
};

describe('exportedAttributes', () => {
  it('lists the attributes of a node type, then its dynamic attributes', () => {
    expect(
      exportedAttributes(codebook, { entity: 'node', type: 'person' }),
    ).toEqual([
      {
        id: 'name',
        name: 'Name',
        type: 'text',
        encrypted: true,
        owner: 'node',
        dynamic: false,
      },
      {
        id: 'mood',
        name: 'Mood',
        type: 'categorical',
        options: OPTIONS,
        owner: 'node',
        dynamic: false,
      },
      {
        id: 'group',
        name: 'Group',
        type: 'categorical',
        options: OPTIONS,
        owner: 'node',
        dynamic: true,
      },
    ]);
    expect(
      exportedAttributes(codebook, { entity: 'edge', type: 'knows' }),
    ).toEqual([
      {
        id: 'strong',
        name: 'Strong',
        type: 'boolean',
        owner: 'edge',
        dynamic: true,
      },
    ]);
  });

  it('lists the dynamic attributes of the interview after those of the participant', () => {
    expect(
      exportedAttributes(codebook, { entity: 'ego' }).map(
        ({ name, owner, dynamic }) => ({ name, owner, dynamic }),
      ),
    ).toEqual([
      { name: 'Age', owner: 'ego', dynamic: false },
      { name: 'Older', owner: 'ego', dynamic: true },
      { name: 'Size', owner: 'interview', dynamic: true },
    ]);
    expect(
      exportedAttributes(
        { interview: codebook.interview },
        { entity: 'ego' },
      ).map(({ name }) => name),
    ).toEqual(['Size']);
  });

  it('lists nothing for a type that has none, or that does not exist', () => {
    for (const type of ['place', 'gone', 'constructor']) {
      expect(exportedAttributes(codebook, { entity: 'node', type })).toEqual(
        [],
      );
    }
    expect(exportedAttributes({}, { entity: 'ego' })).toEqual([]);
  });

  it('is a module with no imports, so that an export in a Web Worker loads nothing else', () => {
    const source = readFileSync(
      new URL('../exportedAttributes.ts', import.meta.url),
      'utf8',
    );
    expect(source).not.toMatch(/^\s*(?:import|export .* from)\b|import\(/m);
  });
});
