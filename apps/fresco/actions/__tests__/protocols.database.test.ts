import { hashProtocol as hashLegacyProtocol } from 'fresco-schema-8/protocol-validation';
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
  getDeletionSummary,
  insertProtocol,
} from '~/actions/protocols';
import { addEvents } from '~/lib/activityFeed';
import { prisma, type TransactionClient } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';
import { acquireLease } from '~/lib/protocol-draft/lease';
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
const { storageConfig } = vi.hoisted(() => ({
  storageConfig: vi.fn<() => Promise<{ provider: string; token?: string }>>(),
}));

vi.mock('~/lib/storage/config', () => ({ getStorageConfig: storageConfig }));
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

const manifestEntry = (id: string, type: string, name: string) =>
  type === 'apikey'
    ? { id, type: 'apikey' as const, name, value: 'example' }
    : { id, type: 'image' as const, name, source: name };

const importWith = (
  originalKey: string,
  newAssets: Parameters<typeof insertProtocol>[0]['newAssets'] = [],
) =>
  insertProtocol({
    protocol: {
      ...protocol,
      assetManifest: Object.fromEntries(
        newAssets.map(({ assetId, type, name }) => [
          assetId,
          manifestEntry(assetId, type, name),
        ]),
      ),
    },
    protocolName: 'Fixture.netcanvas',
    newAssets,
    existingAssetIds: [],
    originalFile: { key: originalKey },
  });

const image = {
  key: 'image.png',
  assetId: 'image',
  name: 'image.png',
  type: 'image',
  size: 1,
};

beforeEach(async () => {
  vi.clearAllMocks();
  storageConfig.mockResolvedValue({ provider: 's3' });
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.participant.deleteMany();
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

describe('what a browser sends to import a protocol', () => {
  const input = {
    protocol: {
      ...protocol,
      assetManifest: { image: manifestEntry('image', 'image', 'image.png') },
    },
    protocolName: 'Fixture.netcanvas',
    newAssets: [image],
    existingAssetIds: [],
    originalFile: { key: 'a.netcanvas' },
  };
  const legacyProtocol = {
    schemaVersion: 8 as const,
    name: 'Older study',
    codebook: { node: {}, edge: {}, ego: {} },
    stages: [
      {
        id: 'welcome',
        type: 'Information' as const,
        label: 'Welcome',
        title: 'Welcome',
        items: [{ id: 'text', type: 'text' as const, content: 'Hello' }],
      },
    ],
  };
  // The declared type says nothing about what arrives.
  const send = (sent: unknown): ReturnType<typeof insertProtocol> =>
    Reflect.apply(insertProtocol, undefined, [sent]);
  const expectNothingStored = async () => {
    expect(await prisma.protocol.count()).toBe(0);
    expect(await prisma.asset.count()).toBe(0);
    expect(await prisma.unreferencedFile.count()).toBe(2);
  };

  beforeEach(() => recordUpload(['a.netcanvas', 'image.png']));

  it('is stored when it is a schema 9 protocol', async () => {
    expect(await send(input)).toEqual({ error: null, success: true });
    expect(
      await prisma.protocol.findFirstOrThrow({ include: { assets: true } }),
    ).toMatchObject({
      schemaVersion: 9,
      hash: hashProtocol(input.protocol),
      assets: [{ key: 'image.png' }],
    });
  });

  it('is stored when it is a schema 8 protocol', async () => {
    expect(
      await send({ ...input, protocol: legacyProtocol, newAssets: [] }),
    ).toEqual({ error: null, success: true });
    expect(await prisma.protocol.findFirstOrThrow()).toMatchObject({
      schemaVersion: 8,
      hash: hashLegacyProtocol(legacyProtocol),
      stages: legacyProtocol.stages,
    });
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['no protocol', { ...input, protocol: null }],
    [
      'a damaged schema 9 protocol',
      { ...input, protocol: { ...input.protocol, stages: [{ type: 'No' }] } },
    ],
    [
      'a damaged schema 8 protocol',
      {
        ...input,
        newAssets: [],
        protocol: { ...legacyProtocol, stages: [{ type: 'No' }] },
      },
    ],
    [
      'a protocol older than schema 8',
      {
        ...input,
        newAssets: [],
        protocol: { ...legacyProtocol, schemaVersion: 7 },
      },
    ],
    [
      'a key that is not a string',
      { ...input, originalFile: { key: { not: 'x' } } },
    ],
    [
      'an empty key, which no upload has',
      { ...input, originalFile: { key: '' } },
    ],
    [
      'a resource that the protocol does not name',
      { ...input, newAssets: [{ ...image, assetId: 'other' }] },
    ],
    [
      'a file that is passed off as an API key',
      { ...input, newAssets: [{ ...image, type: 'apikey' }] },
    ],
    [
      'a protocol with a resource that was not sent',
      { ...input, newAssets: [] },
    ],
    ['a resource twice', { ...input, newAssets: [image, image] }],
  ])('is refused when it is %s', async (_, sent) => {
    expect(await send(sent)).toMatchObject({ success: false });
    await expectNothingStored();
  });

  it.each([
    ['original file', { originalFile: { key: 'not-issued' } }],
    ['resource', { newAssets: [{ ...image, key: 'not-issued' }] }],
  ])(
    'is refused when this server did not issue the key of its %s',
    async (_, change) => {
      expect(await send({ ...input, ...change })).toMatchObject({
        success: false,
      });
      await expectNothingStored();
    },
  );

  it('is refused when a resource that should be stored already is not', async () => {
    const sent = { ...input, newAssets: [], existingAssetIds: ['image'] };
    expect(await send(sent)).toMatchObject({
      success: false,
      errorDetails: { message: expect.stringContaining('no longer exists') },
    });
    await expectNothingStored();

    await prisma.asset.create({
      data: { ...image, key: 'stored.png', url: '' },
    });
    expect(await send(sent)).toEqual({ error: null, success: true });
    expect(
      await prisma.protocol.findFirstOrThrow({ include: { assets: true } }),
    ).toMatchObject({ assets: [{ key: 'stored.png' }] });
  });
});

describe('a resource that is stored already', () => {
  const mapKey = {
    key: 'shared',
    assetId: 'shared',
    name: 'Map key',
    size: 0,
    value: 'example',
  };
  const connect = (type: string) =>
    insertProtocol({
      protocol: {
        ...protocol,
        assetManifest: { shared: manifestEntry('shared', type, 'Shared') },
      },
      protocolName: 'Fixture.netcanvas',
      newAssets: [],
      existingAssetIds: ['shared'],
      originalFile: { key: 'a.netcanvas' },
    });

  it.each([
    ['apikey', 'image'],
    ['image', 'apikey'],
  ])('of type %s is not used as type %s', async (storedType, sentType) => {
    await recordUpload(['a.netcanvas']);
    await prisma.asset.create({
      data: { ...mapKey, type: storedType, url: '' },
    });

    expect(await connect(sentType)).toMatchObject({ success: false });
    expect(await prisma.protocol.count()).toBe(0);

    expect(await connect(storedType)).toEqual({ error: null, success: true });
  });
});

describe('the address of an uploaded file', () => {
  const importHostile = async () => {
    await recordUpload(['a.netcanvas', 'image.png']);
    const url = 'https://attacker.example/file';
    const sent: unknown = {
      protocol: {
        ...protocol,
        assetManifest: {
          image: manifestEntry('image', 'image', 'image.png'),
          token: manifestEntry('token', 'apikey', 'Token'),
        },
      },
      protocolName: 'Fixture.netcanvas',
      newAssets: [
        { ...image, url },
        { ...image, key: 'token', assetId: 'token', type: 'apikey', url },
      ],
      existingAssetIds: [],
      originalFile: { key: 'a.netcanvas', url },
    };
    expect(await Reflect.apply(insertProtocol, undefined, [sent])).toEqual({
      error: null,
      success: true,
    });
    return prisma.protocol.findFirstOrThrow({
      include: { assets: { orderBy: { assetId: 'asc' } } },
    });
  };

  it('is that of Fresco for S3, whatever the browser sent', async () => {
    expect(await importHostile()).toMatchObject({
      originalFileUrl: '/api/assets/a.netcanvas',
      assets: [{ url: '/api/assets/image.png' }, { url: '' }],
    });
  });

  it('is that of the UploadThing app, whatever the browser sent', async () => {
    storageConfig.mockResolvedValue({
      provider: 'uploadthing',
      token: Buffer.from(
        JSON.stringify({ apiKey: 'example', appId: 'my-app', regions: [] }),
      ).toString('base64'),
    });
    expect(await importHostile()).toMatchObject({
      originalFileUrl: 'https://my-app.ufs.sh/f/a.netcanvas',
      assets: [{ url: 'https://my-app.ufs.sh/f/image.png' }, { url: '' }],
    });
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
        newAssets: [
          image,
          {
            key: 'token',
            assetId: 'token',
            name: 'Map key',
            type: 'apikey',
            size: 0,
            value: 'example-value',
          },
        ],
        existingAssetIds: [],
        originalFile: { key: 'a.netcanvas' },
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
  const storeInterview = (
    protocolId: string,
    data: Pick<Prisma.InterviewCreateInput, 'exportTime' | 'finishTime'> = {},
    client: TransactionClient = prisma,
  ) =>
    client.interview.create({
      data: {
        network: {},
        protocol: { connect: { id: protocolId } },
        participant: { create: { identifier: crypto.randomUUID() } },
        ...data,
      },
    });
  const deleteAsShown = async (lineageIds: string[]) =>
    deleteProtocols({
      lineageIds,
      expected: await getDeletionSummary(lineageIds),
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

    expect(await deleteAsShown([id])).toEqual({ status: 'deleted' });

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

    expect(await deleteAsShown([root.id])).toEqual({ status: 'deleted' });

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

    expect(await deleteAsShown([id])).toEqual({ status: 'deleted' });

    const kept = [{ lineageId: 'other' }];
    expect(await prisma.protocolDraft.findMany()).toMatchObject(kept);
    expect(await prisma.protocolDraftEvent.findMany()).toMatchObject(kept);
    expect(await prisma.protocolEditLease.findMany()).toMatchObject(kept);
    expect(await prisma.asset.findMany()).toMatchObject([
      { key: 'other-draft' },
    ]);
    expect(await releasedKeys()).toEqual(['deleted.netcanvas', 'own-draft']);
  });

  it('deletes nothing when a version is published at the same time', async () => {
    const root = await storeProtocol('first', []);
    const expected = await getDeletionSummary([root.id]);
    let deletion: ReturnType<typeof deleteProtocols> | undefined;

    await withLineageLock(root.id, async (tx) => {
      deletion = deleteProtocols({ lineageIds: [root.id], expected });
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

    expect(await deletion).toEqual({ status: 'changed' });
    expect(await prisma.protocol.count()).toBe(2);

    expect(await deleteAsShown([root.id])).toEqual({ status: 'deleted' });
    expect(await prisma.protocol.count()).toBe(0);
  });

  it('does not delete one version of a protocol by its own id', async () => {
    const root = await storeProtocol('first', []);
    const second = await storeProtocol('second', [], {
      lineageId: root.id,
      versionNumber: 2,
    });

    expect(await getDeletionSummary([second.id])).toEqual([]);
    expect(await deleteAsShown([second.id])).toEqual({ status: 'changed' });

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

    expect(await deleteAsShown([root.id])).toEqual({
      status: 'failed',
      error: expect.any(String),
    });

    expect(await prisma.protocol.count()).toBe(3);
    expect(await prisma.asset.count()).toBe(1);
    expect(await releasedKeys()).toEqual([]);
    expect(sweepAfterResponse).not.toHaveBeenCalled();
  });

  it('keeps a file that an import takes into use at the same time', async () => {
    await storeAsset('own');
    const { id } = await storeProtocol('deleted', ['own']);
    const expected = await getDeletionSummary([id]);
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
      deletion = deleteProtocols({ lineageIds: [id], expected });
      // Long enough for a deletion that does not wait to finish.
      await new Promise((resolve) => setTimeout(resolve, 300));
    });

    expect(await deletion).toEqual({ status: 'deleted' });
    expect(
      await prisma.protocol.findFirstOrThrow({ include: { assets: true } }),
    ).toMatchObject({ hash: 'imported', assets: [{ key: 'own' }] });
    expect(await releasedKeys()).toEqual(['deleted.netcanvas']);
  });

  describe('as the dialog shows them', () => {
    const past = new Date('2026-01-01');

    it('counts the interviews of each version, and says who is editing', async () => {
      const root = await storeProtocol('first', [], { ownName: 'First' });
      const second = await storeProtocol('second', [], {
        ownName: 'Second',
        lineageId: root.id,
        versionNumber: 2,
        liveSince: new Date(Date.now() + 1000),
      });
      const other = await storeProtocol('other', []);
      await storeInterview(root.id, { finishTime: past, exportTime: past });
      await storeInterview(second.id, { finishTime: past });
      await storeInterview(second.id);
      await storeInterview(other.id);
      await prisma.user.create({ data: { id: 'ben', username: 'ben' } });
      await prisma.protocolDraft.create({
        data: {
          lineageId: root.id,
          sections: {},
          sequence: 3,
          cleanSequence: 2,
        },
      });
      await acquireLease(
        root.id,
        { userId: 'ben', username: 'ben', tabId: 'tab' },
        { takeOver: false },
      );

      expect(await getDeletionSummary([root.id])).toEqual([
        {
          lineageId: root.id,
          name: 'Second',
          versions: [
            {
              id: second.id,
              versionNumber: 2,
              interviews: 2,
              notExported: 2,
              inProgress: 1,
            },
            {
              id: root.id,
              versionNumber: 1,
              interviews: 1,
              notExported: 0,
              inProgress: 0,
            },
          ],
          editor: { username: 'ben', isYou: false },
          hasUnpublishedChanges: true,
          draftSequence: '3',
        },
      ]);
    });

    it('has no unpublished changes when the draft equals its version', async () => {
      const { id } = await storeProtocol('first', []);
      await prisma.protocolDraft.create({
        data: { lineageId: id, sections: {}, sequence: 3, cleanSequence: 3 },
      });
      expect(await getDeletionSummary([id])).toMatchObject([
        { hasUnpublishedChanges: false, editor: null },
      ]);
    });

    it('includes a protocol that was never published, and records its deletion', async () => {
      await storeAsset('drafted');
      await prisma.protocolDraft.create({
        data: {
          lineageId: 'unpublished',
          name: 'New study',
          sections: {},
          assets: { connect: { key: 'drafted' } },
        },
      });
      expect(await getDeletionSummary(['unpublished'])).toEqual([
        {
          lineageId: 'unpublished',
          name: 'New study',
          versions: [],
          editor: null,
          hasUnpublishedChanges: true,
          draftSequence: '0',
        },
      ]);

      expect(await deleteAsShown(['unpublished'])).toEqual({
        status: 'deleted',
      });

      expect(await prisma.protocolDraft.count()).toBe(0);
      expect(await releasedKeys()).toEqual(['drafted']);
      expect(vi.mocked(addEvents).mock.calls).toMatchObject([
        [
          [
            {
              localization: {
                kind: 'protocolUninstalled',
                values: { username: 'ada', protocol: 'New study' },
              },
            },
          ],
        ],
      ]);
    });

    it('deletes nothing when something changed since', async () => {
      const { id } = await storeProtocol('first', []);
      const other = await storeProtocol('other', []);
      await prisma.protocolDraft.create({
        data: { lineageId: id, sections: {} },
      });
      const lineageIds = [id, other.id];
      const changes = [
        () => storeInterview(other.id),
        () =>
          prisma.protocolDraft.update({
            where: { lineageId: id },
            data: { sequence: { increment: 1 } },
          }),
        () => prisma.protocolDraft.delete({ where: { lineageId: id } }),
      ];
      for (const change of changes) {
        const expected = await getDeletionSummary(lineageIds);
        await change();
        expect(await deleteProtocols({ lineageIds, expected })).toEqual({
          status: 'changed',
        });
      }
      const [first] = await getDeletionSummary(lineageIds);
      expect(
        await deleteProtocols({ lineageIds, expected: first ? [first] : [] }),
      ).toEqual({ status: 'changed' });

      expect(await prisma.protocol.count()).toBe(2);
      expect(await prisma.interview.count()).toBe(1);
      expect(await releasedKeys()).toEqual([]);
      expect(addEvents).not.toHaveBeenCalled();
      expect(sweepAfterResponse).not.toHaveBeenCalled();
    });

    it('deletes nothing when an interview is starting at the same time', async () => {
      const { id } = await storeProtocol('first', []);
      const expected = await getDeletionSummary([id]);
      let deletion: ReturnType<typeof deleteProtocols> | undefined;

      await prisma.$transaction(async (tx) => {
        await storeInterview(id, {}, tx);
        deletion = deleteProtocols({ lineageIds: [id], expected });
        // Long enough for a deletion that does not wait to finish.
        await new Promise((resolve) => setTimeout(resolve, 300));
      });

      expect(await deletion).toEqual({ status: 'changed' });
      expect(await prisma.interview.count()).toBe(1);
    });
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

  it('leaves an object that Fresco has no record of uploading', async () => {
    await recordUpload(['left-over']);
    await cleanupUploadedFiles(['left-over', 'of-somebody-else']);
    expect(await prisma.unreferencedFile.findMany()).toMatchObject([
      { key: 'left-over' },
    ]);
  });

  it('reports a sweep that failed', async () => {
    await recordUpload(['left-over']);
    vi.mocked(sweepUnreferencedFiles).mockRejectedValueOnce(new Error('down'));
    const result = await cleanupUploadedFiles(['left-over']);
    expect(result.error).toEqual(expect.any(String));
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });
});
