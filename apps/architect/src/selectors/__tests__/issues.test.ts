import { describe, expect, it } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import type { RootState } from '~/ducks/modules/root';

import {
  getHasUnusedAssets,
  getHasUnusedVariables,
  getUnusedAssets,
  getUnusedVariables,
} from '../issues';

// Minimal protocol: asset1 + variable v1 are referenced by the stages, while
// asset2 + variable v2 are defined but never used.
//
// Two stages, because usage is derived from the SCHEMA: OrdinalBin for the
// variable (its prompts have a `variable` field the entity-attribute-reference
// extractor recognises; NameGenerator prompts do not), and NameGeneratorRoster
// for the asset (`dataSource` is a tagged asset reference on that stage type
// and nowhere else). This used to hang `dataSource` on the OrdinalBin stage,
// which no schema declares — the path-walking collector it replaced counted it
// anyway.
const PERSON = testTypeId('person');
const V1 = testVariableId('v1');

const protocol = {
  name: 'Test protocol',
  stages: [
    {
      id: 's1',
      type: 'OrdinalBin',
      label: 'Ordinal bin',
      subject: { entity: 'node', types: [PERSON] },
      prompts: [{ id: 'p1', text: 'Rate it', variable: V1 }],
    },
    {
      id: 's2',
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
      label: 'Roster',
      subject: { entity: 'node', types: [PERSON] },
      dataSource: 'asset1',
    },
  ],
  codebook: {
    node: {
      [PERSON]: withDefaultNodeLabel({
        name: 'Person',
        color: 'node-color-seq-1',
        variables: {
          [V1]: { name: 'Used variable', type: 'text' },
          [testVariableId('v2')]: { name: 'Unused variable', type: 'text' },
        },
      }),
    },
  },
  assetManifest: {
    asset1: { id: 'asset1', type: 'image', name: 'Used image' },
    asset2: { id: 'asset2', type: 'image', name: 'Unused image' },
  },
};

const buildState = (overrides?: Record<string, unknown>): RootState =>
  ({
    activeProtocol: {
      present: { ...protocol, ...overrides },
    },
    // No stage editor open, so nothing is in use by an unsaved draft.
  }) as unknown as RootState;

describe('issues selectors', () => {
  describe('getUnusedAssets()', () => {
    it('returns assets that are not referenced anywhere', () => {
      const result = getUnusedAssets(buildState());

      expect(result.count).toBe(1);
      expect(result.names).toEqual(['Unused image']);
    });

    it('returns an empty summary when every asset is used', () => {
      const result = getUnusedAssets(
        buildState({
          assetManifest: {
            asset1: { id: 'asset1', type: 'image', name: 'Used image' },
          },
        }),
      );

      expect(result.count).toBe(0);
      expect(result.names).toEqual([]);
    });
  });

  describe('getHasUnusedAssets()', () => {
    it('is true when there is at least one unused asset', () => {
      expect(getHasUnusedAssets(buildState())).toBe(true);
    });
  });

  describe('getUnusedVariables()', () => {
    it('returns variables that are not referenced anywhere', () => {
      const result = getUnusedVariables(buildState());

      expect(result.count).toBe(1);
      expect(result.names).toEqual(['Unused variable']);
    });

    it('counts a dynamic attribute that nothing shows, and not one that the label shows', () => {
      const shown = testVariableId('shown dynamic attribute');
      const spare = testVariableId('spare dynamic attribute');
      const person = protocol.codebook.node[PERSON];
      const result = getUnusedVariables(
        buildState({
          codebook: {
            node: {
              [PERSON]: {
                ...person,
                label: {
                  en: `{${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: shown })}}`,
                },
                dynamicAttributes: {
                  [shown]: {
                    name: 'Shown',
                    type: 'number',
                    value: { number: 3 },
                  },
                  [spare]: {
                    name: 'Spare',
                    type: 'number',
                    value: { number: 3 },
                  },
                },
              },
            },
            interview: {
              dynamicAttributes: {
                [testVariableId('interview dynamic attribute')]: {
                  name: 'Study',
                  type: 'number',
                  value: { number: 3 },
                },
              },
            },
          },
        }),
      );

      expect(result.names).toEqual(['Unused variable', 'Spare', 'Study']);
    });
  });

  describe('getHasUnusedVariables()', () => {
    it('is true when there is at least one unused variable', () => {
      expect(getHasUnusedVariables(buildState())).toBe(true);
    });
  });
});
