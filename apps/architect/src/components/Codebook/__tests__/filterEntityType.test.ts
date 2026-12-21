import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import { filterEntityType } from '../filterEntityType';

const intl = createAppIntl({ locale: 'en' });

/** A node type with no dynamic attributes besides its Label. */
const node = { entity: 'node' as const, definition: undefined, intl };

const variables = [
  { name: 'Age', inUse: true },
  { name: 'Nickname', inUse: false },
  { name: 'Favourite colour', inUse: false },
];

const noFilter = { search: '', unusedOnly: false };

describe('filterEntityType', () => {
  it('keeps the type and all variables when no filter is active', () => {
    const result = filterEntityType(variables, {
      ...node,
      name: 'Person',
      inUse: true,
      ...noFilter,
    });

    expect(result.visible).toBe(true);
    expect(result.variables).toEqual(variables);
  });

  describe('"Show unused only"', () => {
    it('keeps a used type that contains unused variables, showing only the unused ones', () => {
      // Regression test: previously a used node/edge type was hidden entirely
      // under "Show unused only", concealing its unused variables.
      const result = filterEntityType(variables, {
        ...node,
        name: 'Person',
        inUse: true,
        search: '',
        unusedOnly: true,
      });

      expect(result.visible).toBe(true);
      expect(result.variables).toEqual([
        { name: 'Nickname', inUse: false },
        { name: 'Favourite colour', inUse: false },
      ]);
    });

    it('hides a used type whose variables are all used', () => {
      const result = filterEntityType(
        [
          { name: 'Age', inUse: true },
          { name: 'Height', inUse: true },
        ],
        { ...node, name: 'Person', inUse: true, search: '', unusedOnly: true },
      );

      expect(result.visible).toBe(false);
      expect(result.variables).toEqual([]);
    });

    it('keeps an unused type even when all of its variables are used', () => {
      const result = filterEntityType([{ name: 'Age', inUse: true }], {
        ...node,
        name: 'Person',
        inUse: false,
        search: '',
        unusedOnly: true,
      });

      expect(result.visible).toBe(true);
      expect(result.variables).toEqual([]);
    });
  });

  describe('search', () => {
    it('keeps a type whose name matches and shows all of its variables', () => {
      const result = filterEntityType(variables, {
        ...node,
        name: 'Person',
        inUse: true,
        search: 'per',
        unusedOnly: false,
      });

      expect(result.visible).toBe(true);
      expect(result.variables).toEqual(variables);
    });

    it('keeps a type when a variable name matches, narrowing to that variable', () => {
      // Regression test: previously a type whose name did not match the search
      // was hidden even when one of its variables matched.
      const result = filterEntityType(variables, {
        ...node,
        name: 'Person',
        inUse: true,
        search: 'nick',
        unusedOnly: false,
      });

      expect(result.visible).toBe(true);
      expect(result.variables).toEqual([{ name: 'Nickname', inUse: false }]);
    });

    it('hides a type when neither it nor its variables match', () => {
      const result = filterEntityType(variables, {
        ...node,
        name: 'Person',
        inUse: true,
        search: 'zzz',
        unusedOnly: false,
      });

      expect(result.visible).toBe(false);
      expect(result.variables).toEqual([]);
    });
  });

  it('combines search and "Show unused only" (unused AND matching name)', () => {
    const result = filterEntityType(variables, {
      ...node,
      name: 'Person',
      inUse: true,
      search: 'colour',
      unusedOnly: true,
    });

    expect(result.visible).toBe(true);
    expect(result.variables).toEqual([
      { name: 'Favourite colour', inUse: false },
    ]);
  });
  describe('dynamic attributes', () => {
    const definition = {
      ...defaultNodeLabel(englishNodeLabelWording()),
      dynamicAttributes: {
        a1: { name: 'Short name', text: { en: '{nickname}' } },
        a2: { name: 'Greeting', text: { en: 'Hello' } },
      },
    };
    const withDefinition = { entity: 'node' as const, definition, intl };

    it('lists the Label and every dynamic attribute when no filter is active', () => {
      const result = filterEntityType(variables, {
        ...withDefinition,
        name: 'Person',
        inUse: true,
        ...noFilter,
      });

      expect(result.dynamicAttributes).toEqual({
        label: true,
        dynamicAttributes: [
          { id: 'a2', name: 'Greeting' },
          { id: 'a1', name: 'Short name' },
        ],
      });
    });

    it('keeps a type whose only match is a dynamic attribute, narrowing to it', () => {
      const result = filterEntityType(variables, {
        ...withDefinition,
        name: 'Person',
        inUse: true,
        search: 'short',
        unusedOnly: false,
      });

      expect(result.visible).toBe(true);
      expect(result.variables).toEqual([]);
      expect(result.dynamicAttributes).toEqual({
        label: false,
        dynamicAttributes: [{ id: 'a1', name: 'Short name' }],
      });
    });

    it('keeps a node type whose only match is its Label', () => {
      const result = filterEntityType(variables, {
        ...withDefinition,
        name: 'Person',
        inUse: true,
        search: 'label',
        unusedOnly: false,
      });

      expect(result.visible).toBe(true);
      expect(result.dynamicAttributes).toEqual({
        label: true,
        dynamicAttributes: [],
      });
    });

    it('gives an edge type or the participant no Label row', () => {
      const result = filterEntityType([], {
        entity: 'ego',
        definition,
        intl,
        name: '',
        inUse: true,
        search: 'label',
        unusedOnly: false,
      });

      expect(result.dynamicAttributes.label).toBe(false);
      expect(result.visible).toBe(false);
    });

    it('lists every dynamic attribute of a type whose name matches', () => {
      const result = filterEntityType(variables, {
        ...withDefinition,
        name: 'Person',
        inUse: true,
        search: 'pers',
        unusedOnly: false,
      });

      expect(result.dynamicAttributes.dynamicAttributes).toHaveLength(2);
      expect(result.dynamicAttributes.label).toBe(true);
    });

    it('lists none under "Show unused only", and they keep no type visible', () => {
      const result = filterEntityType([{ name: 'Age', inUse: true }], {
        ...withDefinition,
        name: 'Person',
        inUse: true,
        search: '',
        unusedOnly: true,
      });

      expect(result.dynamicAttributes).toEqual({
        label: false,
        dynamicAttributes: [],
      });
      expect(result.visible).toBe(false);
    });
  });
});
