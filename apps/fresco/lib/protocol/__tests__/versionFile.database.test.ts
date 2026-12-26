import { Effect, Layer } from 'effect';
import { expect, it, vi } from 'vitest';

import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
} from '@codaco/protocol-validation';
import { prisma } from '~/lib/db';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import { readVersionFile } from '../versionFile';

const { readKeys } = vi.hoisted<{ readKeys: string[] }>(() => ({
  readKeys: [],
}));

vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        readAsset: (key) =>
          Effect.sync(() => {
            readKeys.push(key);
            if (key === 'unreadable') throw new Error('The storage failed');
            return new Uint8Array([1]);
          }),
      }),
    ),
}));

it.each([8, 9])(
  'reads no object that an API key names for a schema %i version',
  async (schemaVersion) => {
    const readAs = async (type: string) => {
      await prisma.protocol.deleteMany();
      await prisma.asset.deleteMany();
      readKeys.length = 0;
      const { id } = await prisma.protocol.create({
        data: {
          hash: 'hash',
          name: 'Study',
          schemaVersion,
          lastModified: new Date(),
          stages:
            schemaVersion === 9
              ? [
                  createDefaultFinishSessionStage({
                    id: createProtocolObjectId(),
                    localization: { defaultLocale: 'en', locales: ['en'] },
                  }),
                ]
              : [],
          codebook: {},
          assetManifest: {
            'backup.sql': {
              id: 'backup.sql',
              type: 'image',
              name: 'Picture',
              source: 'picture.png',
            },
          },
          assets: {
            create: {
              key: 'backup.sql',
              assetId: 'backup.sql',
              name: 'Picture',
              type,
              url: '',
              size: 1,
            },
          },
        },
      });
      return readVersionFile(id);
    };

    expect(await readAs('image')).toMatchObject({ status: 'ok' });
    expect(readKeys).toEqual(['backup.sql']);

    expect(await readAs('apikey')).toEqual({
      status: 'missingFiles',
      names: ['Picture'],
    });
    expect(readKeys).toEqual([]);
  },
);

it('does not call a file missing when the storage fails', async () => {
  const picture = (id: string) => ({
    id,
    type: 'image',
    name: `Picture ${id}`,
    source: `${id}.png`,
  });
  const { id } = await prisma.protocol.create({
    data: {
      hash: 'hash of two pictures',
      name: 'Study of two pictures',
      schemaVersion: 8,
      lastModified: new Date(),
      stages: [],
      codebook: {},
      assetManifest: {
        absent: picture('absent'),
        unreadable: picture('unreadable'),
      },
      assets: {
        create: {
          key: 'unreadable',
          assetId: 'unreadable',
          name: 'Picture unreadable',
          type: 'image',
          url: '',
          size: 1,
        },
      },
    },
  });
  await expect(readVersionFile(id)).rejects.toThrow('The storage failed');
});
