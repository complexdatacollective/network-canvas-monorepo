import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DownloadRefusedError,
  UnresolvedAssetsError,
} from '@codaco/protocol-builder-core/download/bundleProtocol';
import {
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';

import type { StoredAsset } from '../assetDB';
import {
  bundleLegacyProtocol,
  bundleStoredProtocol,
  downloadProtocolAsNetcanvas,
} from '../downloadNetcanvas';
import type { LegacyStoredProtocolRow } from '../legacyProtocolLibrary';

const getAssetById = vi.fn();

vi.mock('../assetUtils', () => ({
  getAssetById: (...args: unknown[]) => getAssetById(...args),
}));

const readLegacyProtocolSnapshot = vi.fn();

vi.mock('../legacyProtocolLibrary', () => ({
  readLegacyProtocolSnapshot: (...args: unknown[]) =>
    readLegacyProtocolSnapshot(...args),
}));

const protocolWithPhoto: CurrentProtocol = {
  name: 'test',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: { node: {}, edge: {}, ego: {} },
  assetManifest: {
    'id-1': { type: 'image', source: 'photo.jpg', name: 'Photo' },
  },
};

describe('bundleStoredProtocol', () => {
  beforeEach(() => {
    getAssetById.mockReset();
  });

  it('reads the files stored under the protocol’s own id', async () => {
    getAssetById.mockResolvedValue({ data: new Blob(['photo bytes']) });

    const blob = await bundleStoredProtocol(protocolWithPhoto, 'protocol-1');

    expect(getAssetById).toHaveBeenCalledWith('id-1', 'protocol-1');
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(await zip.file('assets/id-1.jpg')?.async('string')).toBe(
      'photo bytes',
    );
  });

  it('names a file that is not stored', async () => {
    getAssetById.mockResolvedValue(undefined);

    await expect(bundleStoredProtocol(protocolWithPhoto)).rejects.toEqual(
      new UnresolvedAssetsError(['Photo']),
    );
  });

  it('refuses a file whose stored data is a string', async () => {
    getAssetById.mockResolvedValue({ data: 'not-a-blob' });

    await expect(bundleStoredProtocol(protocolWithPhoto)).rejects.toMatchObject(
      { assetNames: ['Photo'] },
    );
  });
});

describe('downloadProtocolAsNetcanvas', () => {
  it('passes a refusal through unwrapped, so its caller can describe it', async () => {
    const localization = { defaultLocale: 'ja', locales: ['ja'] };
    const refused: CurrentProtocol = {
      ...protocolWithPhoto,
      localization,
      stages: [
        createDefaultFinishSessionStage({
          id: ProtocolObjectIdSchema.parse(
            '51e42ee4-031b-440d-88f4-b04f55409dd6',
          ),
          localization,
        }),
      ],
    };

    await expect(
      downloadProtocolAsNetcanvas(refused, 'Japanese'),
    ).rejects.toBeInstanceOf(DownloadRefusedError);
  });
});

describe('bundleLegacyProtocol', () => {
  const legacyRow = (assetManifest: unknown): LegacyStoredProtocolRow =>
    ({
      id: 'legacy-1',
      name: 'Schema 8 study',
      schemaVersion: 8,
      createdAt: 1,
      updatedAt: 2,
      // No localization and no finish stage: a schema 8 document has neither.
      protocol: {
        schemaVersion: 8,
        codebook: { node: {} },
        stages: [{ id: 's1', type: 'Information' }],
        assetManifest,
      },
    }) as unknown as LegacyStoredProtocolRow;

  const legacyAsset = (assetId: string, bytes: string): StoredAsset => ({
    id: `legacy-1::${assetId}`,
    assetId,
    protocolId: 'legacy-1',
    name: `${assetId}.png`,
    data: new Blob([bytes]),
  });

  // What Architect 8's library holds now, read in one transaction.
  const stored = (row: LegacyStoredProtocolRow, assets: StoredAsset[] = []) => {
    readLegacyProtocolSnapshot.mockResolvedValue({ row, assets });
    return row;
  };

  beforeEach(() => {
    getAssetById.mockReset();
    readLegacyProtocolSnapshot.mockReset();
  });

  it('bundles the document as stored, with resources read from Architect 8’s library', async () => {
    const row = stored(
      legacyRow({
        a1: { type: 'image', source: 'map.png', name: 'Map' },
        key: { type: 'apikey', name: 'Mapbox', value: 'pk.123' },
      }),
      [legacyAsset('a1', 'map bytes')],
    );

    const zip = await JSZip.loadAsync(
      await (await bundleLegacyProtocol(row)).arrayBuffer(),
    );

    expect(readLegacyProtocolSnapshot).toHaveBeenCalledWith('legacy-1');
    expect(getAssetById).not.toHaveBeenCalled();
    const written = JSON.parse(
      await zip.file('protocol.json')!.async('string'),
    ) as { schemaVersion: number; assetManifest: Record<string, unknown> };
    expect(written.schemaVersion).toBe(8);
    expect(written.assetManifest).toEqual({
      a1: { type: 'image', source: 'a1.png', name: 'Map' },
      key: { type: 'apikey', name: 'Mapbox', value: 'pk.123' },
    });
    expect(await zip.file('assets/a1.png')!.async('string')).toBe('map bytes');
  });

  // A stored document is parsed JSON, so `__proto__` can be an asset ID of
  // its own there.
  it('keeps a resource whose ID is __proto__', async () => {
    const row = stored(
      legacyRow(
        JSON.parse(
          '{"__proto__": {"type": "image", "source": "map.png", "name": "Map"}}',
        ),
      ),
      [legacyAsset('__proto__', 'map bytes')],
    );

    const zip = await JSZip.loadAsync(
      await (await bundleLegacyProtocol(row)).arrayBuffer(),
    );

    const written = JSON.parse(
      await zip.file('protocol.json')!.async('string'),
    ) as { assetManifest: Record<string, unknown> };
    expect(Object.keys(written.assetManifest)).toEqual(['__proto__']);
    expect(await zip.file('assets/__proto__.png')!.async('string')).toBe(
      'map bytes',
    );
  });

  // Architect 8, open in another tab, can save the protocol between the
  // library listing it and the researcher choosing Download.
  it('bundles the protocol as stored now, not as it was listed', async () => {
    const listed = legacyRow({
      old: { type: 'image', source: 'old.png', name: 'Old map' },
    });
    stored(
      legacyRow({ a2: { type: 'image', source: 'new.png', name: 'New map' } }),
      [legacyAsset('a2', 'new bytes')],
    );

    const zip = await JSZip.loadAsync(
      await (await bundleLegacyProtocol(listed)).arrayBuffer(),
    );

    const written = JSON.parse(
      await zip.file('protocol.json')!.async('string'),
    ) as { assetManifest: Record<string, unknown> };
    expect(written.assetManifest).toEqual({
      a2: { type: 'image', source: 'a2.png', name: 'New map' },
    });
    expect(Object.keys(zip.files).toSorted()).toEqual([
      'assets/',
      'assets/a2.png',
      'protocol.json',
    ]);
  });

  it('fails when the protocol has left Architect 8’s library', async () => {
    readLegacyProtocolSnapshot.mockResolvedValue(undefined);

    await expect(bundleLegacyProtocol(legacyRow(undefined))).rejects.toThrow();
  });

  it('refuses, naming them, when resources are missing from that library', async () => {
    const row = stored(
      legacyRow({ a1: { type: 'image', source: 'map.png', name: 'Map' } }),
    );

    await expect(bundleLegacyProtocol(row)).rejects.toEqual(
      new UnresolvedAssetsError(['Map']),
    );
  });

  it('refuses a manifest entry it cannot read rather than writing it half-formed', async () => {
    const row = stored(legacyRow({ broken: { name: 'Broken' } }));

    await expect(bundleLegacyProtocol(row)).rejects.toBeInstanceOf(
      UnresolvedAssetsError,
    );
  });

  it('bundles a protocol with no resources', async () => {
    const row = stored(legacyRow(undefined));

    const zip = await JSZip.loadAsync(
      await (await bundleLegacyProtocol(row)).arrayBuffer(),
    );

    expect(Object.keys(zip.files)).toEqual(['protocol.json']);
  });
});
