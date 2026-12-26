import { createHash } from 'node:crypto';

import { Effect, Layer } from 'effect';
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  collectMigrationResources,
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  migrateProtocol,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import type { Prisma } from '~/lib/db/generated/client';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import { ensureAssetHashes } from '../assetHash';
import { readVersionDocument } from '../versionDocument';

const { readFromStorage, noFile } = vi.hoisted(() => ({
  noFile: new Error('No file'),
  readFromStorage: vi.fn<(key: string) => Promise<Uint8Array>>(),
}));

vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        readAsset: (key) =>
          Effect.tryPromise({
            try: () => readFromStorage(key),
            catch: (cause) =>
              new AssetStorageError({
                cause,
                userMessage: 'Failed',
                isMissing: cause === noFile,
              }),
          }),
      }),
    ),
}));

const files = new Map<string, Uint8Array>();
const utf8 = new TextEncoder();
const sha256Of = (text: string) =>
  createHash('sha256').update(text).digest('hex');

const LEGACY_STAGES = [
  {
    id: 'welcome',
    type: 'Information',
    label: 'Welcome',
    title: 'Welcome',
    items: [
      { id: 'picture', type: 'asset', content: 'asset-map', size: 'SMALL' },
    ],
  },
];

const storeAsset = (
  assetId: string,
  data: Partial<Prisma.AssetCreateInput> = {},
) =>
  prisma.asset.create({
    data: {
      key: `key-${assetId}`,
      assetId,
      name: `${assetId}.png`,
      type: 'image',
      url: '',
      size: 1,
      ...data,
    },
  });

const storeVersion = (data: Partial<Prisma.ProtocolCreateInput> = {}) =>
  prisma.protocol.create({
    data: {
      hash: 'hash',
      name: 'Uploaded file.netcanvas',
      description: 'About friends',
      schemaVersion: 8,
      lastModified: new Date('2026-01-02T03:04:05.678Z'),
      stages: LEGACY_STAGES,
      codebook: {},
      assets: { connect: [{ assetId: 'asset-map' }] },
      ...data,
    },
  });

const netcanvas = async (protocol: object) => {
  const zip = new JSZip();
  zip.file('protocol.json', JSON.stringify(protocol));
  return zip.generateAsync({ type: 'uint8array' });
};

const readOk = async (id: string) => {
  const read = await readVersionDocument(id);
  if (read.status !== 'ok') throw new Error(read.reason);
  return read;
};

beforeEach(async () => {
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  files.clear();
  readFromStorage.mockReset();
  readFromStorage.mockImplementation((key) => {
    const file = files.get(key);
    return file ? Promise.resolve(file) : Promise.reject(noFile);
  });
});

describe('the document of a version', () => {
  it('can be migrated when a schema 8 version has no original file', async () => {
    await storeAsset('asset-map');
    const { id } = await storeVersion();
    const before = await prisma.protocol.findUniqueOrThrow({ where: { id } });

    const { document, namesLost, assets } = await readOk(id);

    expect(namesLost).toBe(true);
    expect(assets.map(({ assetId }) => assetId)).toEqual(['asset-map']);
    expect(document).toMatchObject({
      name: 'Uploaded file',
      description: 'About friends',
      schemaVersion: 8,
      lastModified: '2026-01-02T03:04:05.678Z',
      assetManifest: {
        'asset-map': {
          name: 'asset-map.png',
          source: 'asset-map.png',
          type: 'image',
        },
      },
    });
    expect(document).not.toHaveProperty('localization');

    const migrated = migrateProtocol(
      document,
      9,
      await collectMigrationResources(document, [], ['asset-map']),
    );
    expect(migrated.schemaVersion).toBe(9);
    expect(migrated.assetManifest?.['asset-map']?.name).toBe('asset-map.png');

    // The names are only guesses, so they must not be kept as the real ones.
    expect(await prisma.protocol.findUniqueOrThrow({ where: { id } })).toEqual(
      before,
    );
  });

  it('takes the names from the original file, and keeps them without the value of a key', async () => {
    await storeAsset('asset-map', { name: 'f3a1.png' });
    await storeAsset('asset-token', {
      type: 'apikey',
      name: 'Token',
      value: 'secret-value',
    });
    files.set(
      'original',
      await netcanvas({
        name: 'Friends study',
        schemaVersion: 8,
        assetManifest: {
          'asset-map': {
            id: 'asset-map',
            type: 'image',
            name: 'Map of the town.png',
            source: 'f3a1.png',
          },
          'asset-token': {
            id: 'asset-token',
            type: 'apikey',
            name: 'Token',
            value: 'secret-value',
          },
        },
      }),
    );
    const { id } = await storeVersion({
      originalFileKey: 'original',
      assets: {
        connect: [{ assetId: 'asset-map' }, { assetId: 'asset-token' }],
      },
    });

    const first = await readOk(id);
    expect(first.namesLost).toBe(false);
    expect(first.document).toMatchObject({
      name: 'Friends study',
      stages: LEGACY_STAGES,
      assetManifest: {
        'asset-map': { name: 'Map of the town.png', source: 'f3a1.png' },
        'asset-token': { type: 'apikey', value: 'secret-value' },
      },
    });

    const row = await prisma.protocol.findUniqueOrThrow({ where: { id } });
    expect(row.name).toBe('Uploaded file.netcanvas');
    expect(row.ownName).toBe('Friends study');
    expect(row.assetManifest).toHaveProperty('asset-token');
    expect(JSON.stringify(row.assetManifest)).not.toContain('secret-value');

    const second = await readOk(id);
    expect(second).toEqual(first);
    expect(readFromStorage).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['is missing', undefined],
    ['is not a protocol file', utf8.encode('no archive')],
  ])('uses the stored resources when the original file %s', async (_, file) => {
    if (file) files.set('original', file);
    await storeAsset('asset-map');
    const { id } = await storeVersion({ originalFileKey: 'original' });

    const read = await readOk(id);

    expect(read.namesLost).toBe(true);
    expect(read.document).toHaveProperty(
      'assetManifest.asset-map.name',
      'asset-map.png',
    );
    const row = await prisma.protocol.findUniqueOrThrow({ where: { id } });
    expect(row.ownName).toBeNull();
    expect(row.assetManifest).toBeNull();
  });

  it('is unreadable while storage cannot give the original file, and gets the names later', async () => {
    await storeAsset('asset-map');
    const { id } = await storeVersion({ originalFileKey: 'original' });
    readFromStorage.mockRejectedValueOnce(new Error('No connection'));

    expect(await readVersionDocument(id)).toMatchObject({
      status: 'unreadable',
      canRetry: true,
    });

    files.set('original', await netcanvas({ name: 'Friends study' }));
    expect((await readOk(id)).document.name).toBe('Friends study');
  });

  it('has nothing to recover without files', async () => {
    const { id } = await storeVersion({ stages: [], assets: {} });
    expect((await readOk(id)).namesLost).toBe(false);
  });

  it('contains the languages and the shared wording of a schema 9 version', async () => {
    const localization = { defaultLocale: 'es', locales: ['es'] };
    const interfaceText = { navigation: { back: { es: 'Volver' } } };
    const finish = createDefaultFinishSessionStage({
      id: createProtocolObjectId(),
      localization,
    });
    const { id } = await storeVersion({
      schemaVersion: 9,
      ownName: 'Amigos',
      assetManifest: {},
      stages: [finish],
      assets: {},
      localization,
      interfaceText,
    });

    const read = await readOk(id);

    expect(read.document).toMatchObject({
      name: 'Amigos',
      localization,
      interfaceText,
    });
  });

  it('is unreadable when the stored design is damaged or there is no version', async () => {
    const { id } = await storeVersion({ stages: 'damaged', assets: {} });
    expect((await readVersionDocument(id)).status).toBe('unreadable');
    expect((await readVersionDocument('unknown')).status).toBe('unreadable');
  });
});

describe('ensureAssetHashes', () => {
  it('computes and stores each hash once, and leaves keys and lost files without one', async () => {
    files.set('key-a', utf8.encode('contents of a'));
    const stored = [
      await storeAsset('a'),
      await storeAsset('b', { sha256: 'known' }),
      await storeAsset('c', { type: 'apikey', value: 'secret' }),
      await storeAsset('lost'),
    ];

    const hashed = await ensureAssetHashes(stored);

    const expected = [sha256Of('contents of a'), 'known', null, null];
    expect(hashed.map(({ sha256 }) => sha256)).toEqual(expected);
    const rows = await prisma.asset.findMany({ orderBy: { assetId: 'asc' } });
    expect(rows.map(({ sha256 }) => sha256)).toEqual(expected);
    expect(rows[0]?.size).toBe('contents of a'.length);
    expect(hashed[0]?.size).toBe('contents of a'.length);
    expect(readFromStorage.mock.calls.map(([key]) => key).toSorted()).toEqual([
      'key-a',
      'key-lost',
    ]);

    readFromStorage.mockClear();
    await ensureAssetHashes(hashed.slice(0, 3));
    expect(readFromStorage).not.toHaveBeenCalled();
  });

  it('has one file in memory at a time', async () => {
    const stored = [];
    for (const id of ['a', 'b', 'c', 'd', 'e']) {
      stored.push(await storeAsset(id));
    }
    let reading = 0;
    let most = 0;
    readFromStorage.mockImplementation(async (key) => {
      reading += 1;
      most = Math.max(most, reading);
      await new Promise((resolve) => setTimeout(resolve, 10));
      reading -= 1;
      return utf8.encode(key);
    });

    const hashed = await ensureAssetHashes(stored);

    expect(hashed.map(({ sha256 }) => sha256)).toEqual(
      stored.map(({ key }) => sha256Of(key)),
    );
    expect(most).toBe(1);
  });
});
