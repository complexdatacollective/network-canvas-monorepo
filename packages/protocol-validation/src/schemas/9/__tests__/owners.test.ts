import { describe, expect, it } from 'vitest';

import {
  type DefinitionOwner,
  definitionOwnersOf,
  ownerDefinitionOf,
  ownerPath,
} from '../codebook/owners.ts';
import type { ValuesCodebook } from '../codebook/values-codebook.ts';

const codebook: ValuesCodebook = {
  interview: { name: 'the interview' },
  ego: { name: 'the ego' },
  edge: { knows: { name: 'Knows' } },
  node: { person: { name: 'Person' }, place: { name: 'Place' } },
};

describe('the owners of definitions in a codebook', () => {
  it('lists node types, edge types, the ego and the interview, each with its definition and path', () => {
    expect(
      definitionOwnersOf(codebook).map((owner) => [
        ownerPath(owner),
        ownerDefinitionOf(codebook, owner)?.name,
      ]),
    ).toEqual([
      [['node', 'person'], 'Person'],
      [['node', 'place'], 'Place'],
      [['edge', 'knows'], 'Knows'],
      [['ego'], 'the ego'],
      [['interview'], 'the interview'],
    ]);
  });

  it('lists only the owners that the codebook declares', () => {
    expect(definitionOwnersOf({ ego: {} })).toEqual([{ entity: 'ego' }]);
    expect(definitionOwnersOf(undefined)).toEqual([]);
  });

  // Architect gives the ego and the interview a `type` that is undefined.
  it.each(['ego', 'interview'] as const)(
    'finds %s where the owner has an undefined type',
    (entity) => {
      const owner: DefinitionOwner & { type?: undefined } = {
        entity,
        type: undefined,
      };
      expect(ownerPath(owner)).toEqual([entity]);
      expect(ownerDefinitionOf(codebook, owner)).toBe(codebook[entity]);
    },
  );

  it('finds nothing for a type that the codebook does not have itself', () => {
    expect(
      ownerDefinitionOf(codebook, { entity: 'node', type: 'constructor' }),
    ).toBeUndefined();
    expect(
      ownerDefinitionOf(undefined, { entity: 'node', type: 'person' }),
    ).toBeUndefined();
  });
});
