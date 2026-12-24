import { describe, expect, it } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import type { RootState } from '~/ducks/modules/root';
import { buildMapboxToken } from '~/templates/__tests__/buildMapboxToken';
import {
  protocolShowingUnplacedLayout,
  protocolWithReachableLayouts,
  SHOWN_ONLY_LAYOUT,
} from '~/templates/__tests__/layoutReadFixtures';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';
import {
  RETIRED_MAPBOX_TOKEN_IDS,
  TESTING_MAPBOX_TOKEN,
} from '~/templates/testingMapboxToken';

import {
  getHasUnusedAssets,
  getHasUnusedVariables,
  getUnreachableLayoutReads,
  getUnusedAssets,
  getUnusedVariables,
  getUsesRetiredMapboxToken,
  getUsesTestingMapboxToken,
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

  describe('getUsesTestingMapboxToken()', () => {
    it('is true when an apikey asset holds the testing token', () => {
      const state = buildState({
        assetManifest: {
          token: {
            id: 'token',
            type: 'apikey',
            name: 'Mapbox token (testing only)',
            value: TESTING_MAPBOX_TOKEN,
          },
        },
      });

      expect(getUsesTestingMapboxToken(state)).toBe(true);
    });

    it('is false when an apikey asset holds a different token', () => {
      const state = buildState({
        assetManifest: {
          token: {
            id: 'token',
            type: 'apikey',
            name: 'My token',
            value: 'pk.some.other.token',
          },
        },
      });

      expect(getUsesTestingMapboxToken(state)).toBe(false);
    });

    it('is false when the protocol has no apikey assets', () => {
      const state = buildState({ assetManifest: {} });
      expect(getUsesTestingMapboxToken(state)).toBe(false);
    });

    it('is false for a retired testing token: the match is exact, not historical', () => {
      const state = buildState({
        assetManifest: {
          token: {
            id: 'token',
            type: 'apikey',
            name: 'Mapbox token (testing only)',
            value: buildMapboxToken(RETIRED_MAPBOX_TOKEN_IDS[0]),
          },
        },
      });

      expect(getUsesTestingMapboxToken(state)).toBe(false);
    });
  });

  describe('getUsesRetiredMapboxToken()', () => {
    // A protocol created from the template before the 2026-09-02 rotation
    // still carries the token that was revoked that day. Rebuilt from its id
    // at runtime so the revoked token is never written into the repository.
    const withApiKey = (value: string) =>
      buildState({
        assetManifest: {
          token: {
            id: 'token',
            type: 'apikey',
            name: 'Mapbox token (testing only)',
            value,
          },
        },
      });

    it('is true when an apikey asset holds a retired testing token', () => {
      expect(RETIRED_MAPBOX_TOKEN_IDS.length).toBeGreaterThan(0);
      for (const id of RETIRED_MAPBOX_TOKEN_IDS) {
        expect(
          getUsesRetiredMapboxToken(withApiKey(buildMapboxToken(id))),
        ).toBe(true);
      }
    });

    it('is false for a token of this account whose id is not retired', () => {
      const state = withApiKey(buildMapboxToken('cmnotretired000000000000'));

      expect(getUsesRetiredMapboxToken(state)).toBe(false);
      expect(getUsesTestingMapboxToken(state)).toBe(false);
    });

    it('is false for the current testing token', () => {
      expect(getUsesRetiredMapboxToken(withApiKey(TESTING_MAPBOX_TOKEN))).toBe(
        false,
      );
    });

    it('reports neither retired nor testing for a token that is neither', () => {
      const state = withApiKey('pk.some.other.token');

      expect(getUsesRetiredMapboxToken(state)).toBe(false);
      expect(getUsesTestingMapboxToken(state)).toBe(false);
    });

    it('ignores a retired token string on an asset that is not an apikey', () => {
      const state = buildState({
        assetManifest: {
          note: {
            id: 'note',
            type: 'image',
            name: 'Not a key',
            value: buildMapboxToken(RETIRED_MAPBOX_TOKEN_IDS[0]),
          },
        },
      });

      expect(getUsesRetiredMapboxToken(state)).toBe(false);
    });

    it('is false when the protocol has no apikey assets', () => {
      expect(getUsesRetiredMapboxToken(buildState({ assetManifest: {} }))).toBe(
        false,
      );
    });
  });

  describe('getUnreachableLayoutReads()', () => {
    const DEV_PERSON = templateTypeId(developmentProtocol, 'node', 'person');

    it('reports a stage that shows a layout no stage places its node types in', () => {
      const {
        protocol: showing,
        narrativeId,
        presetIds,
      } = protocolShowingUnplacedLayout();

      expect(getUnreachableLayoutReads(buildState({ ...showing }))).toEqual([
        {
          stageId: narrativeId,
          presetId: presetIds[0],
          layoutId: SHOWN_ONLY_LAYOUT.id,
          nodeTypes: [DEV_PERSON],
        },
      ]);
    });

    it('reports nothing when a stage places every type a stage shows', () => {
      expect(
        getUnreachableLayoutReads(
          buildState({ ...protocolWithReachableLayouts() }),
        ),
      ).toEqual([]);
    });

    it('reports the shown layout once no stage places people in it', () => {
      const unplaced = protocolWithReachableLayouts();
      for (const stage of unplaced.stages) {
        if (stage.type === 'Sociogram' || stage.type === 'NetworkComposer') {
          stage.layout = SHOWN_ONLY_LAYOUT.id;
        }
      }

      expect(
        getUnreachableLayoutReads(buildState({ ...unplaced })),
      ).not.toEqual([]);
    });
  });
});
