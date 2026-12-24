import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  CurrentProtocolSchema,
  hashProtocol,
} from '@codaco/protocol-validation';
import {
  cleanupUploadedFiles,
  deleteProtocols,
  insertProtocol,
} from '~/actions/protocols';
import { addEvents } from '~/lib/activityFeed';
import { prisma } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';
import { lockProtocolHash, withLineageLock } from '~/lib/protocol/lineageLock';
import {
  recordUpload,
  sweepAfterResponse,
  sweepUnreferencedFiles,
} from '~/lib/storage/unreferencedFiles';

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    Promise.resolve({ user: { userId: 'u', username: 'ada' } }),
}));
vi.mock('~/lib/activityFeed', () => ({
  addEvent: vi.fn(),
  addEvents: vi.fn(),
}));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));
vi.mock('~/lib/storage/unreferencedFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/storage/unreferencedFiles')>()),
  sweepUnreferencedFiles: vi.fn(),
  sweepAfterResponse: vi.fn(),
}));

const localization = { defaultLocale: 'en', locales: ['en'] };
const protocol = CurrentProtocolSchema.parse(
  withInterfaceText({
    schemaVersion: 9,
    name: 'Fixture',
    lastModified: '2026-09-05T00:00:00.000Z',
    stages: [
      createDefaultFinishSessionStage({
        id: createProtocolObjectId(),
        localization,
      }),
    ],
    codebook: { node: {}, edge: {}, ego: {} },
    localization,
    assetManifest: {},
  }),
);

const importWith = (
  originalKey: string,
  newAssets: Parameters<typeof insertProtocol>[0]['newAssets'] = [],
) =>
  insertProtocol({
    protocol,
    protocolName: 'Fixture.netcanvas',
    newAssets,
    existingAssetIds: [],
    originalFile: { key: originalKey, url: `/api/assets/${originalKey}` },
  });

const image = {
  key: 'image.png',
  assetId: 'image',
  name: 'image.png',
  type: 'image',
  url: '/api/assets/image.png',
  size: 1,
};

beforeEach(async () => {
  vi.clearAllMocks();
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
  await prisma.user.deleteMany();
});

describe('importing a protocol', () => {
  it('claims its files, but not an API key, which is no file', async () => {
    await recordUpload(['a.netcanvas', 'image.png', 'other']);

    const result = await importWith('a.netcanvas', [
      image,
      {
        key: 'token',
        assetId: 'token',
        name: 'Token',
        type: 'apikey',
        url: '',
        size: 0,
        value: 'example',
      },
    ]);

    expect(result).toEqual({ error: null, success: true });
    expect(await prisma.unreferencedFile.findMany()).toMatchObject([
      { key: 'other' },
    ]);
    expect(sweepAfterResponse).toHaveBeenCalledOnce();
  });

  it('stores nothing when one of its files has expired', async () => {
    await recordUpload(['a.netcanvas']);

    expect(await importWith('a.netcanvas', [image])).toMatchObject({
      success: false,
    });
    expect(await prisma.protocol.count()).toBe(0);
    expect(await prisma.asset.count()).toBe(0);
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });

  it('waits for another import of the same protocol, and then refuses', async () => {
    await recordUpload(['a.netcanvas']);
    let second: ReturnType<typeof importWith> | undefined;

    await prisma.$transaction(async (tx) => {
      const hash = hashProtocol(protocol);
      await lockProtocolHash(tx, hash);
      second = importWith('a.netcanvas');
      // Long enough for an import that does not wait to finish.
      await new Promise((resolve) => setTimeout(resolve, 300));
      await tx.protocol.create({
        data: {
          hash,
          name: 'First',
          schemaVersion: 9,
          lastModified: new Date(),
          stages: [],
          codebook: {},
        },
      });
    });

    expect(await second).toMatchObject({ success: false });
    expect(await prisma.protocol.findMany()).toMatchObject([{ name: 'First' }]);
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });
});

describe('the names that an import stores', () => {
  const imageEntry = {
    id: 'image',
    type: 'image' as const,
    name: 'Family photo',
    source: 'image.png',
  };

  it("are the protocol's own, and those of its resources without a key's value", async () => {
    await recordUpload(['a.netcanvas', 'image.png']);

    expect(
      await insertProtocol({
        protocol: {
          ...protocol,
          assetManifest: {
            image: imageEntry,
            token: {
              id: 'token',
              type: 'apikey',
              name: 'Map key',
              value: 'example-value',
            },
          },
        },
        protocolName: 'renamed-file.netcanvas',
        newAssets: [image],
        existingAssetIds: [],
        originalFile: { key: 'a.netcanvas', url: '/api/assets/a.netcanvas' },
      }),
    ).toMatchObject({ success: true });

    const row = await prisma.protocol.findFirstOrThrow();
    expect(row).toMatchObject({ name: 'Fixture', ownName: 'Fixture' });
    expect(row.assetManifest).toEqual({
      image: imageEntry,
      token: { id: 'token', type: 'apikey', name: 'Map key' },
    });
  });

  it('are complete for a protocol without resources', async () => {
    await recordUpload(['a.netcanvas']);
    await importWith('a.netcanvas');
    expect(await prisma.protocol.findFirstOrThrow()).toMatchObject({
      ownName: 'Fixture',
      assetManifest: {},
    });
  });
});

describe('deleting protocols', () => {
  const storeAsset = (key: string, type = 'image') =>
    prisma.asset.create({
      data: { key, assetId: key, name: key, type, url: '', size: 1 },
    });
  const storeProtocol = (
    hash: string,
    assets: string[],
    version: Partial<Prisma.ProtocolUncheckedCreateInput> = {},
  ) =>
    prisma.protocol.create({
      data: {
        hash,
        name: hash,
        schemaVersion: 9,
        lastModified: new Date(),
        stages: [],
        codebook: {},
        originalFileKey: `${hash}.netcanvas`,
        assets: { connect: assets.map((key) => ({ key })) },
        ...version,
      },
    });
  const releasedKeys = async () =>
    (await prisma.unreferencedFile.findMany({ orderBy: { key: 'asc' } })).map(
      ({ key }) => key,
    );

  it('releases the files that nothing else uses, and then sweeps', async () => {
    await storeAsset('own');
    await storeAsset('shared');
    await storeAsset('drafted');
    await storeAsset('token', 'apikey');
    const { id } = await storeProtocol('deleted', [
      'own',
      'shared',
      'drafted',
      'token',
    ]);
    await storeProtocol('kept', ['shared']);
    await prisma.protocolDraft.create({
      data: { lineageId: 'l', assets: { connect: { key: 'drafted' } } },
    });

    expect(await deleteProtocols([id])).toEqual({
      error: null,
      deletedProtocols: { count: 1 },
    });

    expect(await prisma.protocol.findMany()).toMatchObject([{ hash: 'kept' }]);
    const assets = await prisma.asset.findMany({ orderBy: { key: 'asc' } });
    expect(assets.map(({ key }) => key)).toEqual(['drafted', 'shared']);
    expect(await releasedKeys()).toEqual(['deleted.netcanvas', 'own']);
    expect(sweepAfterResponse).toHaveBeenCalledOnce();
  });

  it('deletes every version of the protocol, and no other with the same hash', async () => {
    await storeAsset('first');
    await storeAsset('second');
    const root = await storeProtocol('hash', ['first'], {
      name: 'File name',
      originalFileKey: 'first.netcanvas',
    });
    await storeProtocol('hash', ['second'], {
      name: 'Published name',
      originalFileKey: 'second.netcanvas',
      lineageId: root.id,
      versionNumber: 2,
      liveSince: new Date(Date.now() + 1000),
    });
    const other = await storeProtocol('hash', [], {
      originalFileKey: 'other.netcanvas',
    });

    expect(await deleteProtocols([root.id])).toMatchObject({ error: null });

    expect(await prisma.protocol.findMany()).toMatchObject([{ id: other.id }]);
    expect(await releasedKeys()).toEqual([
      'first',
      'first.netcanvas',
      'second',
      'second.netcanvas',
    ]);
    // One entry for the protocol, whatever the number of its versions.
    expect(vi.mocked(addEvents).mock.calls).toMatchObject([
      [[{ localization: { values: { protocol: 'Published name' } } }]],
    ]);
  });

  it('deletes the draft of the protocol, and no other draft', async () => {
    await storeAsset('own-draft');
    await storeAsset('other-draft');
    const { id } = await storeProtocol('deleted', []);
    const editor = await prisma.user.create({
      data: { id: 'editor', username: 'editor' },
    });
    for (const [lineageId, key] of [
      [id, 'own-draft'],
      ['other', 'other-draft'],
    ] as const) {
      await prisma.protocolDraft.create({
        data: {
          lineageId,
          sections: {},
          assets: { connect: { key } },
          events: {
            create: {
              sequence: 1,
              operation: 'open',
              requestId: 'request',
              changes: [],
              result: {},
              authorName: editor.username,
            },
          },
          lease: {
            create: {
              userId: editor.id,
              username: editor.username,
              tabId: 'tab',
              expiresAt: new Date(),
              lastActivityAt: new Date(),
            },
          },
        },
      });
    }

    expect(await deleteProtocols([id])).toMatchObject({ error: null });

    const kept = [{ lineageId: 'other' }];
    expect(await prisma.protocolDraft.findMany()).toMatchObject(kept);
    expect(await prisma.protocolDraftEvent.findMany()).toMatchObject(kept);
    expect(await prisma.protocolEditLease.findMany()).toMatchObject(kept);
    expect(await prisma.asset.findMany()).toMatchObject([
      { key: 'other-draft' },
    ]);
    expect(await releasedKeys()).toEqual(['deleted.netcanvas', 'own-draft']);
  });

  it('waits for a version that is being published, and deletes it too', async () => {
    const root = await storeProtocol('first', []);
    let deletion: ReturnType<typeof deleteProtocols> | undefined;

    await withLineageLock(root.id, async (tx) => {
      deletion = deleteProtocols([root.id]);
      // Long enough for a deletion that does not wait to finish.
      await new Promise((resolve) => setTimeout(resolve, 300));
      await tx.protocol.create({
        data: {
          hash: 'second',
          name: 'second',
          schemaVersion: 9,
          lastModified: new Date(),
          stages: [],
          codebook: {},
          lineageId: root.id,
          versionNumber: 2,
        },
      });
    });

    expect(await deletion).toEqual({
      error: null,
      deletedProtocols: { count: 2 },
    });
    expect(await prisma.protocol.count()).toBe(0);
  });

  it('does not delete one version of a protocol by its own id', async () => {
    const root = await storeProtocol('first', []);
    const second = await storeProtocol('second', [], {
      lineageId: root.id,
      versionNumber: 2,
    });

    await deleteProtocols([second.id]);

    expect(await prisma.protocol.count()).toBe(2);
  });

  it('changes nothing when the protocol cannot be deleted', async () => {
    await storeAsset('own');
    const root = await storeProtocol('first', ['own']);
    const second = await storeProtocol('second', [], {
      lineageId: root.id,
      versionNumber: 2,
    });
    // A row that wrongly names a later version as its lineage, so that the
    // database refuses the deletion.
    await storeProtocol('stray', [], { lineageId: second.id });

    expect(await deleteProtocols([root.id])).toMatchObject({
      error: expect.any(String),
      deletedProtocols: null,
    });

    expect(await prisma.protocol.count()).toBe(3);
    expect(await prisma.asset.count()).toBe(1);
    expect(await releasedKeys()).toEqual([]);
    expect(sweepAfterResponse).not.toHaveBeenCalled();
  });

  it('keeps a file that an import takes into use at the same time', async () => {
    await storeAsset('own');
    const { id } = await storeProtocol('deleted', ['own']);
    let deletion: ReturnType<typeof deleteProtocols> | undefined;

    await prisma.$transaction(async (tx) => {
      await tx.protocol.create({
        data: {
          hash: 'imported',
          name: 'imported',
          schemaVersion: 9,
          lastModified: new Date(),
          stages: [],
          codebook: {},
          assets: { connect: { key: 'own' } },
        },
      });
      deletion = deleteProtocols([id]);
      // Long enough for a deletion that does not wait to finish.
      await new Promise((resolve) => setTimeout(resolve, 300));
    });

    expect(await deletion).toMatchObject({ error: null });
    expect(
      await prisma.protocol.findFirstOrThrow({ include: { assets: true } }),
    ).toMatchObject({ hash: 'imported', assets: [{ key: 'own' }] });
    expect(await releasedKeys()).toEqual(['deleted.netcanvas']);
  });
});

describe('cleaning up after a failed import', () => {
  it('releases the files that nothing uses, then sweeps', async () => {
    await recordUpload(['a.netcanvas', 'left-over']);
    await importWith('a.netcanvas');

    expect(await cleanupUploadedFiles(['a.netcanvas', 'left-over'])).toEqual({
      error: null,
    });
    const rows = await prisma.unreferencedFile.findMany();
    expect(rows).toMatchObject([{ key: 'left-over' }]);
    expect(rows[0]?.deleteAfter.getTime()).toBeLessThanOrEqual(
      Date.now() + 1000,
    );
    expect(sweepUnreferencedFiles).toHaveBeenCalledOnce();
  });

  it('reports a sweep that failed', async () => {
    vi.mocked(sweepUnreferencedFiles).mockRejectedValueOnce(new Error('down'));
    const result = await cleanupUploadedFiles(['left-over']);
    expect(result.error).toEqual(expect.any(String));
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });
});
