import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import { parseIssues } from '../../../__tests__/schemaIssues.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

/**
 * Cross-reference conformance for refinements that cannot be expressed in the
 * static schema: asset-manifest references, prompt-variable type binding, and
 * filter-rule operator/value/ego constraints across every filter location.
 */
describe('Cross-reference conformance', () => {
  describe('Canvas background image assets', () => {
    const narrativeProtocol = (
      image: string,
      assetManifest?: Record<string, unknown>,
    ) => {
      const base = createBaseProtocol();
      return {
        ...base,
        ...(assetManifest ? { assetManifest } : {}),
        stages: [
          {
            id: 'narrative1',
            type: 'Narrative',
            label: localized('Narrative'),
            subject: { entity: 'node', type: 'person' },
            background: { image },
            presets: [
              {
                id: 'preset1',
                label: localized('Overview'),
                layoutVariable: 'layoutPosition',
              },
            ],
          },
        ],
      };
    };

    it('accepts a Narrative background referencing an image asset', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          narrativeProtocol('background-image', {
            'background-image': {
              id: 'background-image',
              type: 'image',
              name: 'Background',
              source: 'background.svg',
            },
          }),
        ),
      );
      expect(result.success).toBe(true);
    });

    it('rejects a Narrative background absent from the manifest', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(narrativeProtocol('missing-image')),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((candidate) =>
          candidate.message.includes(
            "The background image of this stage is not one of the protocol's resources. Choose another image.",
          ),
        );
        expect(issue?.path).toEqual(['stages', 0, 'background', 'image']);
      }
    });

    it('rejects a Narrative background referencing a non-image asset', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(
          narrativeProtocol('roster-asset', {
            'roster-asset': {
              id: 'roster-asset',
              type: 'network',
              name: 'Roster',
              source: 'roster.csv',
            },
          }),
        ),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find((candidate) =>
          candidate.message.includes(
            'The background image of this stage must be an image, but "Roster" is not an image. Choose another image.',
          ),
        );
        expect(issue?.path).toEqual(['stages', 0, 'background', 'image']);
      }
    });
  });

  describe('NameGeneratorRoster dataSource', () => {
    const rosterProtocol = (dataSource: string) => {
      const base = createBaseProtocol();
      return {
        ...base,
        assetManifest: {
          networkAsset: {
            id: 'networkAsset',
            type: 'network' as const,
            name: 'roster.csv',
            source: 'roster.csv',
          },
          imageAsset: {
            id: 'imageAsset',
            type: 'image' as const,
            name: 'logo.png',
            source: 'logo.png',
          },
        },
        stages: [
          {
            id: 'roster1',
            type: 'NameGeneratorRoster',
            allAddedNotice: localized(
              'There is nothing left to add from this list.',
            ),
            label: localized('Roster'),
            subject: { entity: 'node', type: 'person' },
            dataSource,
            columnMapping: [{ column: 'name', variable: 'name' }],
            panelTitle: localized('Available to add'),
            prompts: [{ id: 'p1', text: localized('Pick someone') }],
          },
        ],
      };
    };

    it('accepts a dataSource referencing a network asset (control)', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(rosterProtocol('networkAsset')),
      );
      expect(result.success).toBe(true);
    });

    it('rejects dataSource referencing a non-network asset type', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(rosterProtocol('imageAsset')),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.dataSource',
          code: 'custom',
          message:
            'The roster of this stage must be a network data file, but "logo.png" is not one. Choose another data file.',
        },
      ]);
    });

    it("rejects dataSource of 'existing'", () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(rosterProtocol('existing')),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.dataSource',
          code: 'custom',
          message:
            "The roster of this stage is not one of the protocol's resources. Choose another data file.",
        },
      ]);
    });

    it('rejects dataSource referencing a missing asset id', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(rosterProtocol('missingId')),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.dataSource',
          code: 'custom',
          message:
            "The roster of this stage is not one of the protocol's resources. Choose another data file.",
        },
      ]);
    });
  });

  describe('Geospatial asset and prompt cross-references', () => {
    const geoProtocol = (overrides: {
      tokenAssetId?: string;
      dataSourceAssetId?: string;
      promptVariable?: string;
    }) => {
      const base = createBaseProtocol();
      return {
        ...base,
        codebook: {
          ...base.codebook,
          node: {
            ...base.codebook.node,
            person: {
              ...base.codebook.node.person,
              variables: {
                ...base.codebook.node.person.variables,
                homeLocation: {
                  name: 'Home',
                  type: 'location',
                },
              },
            },
          },
        },
        assetManifest: {
          tokenAsset: {
            id: 'tokenAsset',
            type: 'apikey' as const,
            name: 'k',
            value: 'pk.abc',
          },
          geoAsset: {
            id: 'geoAsset',
            type: 'geojson' as const,
            name: 'map.geojson',
            source: 'map.geojson',
          },
        },
        stages: [
          {
            id: 'geo1',
            type: 'Geospatial',
            outsideAreasLabel: localized('Outside Selectable Areas'),
            label: localized('Map'),
            subject: { entity: 'node', type: 'person' },
            mapOptions: {
              tokenAssetId: overrides.tokenAssetId ?? 'tokenAsset',
              style: 'mapbox://styles/mapbox/standard',
              center: [0, 0],
              initialZoom: 5,
              dataSourceAssetId: overrides.dataSourceAssetId ?? 'geoAsset',
              color: 'ord-color-seq-1',
              targetFeatureProperty: 'name',
            },
            prompts: [
              {
                id: 'gp1',
                text: localized('Pick a place'),
                variable: overrides.promptVariable ?? 'homeLocation',
              },
            ],
          },
        ],
      };
    };

    it('accepts correct asset references and a location prompt variable (control)', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(geoProtocol({})),
      );
      expect(result.success).toBe(true);
    });

    it('rejects tokenAssetId that is missing from the manifest', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(geoProtocol({ tokenAssetId: 'missing' })),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.mapOptions.tokenAssetId',
          code: 'custom',
          message:
            "The map API key of this stage is not one of the protocol's resources. Choose another resource.",
        },
      ]);
    });

    it('rejects tokenAssetId resolving to a non-apikey asset', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(geoProtocol({ tokenAssetId: 'geoAsset' })),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.mapOptions.tokenAssetId',
          code: 'custom',
          message:
            'The map API key of this stage must be an API key, but "map.geojson" is not. Choose another resource.',
        },
      ]);
    });

    it('rejects dataSourceAssetId that is missing from the manifest', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(geoProtocol({ dataSourceAssetId: 'missing' })),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.mapOptions.dataSourceAssetId',
          code: 'custom',
          message:
            "The map data of this stage is not one of the protocol's resources. Choose another resource.",
        },
      ]);
    });

    it('rejects dataSourceAssetId resolving to an apikey asset', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(geoProtocol({ dataSourceAssetId: 'tokenAsset' })),
      );
      expect(parseIssues(result)).toEqual([
        {
          path: 'stages.0.mapOptions.dataSourceAssetId',
          code: 'custom',
          message:
            'The map data of this stage must be a GeoJSON or network data file, but "k" is not. Choose another resource.',
        },
      ]);
    });

    it('rejects a geospatial prompt variable that is not type location', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(geoProtocol({ promptVariable: 'age' })),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) => i.message.includes('location')),
        ).toBe(true);
      }
    });
  });

  describe('Bin prompt variable types', () => {
    it('accepts an OrdinalBin prompt bound to an ordinal variable (control)', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'ob1',
            type: 'OrdinalBin',
            label: localized('Ordinal'),
            subject: { entity: 'node', type: 'person' },
            prompts: [
              {
                id: 'p1',
                text: localized('rank'),
                variable: 'strength',
                color: 'ord-color-seq-1',
              },
            ],
          },
        ],
      };
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });

    it('rejects an OrdinalBin prompt bound to a non-ordinal variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'ob1',
            type: 'OrdinalBin',
            label: localized('Ordinal'),
            subject: { entity: 'node', type: 'person' },
            prompts: [
              {
                id: 'p1',
                text: localized('rank'),
                variable: 'category',
                color: 'ord-color-seq-1',
              },
            ],
          },
        ],
      };
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) => i.message.includes('ordinal')),
        ).toBe(true);
      }
    });

    it('accepts a CategoricalBin prompt bound to a categorical variable (control)', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'cb1',
            type: 'CategoricalBin',
            label: localized('Categorical'),
            subject: { entity: 'node', type: 'person' },
            prompts: [
              { id: 'p1', text: localized('group'), variable: 'category' },
            ],
          },
        ],
      };
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });

    it('rejects a CategoricalBin prompt bound to a non-categorical variable', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            id: 'cb1',
            type: 'CategoricalBin',
            label: localized('Categorical'),
            subject: { entity: 'node', type: 'person' },
            prompts: [
              { id: 'p1', text: localized('group'), variable: 'strength' },
            ],
          },
        ],
      };
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) => i.message.includes('categorical')),
        ).toBe(true);
      }
    });
  });

  describe('Operator/value-type validation across filter locations', () => {
    const stageWith = (filterLocation: 'skipLogic' | 'panel') => {
      const base = createBaseProtocol();
      // numeric operator (GREATER_THAN) with a string value is invalid for a
      // number variable — should be caught wherever the filter lives.
      const badFilter = {
        join: 'OR' as const,
        rules: [
          {
            id: 'r1',
            type: 'node' as const,
            options: {
              type: 'person',
              attribute: 'age',
              operator: 'GREATER_THAN' as const,
              value: 'not-a-number',
            },
          },
        ],
      };

      if (filterLocation === 'skipLogic') {
        return {
          ...base,
          stages: [
            {
              ...base.stages[0],
              skipLogic: { action: 'SHOW' as const, filter: badFilter },
            },
          ],
        };
      }

      return {
        ...base,
        stages: [
          {
            id: 'panelStage',
            type: 'NameGenerator',
            label: localized('Panels'),
            subject: { entity: 'node', type: 'person' },
            form: {
              title: localized('Add person'),
              fields: [
                {
                  id: 'field-1',
                  variable: 'name',
                  prompt: localized('Enter name'),
                },
              ],
            },
            prompts: [{ id: 'p1', text: localized('who') }],
            panels: [
              {
                id: 'panel1',
                title: localized('Panel'),
                dataSource: 'existing',
                filter: badFilter,
              },
            ],
          },
        ],
      };
    };

    it('rejects a numeric operator with a string value in skipLogic.filter', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(stageWith('skipLogic')),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) =>
            i.message.includes('requires a numeric value'),
          ),
        ).toBe(true);
      }
    });

    it('rejects a numeric operator with a string value in a panel filter', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(stageWith('panel')),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) =>
            i.message.includes('requires a numeric value'),
          ),
        ).toBe(true);
      }
    });
  });

  describe('Ego rules in stage node/edge filters', () => {
    const stageFilterRule = (ruleType: 'node' | 'ego') => {
      const base = createBaseProtocol();
      return {
        ...base,
        stages: [
          {
            id: 'sociogram1',
            type: 'Sociogram',
            label: localized('Sociogram'),
            subject: { entity: 'node', type: 'person' },
            background: { concentricCircles: 4 },
            filter: {
              join: 'OR' as const,
              rules: [
                {
                  id: 'r1',
                  type: ruleType,
                  options: {
                    ...(ruleType === 'node' ? { type: 'person' } : {}),
                    attribute: ruleType === 'ego' ? 'egoName' : 'name',
                    operator: 'EXISTS' as const,
                  },
                },
              ],
            },
            prompts: [
              {
                id: 'socPrompt1',
                text: localized('Position nodes'),
                layout: { layoutVariable: 'layoutPosition' },
              },
            ],
          },
        ],
      };
    };

    it('accepts a node rule in a stage filter (control)', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(stageFilterRule('node')),
      );
      expect(result.success).toBe(true);
    });

    it('rejects an ego rule inside a stage node/edge filter', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(stageFilterRule('ego')),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) =>
            i.message.toLowerCase().includes('ego'),
          ),
        ).toBe(true);
      }
    });

    it('accepts an ego rule inside skipLogic.filter', () => {
      const base = createBaseProtocol();
      const protocol = {
        ...base,
        stages: [
          {
            ...base.stages[0],
            skipLogic: {
              action: 'SHOW' as const,
              filter: {
                join: 'OR' as const,
                rules: [
                  {
                    id: 'r1',
                    type: 'ego' as const,
                    options: {
                      attribute: 'egoName',
                      operator: 'EXISTS' as const,
                    },
                  },
                ],
              },
            },
          },
        ],
      };
      const result = ProtocolSchemaV9.safeParse(withFinishStage(protocol));
      expect(result.success).toBe(true);
    });
  });

  describe('Attribute-less ego type-level rules', () => {
    const egoTypeRuleProtocol = (withAttribute: boolean) => {
      const base = createBaseProtocol();
      return {
        ...base,
        stages: [
          {
            ...base.stages[0],
            skipLogic: {
              action: 'SHOW' as const,
              filter: {
                join: 'OR' as const,
                rules: [
                  withAttribute
                    ? {
                        id: 'r1',
                        type: 'ego' as const,
                        options: {
                          attribute: 'egoName',
                          operator: 'EXISTS' as const,
                        },
                      }
                    : {
                        id: 'r1',
                        type: 'ego' as const,
                        options: { operator: 'EXISTS' as const },
                      },
                ],
              },
            },
          },
        ],
      };
    };

    it('accepts an ego attribute-level EXISTS rule in skipLogic (control)', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(egoTypeRuleProtocol(true)),
      );
      expect(result.success).toBe(true);
    });

    it('rejects an attribute-less ego type-level rule', () => {
      const result = ProtocolSchemaV9.safeParse(
        withFinishStage(egoTypeRuleProtocol(false)),
      );
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((i) =>
            i.message.toLowerCase().includes('ego'),
          ),
        ).toBe(true);
      }
    });
  });
});
