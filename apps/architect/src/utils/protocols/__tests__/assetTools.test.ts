import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getAssetById } from '~/utils/assetUtils';

import {
  getGeoJsonVariables,
  getNetworkColumns,
  getNetworkVariables,
  readGeoJsonFeatureProperties,
  validateAsset,
} from '../assetTools';
import { EndpointRuleAssetError } from '../endpointRuleAssetError';

vi.mock('~/utils/assetUtils', () => ({
  getAssetById: vi.fn(),
}));

const mockedGetAssetById = vi.mocked(getAssetById);

const asBlobAsset = (geoJson: unknown) =>
  ({ data: new Blob([JSON.stringify(geoJson)]) }) as unknown as Awaited<
    ReturnType<typeof getAssetById>
  >;

describe('getGeoJsonVariables', () => {
  beforeEach(() => {
    mockedGetAssetById.mockReset();
  });

  it('unions property keys across all features', async () => {
    mockedGetAssetById.mockResolvedValue(
      asBlobAsset({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { name: 'A' } },
          { type: 'Feature', properties: { name: 'B', code: '02' } },
        ],
      }),
    );

    await expect(getGeoJsonVariables('asset-1')).resolves.toEqual([
      'name',
      'code',
    ]);
  });

  it('returns keys even when only a later feature has properties', async () => {
    mockedGetAssetById.mockResolvedValue(
      asBlobAsset({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature' },
          { type: 'Feature', properties: {} },
          { type: 'Feature', properties: { region: 'north' } },
        ],
      }),
    );

    await expect(getGeoJsonVariables('asset-2')).resolves.toEqual(['region']);
  });

  it('returns an empty list when no feature has properties (degenerate case)', async () => {
    mockedGetAssetById.mockResolvedValue(
      asBlobAsset({
        type: 'FeatureCollection',
        features: [{ type: 'Feature' }, { type: 'Feature', properties: {} }],
      }),
    );

    await expect(getGeoJsonVariables('asset-3')).resolves.toEqual([]);
  });
});

const namedAsset = (name: string, text: string) =>
  ({ name, data: new Blob([text]) }) as unknown as Awaited<
    ReturnType<typeof getAssetById>
  >;

describe('getNetworkColumns', () => {
  beforeEach(() => {
    mockedGetAssetById.mockReset();
  });

  it('reads the headings of a CSV file in the order of the file, each with the type inferred from its values', async () => {
    mockedGetAssetById.mockResolvedValue(
      namedAsset('roster.csv', 'surname,age,born\nLovelace,36,1815-12-10\n'),
    );

    await expect(getNetworkColumns('roster')).resolves.toEqual([
      {
        heading: 'surname',
        inferredType: { type: 'text' },
        sampleValues: ['Lovelace'],
        storableTypes: [],
        optionValues: ['Lovelace'],
      },
      {
        heading: 'age',
        inferredType: { type: 'number' },
        sampleValues: ['36'],
        storableTypes: ['number', 'scalar'],
        optionValues: [36],
      },
      {
        heading: 'born',
        inferredType: { type: 'datetime', resolution: 'full' },
        sampleValues: ['1815-12-10'],
        storableTypes: ['datetime'],
        optionValues: ['1815-12-10'],
      },
    ]);
    await expect(getNetworkVariables('roster')).resolves.toEqual([
      'surname',
      'age',
      'born',
    ]);
  });

  it('reads the attribute names of a JSON network’s nodes, and not of its edges', async () => {
    mockedGetAssetById.mockResolvedValue(
      namedAsset(
        'network.json',
        JSON.stringify({
          nodes: [{ attributes: { name: 'Ada', age: 36 } }],
          edges: [{ from: 'a', to: 'b', attributes: { weight: 2 } }],
        }),
      ),
    );

    await expect(getNetworkVariables('network')).resolves.toEqual([
      'name',
      'age',
    ]);
  });

  it('reads nothing from a file whose name is not a data file’s', async () => {
    mockedGetAssetById.mockResolvedValue(namedAsset('picture.png', ''));

    await expect(getNetworkColumns('picture')).resolves.toBeNull();
  });
});

describe('readGeoJsonFeatureProperties', () => {
  it('returns the properties of every feature that has them', () => {
    const text = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { name: 'A' } },
        { type: 'Feature' },
        { type: 'Feature', properties: null },
        { type: 'Feature', properties: { name: 'B', code: '02' } },
      ],
    });

    expect(readGeoJsonFeatureProperties(text)).toEqual([
      { name: 'A' },
      { name: 'B', code: '02' },
    ]);
  });

  it.each([
    ['a file with no features', { type: 'FeatureCollection' }],
    ['features that are not a list', { features: { type: 'Feature' } }],
    ['a file that is not an object', [1, 2, 3]],
    ['null', null],
  ])('returns no rows for %s', (_label, geoJson) => {
    expect(readGeoJsonFeatureProperties(JSON.stringify(geoJson))).toEqual([]);
  });

  it('skips entries of the feature list that are not objects', () => {
    const text = JSON.stringify({
      features: [null, 'x', { properties: { name: 'A' } }],
    });

    expect(readGeoJsonFeatureProperties(text)).toEqual([{ name: 'A' }]);
  });
});

describe('validateAsset with the codebook edge type rules', () => {
  const codebook = {
    node: { person: { name: 'Person' }, org: { name: 'Organisation' } },
    edge: {
      worksAt: {
        directed: true as const,
        endpointRules: [{ sourceType: 'person', targetType: 'org' }],
      },
    },
  };
  const networkFile = (network: unknown) =>
    new File([JSON.stringify(network)], 'network.json', {
      type: 'application/json',
    });
  const node = (_uid: string, type?: string) => ({
    _uid,
    ...(type === undefined ? {} : { type }),
    attributes: { name: _uid },
  });
  const edge = (from: string, to: string, type?: string) => ({
    from,
    to,
    ...(type === undefined ? {} : { type }),
    attributes: {},
  });
  const refusedEdges = async (network: unknown) => {
    try {
      await validateAsset(networkFile(network), codebook);
      return [];
    } catch (error) {
      if (error instanceof EndpointRuleAssetError) return error.edges;
      throw error;
    }
  };

  it('refuses a network asset with an edge the rules forbid', async () => {
    await expect(
      refusedEdges({
        nodes: [node('a', 'person'), node('b', 'org')],
        edges: [edge('a', 'b', 'worksAt'), edge('b', 'a', 'worksAt')],
      }),
    ).resolves.toEqual([2]);
  });

  const refusal = async (network: unknown) => {
    try {
      await validateAsset(networkFile(network), codebook);
    } catch (error) {
      if (error instanceof EndpointRuleAssetError) return error.problems;
      throw error;
    }
    return [];
  };

  it('accepts repeated edges whose type is not a codebook edge type', async () => {
    await expect(
      refusedEdges({
        nodes: [node('a', 'person'), node('b', 'org')],
        edges: [
          edge('a', 'b', 'friend'),
          edge('a', 'b', 'friend'),
          edge('a', 'a', 'friend'),
        ],
      }),
    ).resolves.toEqual([]);
  });

  it('gives each refused edge its position in the file, counting the edges left out', async () => {
    await expect(
      refusedEdges({
        nodes: [node('a', 'person'), node('b', 'org')],
        edges: [
          edge('b', 'a'),
          edge('a', 'b', 'worksAt'),
          edge('b', 'a', 'worksAt'),
        ],
      }),
    ).resolves.toEqual([3]);
  });

  it('names what is wrong with each refused edge', async () => {
    await expect(
      refusal({
        nodes: [{ ...node('a', 'person'), type: 'person' }, node('b', 'org')],
        edges: [
          edge('a', 'b', 'worksAt'),
          edge('a', 'a', 'worksAt'),
          edge('a', 'b', 'worksAt'),
          edge('b', 'a', 'worksAt'),
        ],
      }),
    ).resolves.toEqual([
      { edge: 2, kind: 'selfLoop' },
      {
        edge: 2,
        kind: 'endpointTypesNotAllowed',
        source: 'Person',
        target: 'Person',
      },
      { edge: 3, kind: 'duplicate', original: 1 },
      {
        edge: 4,
        kind: 'endpointTypesNotAllowed',
        source: 'Organisation',
        target: 'Person',
      },
    ]);
  });

  it('accepts a network asset without typed edges', async () => {
    await expect(
      refusedEdges({
        nodes: [node('a', 'person'), node('b', 'org')],
        edges: [edge('b', 'a'), edge('b', 'a')],
      }),
    ).resolves.toEqual([]);
  });

  it('accepts an asset whose nodes carry no type', async () => {
    await expect(
      refusedEdges({
        nodes: [node('a'), node('b')],
        edges: [edge('b', 'a', 'worksAt')],
      }),
    ).resolves.toEqual([]);
  });

  it('reports a missing endpoint only when nodes carry _uid', async () => {
    await expect(
      refusedEdges({
        nodes: [node('a', 'person')],
        edges: [edge('a', 'gone', 'worksAt')],
      }),
    ).resolves.toEqual([1]);
    await expect(
      refusedEdges({
        nodes: [{ type: 'person', attributes: { name: 'a' } }],
        edges: [edge('a', 'gone', 'worksAt')],
      }),
    ).resolves.toEqual([]);
  });
});
