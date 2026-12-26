import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import type { EditorResources } from '../../host/editorHost.ts';
import {
  collectPreviewRosterData,
  makeRosterAssetResolver,
} from '../previewRosterData.ts';

const readBlob = vi.fn<EditorResources['readBlob']>();

const PEOPLE_CSV = 'Name,Age\nAda,36\nGrace,45\nAlan,41\n';

const createObjectURL = vi.fn((_blob: unknown) => 'blob:roster');
const revokeObjectURL = vi.fn();

function csvBlob(): Blob {
  return new Blob([PEOPLE_CSV], { type: 'text/csv' });
}

const PERSON = testTypeId('person');
const VAR_NAME = testVariableId('var-name');

function makeProtocol(
  overrides: Partial<CurrentProtocol> = {},
): CurrentProtocol {
  return {
    name: 'T',
    description: '',
    schemaVersion: 9,
    stages: [],
    codebook: {
      node: {
        [PERSON]: {
          variables: {
            [VAR_NAME]: { name: 'Name', type: 'text' },
            [testVariableId('var-age')]: { name: 'Age', type: 'number' },
          },
        },
      },
      edge: {},
      ego: {},
    },
    assetManifest: {
      roster: {
        id: 'roster',
        type: 'network',
        name: 'People',
        source: 'people.csv',
      },
    },
    ...overrides,
  } as unknown as CurrentProtocol;
}

const rosterStage = {
  id: 'stage-ngr',
  label: 'Roster',
  type: 'NameGeneratorRoster',
  allAddedNotice: { en: 'There is nothing left to add from this list.' },
  subject: { entity: 'node', types: [PERSON] },
  dataSource: 'roster',
  // Only the Name column is mapped, so Age is not stored on the nodes.
  columnMapping: [{ column: 'Name', variable: VAR_NAME }],
  prompts: [{ id: 'p1', text: 'Pick people' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  createObjectURL.mockReturnValue('blob:roster');
  // Subclass rather than spread so URL stays constructible (jsdom builds
  // `new URL(...)` internally); vi.unstubAllGlobals then restores it.
  class StubURL extends URL {}
  vi.stubGlobal(
    'URL',
    Object.assign(StubURL, { createObjectURL, revokeObjectURL }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(PEOPLE_CSV))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('makeRosterAssetResolver', () => {
  it('resolves a network asset to an object URL with the manifest source filename', async () => {
    readBlob.mockResolvedValue(csvBlob());

    const resolve = makeRosterAssetResolver(makeProtocol(), readBlob);
    const resolved = await resolve('roster');

    expect(resolved).not.toBeNull();
    expect(resolved!.url).toBe('blob:roster');
    expect(resolved!.sourceFileName).toBe('people.csv');
    expect(readBlob).toHaveBeenCalledWith('roster');

    resolved!.cleanup?.();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:roster');
  });

  it('returns null for a non-network manifest entry without touching the store', async () => {
    const protocol = makeProtocol({
      assetManifest: {
        roster: {
          id: 'roster',
          type: 'image',
          name: 'Logo',
          source: 'logo.png',
        },
      },
    } as unknown as Partial<CurrentProtocol>);

    const resolve = makeRosterAssetResolver(protocol, readBlob);

    expect(await resolve('roster')).toBeNull();
    expect(readBlob).not.toHaveBeenCalled();
  });

  it('returns null when the manifest has no entry for the asset', async () => {
    const protocol = makeProtocol({
      assetManifest: {},
    } as unknown as Partial<CurrentProtocol>);

    const resolve = makeRosterAssetResolver(protocol, readBlob);

    expect(await resolve('roster')).toBeNull();
    expect(readBlob).not.toHaveBeenCalled();
  });

  it('returns null when the asset is missing from the store', async () => {
    readBlob.mockResolvedValue(null);

    const resolve = makeRosterAssetResolver(makeProtocol(), readBlob);

    expect(await resolve('roster')).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('fails soft to null when the store lookup throws', async () => {
    readBlob.mockRejectedValue(new Error('storage unavailable'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const resolve = makeRosterAssetResolver(makeProtocol(), readBlob);

    expect(await resolve('roster')).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });
});

describe('collectPreviewRosterData', () => {
  it("builds external data keyed by stage from the protocol rosters, through each stage's column mapping", async () => {
    readBlob.mockResolvedValue(csvBlob());

    const protocol = makeProtocol({
      stages: [rosterStage],
    } as unknown as Partial<CurrentProtocol>);
    const result = await collectPreviewRosterData(protocol, readBlob);

    expect(result['stage-ngr']).toHaveLength(3);
    const [first] = result['stage-ngr']!;
    expect(first!.type).toBe(PERSON);
    expect(first![entityAttributesProperty]).toEqual({ [VAR_NAME]: 'Ada' });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:roster');
  });

  it('returns {} when a roster asset cannot be resolved', async () => {
    readBlob.mockResolvedValue(null);

    const protocol = makeProtocol({
      stages: [rosterStage],
    } as unknown as Partial<CurrentProtocol>);
    const result = await collectPreviewRosterData(protocol, readBlob);

    expect(result).toEqual({});
  });

  it('fails soft to {} and logs when collection itself throws', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    // A draft stage engineered to throw the moment collection reads its `type`,
    // standing in for the half-built shapes previews can produce.
    const explodingStage = {
      id: 'boom',
      label: 'Boom',
      get type(): string {
        throw new Error('stage read failed');
      },
    };
    const protocol = makeProtocol({
      stages: [explodingStage],
    } as unknown as Partial<CurrentProtocol>);

    const result = await collectPreviewRosterData(protocol, readBlob);

    expect(result).toEqual({});
    expect(consoleError).toHaveBeenCalled();
  });
});
