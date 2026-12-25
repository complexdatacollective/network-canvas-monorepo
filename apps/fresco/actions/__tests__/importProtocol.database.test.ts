import { createHash } from 'node:crypto';

import { Effect, Layer } from 'effect';
import { hashProtocol as hashLegacyProtocol } from 'fresco-schema-8/protocol-validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import { SETTINGS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  collectAssetReferences,
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  CurrentProtocolSchema,
  hashProtocol,
} from '@codaco/protocol-validation';
import {
  importNextVersion,
  importProtocol,
  inspectImport,
} from '~/actions/importProtocol';
import { addEvent } from '~/lib/activityFeed';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import {
  applyToDraft,
  readDraft,
  undoState,
} from '~/lib/protocol-draft/draftStore';
import { acquireLease, releaseLease } from '~/lib/protocol-draft/lease';
import {
  confirmMigration,
  createProtocol,
  discardDraft,
  openDraft,
} from '~/lib/protocol-draft/openDraft';
import { reviewDraft } from '~/lib/protocol-draft/publish';
import { findVersionsWithHash } from '~/lib/protocol-import/findSimilar';
import { lockProtocolHash } from '~/lib/protocol/lineageLock';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import {
  recordUpload,
  sweepAfterResponse,
} from '~/lib/storage/unreferencedFiles';

const { files, isStorageReady, readKeys, requireApiAuth, storageConfig } =
  vi.hoisted(() => ({
    files: new Map<string, string>(),
    isStorageReady: vi.fn<() => Promise<boolean>>(),
    readKeys: vi.fn<(key: string) => void>(),
    requireApiAuth: vi.fn(),
    storageConfig: vi.fn<() => Promise<{ provider: string; token?: string }>>(),
  }));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth,
}));
vi.mock('~/i18n/server', async () => {
  const { createAppIntl } = await import('@codaco/app-i18n/messages');
  return { getServerIntl: async () => createAppIntl({ locale: 'en' }) };
});
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));
vi.mock('~/queries/storageProvider', () => ({ isStorageReady }));
vi.mock('~/lib/storage/config', () => ({ getStorageConfig: storageConfig }));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        copyAsset: (from, to) => {
          readKeys(from);
          const contents = files.get(from);
          if (contents === undefined) {
            return Effect.fail(
              new AssetStorageError({ cause: from, userMessage: 'Failed' }),
            );
          }
          files.set(to, contents);
          return Effect.void;
        },
        confirmAsset: (key) =>
          files.has(key)
            ? Effect.void
            : Effect.fail(
                new AssetStorageError({ cause: key, userMessage: 'Failed' }),
              ),
        readAsset: (key) => {
          readKeys(key);
          const contents = files.get(key);
          return contents === undefined
            ? Effect.fail(
                new AssetStorageError({ cause: key, userMessage: 'Failed' }),
              )
            : Effect.succeed(new TextEncoder().encode(contents));
        },
      }),
    ),
}));
vi.mock('~/lib/protocol-import/findSimilar', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('~/lib/protocol-import/findSimilar')>();
  return {
    ...original,
    findVersionsWithHash: vi.fn(original.findVersionsWithHash),
  };
});
vi.mock('~/lib/storage/unreferencedFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/storage/unreferencedFiles')>()),
  sweepAfterResponse: vi.fn(),
}));

type Request = Parameters<typeof importProtocol>[0];
type ImportFile = Request['files'][number];
type UploadedFile = Extract<ImportFile, { source: 'uploaded' }>;

const UPLOADTHING_TOKEN = Buffer.from(
  JSON.stringify({ apiKey: 'example', appId: 'my-app', regions: [] }),
).toString('base64');

/** What the database client gives for a query. */
class PrismaAnswer<T> extends Promise<T> {
  override readonly [Symbol.toStringTag] = 'PrismaPromise';
}

const sha256 = (contents: string) =>
  createHash('sha256').update(contents).digest('hex');

const localization = { defaultLocale: 'en', locales: ['en'] };
const finish = createDefaultFinishSessionStage({
  id: createProtocolObjectId(),
  localization,
});
const protocolWith = (changes: Record<string, unknown> = {}) =>
  CurrentProtocolSchema.parse(
    withInterfaceText({
      schemaVersion: 9,
      name: 'Friends',
      lastModified: '2026-09-05T00:00:00.000Z',
      stages: [finish],
      codebook: { node: {}, edge: {}, ego: {} },
      localization,
      ...changes,
    }),
  );
const protocol = protocolWith();

const PHOTO = {
  id: 'photo',
  type: 'image' as const,
  name: 'Family photo',
  source: 'photo.png',
};
const PHOTO_ROW = {
  name: PHOTO.name,
  type: PHOTO.type,
  assetId: 'photo',
  key: 'before',
  url: '',
  size: 1,
};
const TOKEN = { id: 'token', type: 'apikey' as const, name: 'Map key' };
const photoStage = {
  id: createProtocolObjectId(),
  type: 'Information' as const,
  label: 'Welcome',
  content: { en: 'Look at this:\n\n![A photo](asset:photo)' },
};
/** A protocol that shows a picture. */
const withPhoto = protocolWith({
  stages: [photoStage, finish],
  assetManifest: { photo: PHOTO },
});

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
const legacyWithPhoto = {
  ...legacyProtocol,
  stages: legacyProtocol.stages.map((stage) => ({
    ...stage,
    items: [
      ...stage.items,
      { id: 'item', type: 'asset' as const, content: 'photo' },
    ],
  })),
  assetManifest: { photo: PHOTO },
};

let uploads = 0;
/** Puts a file in storage, as a browser does before it imports a protocol. */
const upload = async (contents = 'archive') => {
  const key = `upload-${(uploads += 1)}`;
  files.set(key, contents);
  await recordUpload([key]);
  return key;
};
const uploadPhoto = async (contents: string): Promise<UploadedFile> => ({
  source: 'uploaded',
  assetId: 'photo',
  key: await upload(contents),
});
let imports = 0;
const newTarget = () => ({
  kind: 'separate' as const,
  requestId: `import-${(imports += 1)}`,
});
const separate = async (
  imported: Request['protocol'],
  importFiles: ImportFile[] = [],
) =>
  importProtocol({
    protocol: imported,
    files: importFiles,
    target: { ...newTarget(), originalFileKey: await upload() },
  });
const lineageOf = (outcome: Awaited<ReturnType<typeof importProtocol>>) => {
  if (!('lineageId' in outcome)) throw new Error(outcome.status);
  return outcome.lineageId;
};

beforeEach(async () => {
  vi.clearAllMocks();
  files.clear();
  requireApiAuth.mockResolvedValue({
    user: { userId: 'ada', username: 'ada' },
  });
  storageConfig.mockResolvedValue({ provider: 's3' });
  isStorageReady.mockResolvedValue(true);
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.create({ data: { id: 'ada', username: 'ada' } });
});

describe('Fresco without file storage', () => {
  it('imports a protocol that has no files', async () => {
    isStorageReady.mockResolvedValue(false);
    storageConfig.mockRejectedValue(
      new Error('UploadThing token is not configured.'),
    );

    await expect(
      importProtocol({
        protocol,
        files: [],
        target: { kind: 'separate', requestId: 'request' },
      }),
    ).resolves.toMatchObject({ status: 'imported', name: 'Friends' });
  });
});

describe('a visitor who is not signed in', () => {
  it('can neither compare nor import a protocol', async () => {
    requireApiAuth.mockRejectedValue(new Error('Unauthorized'));

    await expect(inspectImport({ protocol, files: [] })).rejects.toThrow(
      'Unauthorized',
    );
    await expect(separate(protocol)).rejects.toThrow('Unauthorized');
    await expect(
      importNextVersion({
        protocol,
        files: [],
        lineageId: 'study',
        requestId: 'request',
      }),
    ).rejects.toThrow('Unauthorized');

    expect(await prisma.protocol.count()).toBe(0);
    expect(addEvent).not.toHaveBeenCalled();
  });
});

describe('importing a separate protocol', () => {
  it('stores version 1, which is live, and takes its files into use', async () => {
    await recordUpload(['other']);

    const outcome = await separate(withPhoto, [await uploadPhoto('smile')]);

    const [row] = await prisma.protocol.findMany({ include: { assets: true } });
    expect(outcome).toEqual({
      status: 'imported',
      lineageId: row?.id,
      name: 'Friends',
    });
    expect(row).toMatchObject({
      lineageId: row?.id,
      versionNumber: 1,
      publishedById: 'ada',
      name: 'Friends',
      ownName: 'Friends',
      schemaVersion: 9,
      hash: hashProtocol(withPhoto),
      liveSince: expect.any(Date),
      assetManifest: { photo: PHOTO },
      assets: [
        { assetId: 'photo', name: 'photo.png', sha256: sha256('smile') },
      ],
    });
    const unused = (await prisma.unreferencedFile.findMany()).map(
      ({ key }) => key,
    );
    expect(unused).toContain('other');
    expect(unused).not.toContain(row?.originalFileKey);
    expect(unused).not.toContain(row?.assets[0]?.key);
    expect(sweepAfterResponse).toHaveBeenCalledOnce();
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Installed',
      'User ada installed protocol "Friends"',
      {
        kind: 'protocolInstalled',
        values: { username: 'ada', protocol: 'Friends' },
      },
      { schemaVersion: 9 },
    );
    expect(new Set(vi.mocked(safeUpdateTag).mock.calls.flat())).toEqual(
      new Set([
        'getProtocols',
        'getInterviews',
        'summaryStatistics',
        'activityFeed',
      ]),
    );
  });

  it('stores the value of an API key with the resource only', async () => {
    await separate(
      protocolWith({ assetManifest: { token: { ...TOKEN, value: 'secret' } } }),
    );
    const { assets, ...row } = await prisma.protocol.findFirstOrThrow({
      include: { assets: true },
    });
    expect(assets).toMatchObject([
      {
        key: 'apikey:token',
        assetId: 'token',
        value: 'secret',
        url: '',
        size: 0,
      },
    ]);
    expect(row.assetManifest).toEqual({ token: TOKEN });
    expect(JSON.stringify(row)).not.toContain('secret');
    expect(JSON.stringify(vi.mocked(addEvent).mock.calls)).not.toContain(
      'secret',
    );
  });

  it('stores an API key whose id is the name of a stored file', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    const [file] = await prisma.asset.findMany();
    if (!file) throw new Error('Nothing is stored');

    expect(
      await separate(
        protocolWith({
          assetManifest: {
            [file.key]: { ...TOKEN, id: file.key, value: 'secret' },
          },
        }),
      ),
    ).toMatchObject({ status: 'imported' });
    expect(
      await prisma.asset.findUnique({ where: { assetId: file.key } }),
    ).toMatchObject({ type: 'apikey', value: 'secret' });
  });

  it('stores a schema 8 protocol as it is', async () => {
    expect(await separate(legacyProtocol)).toMatchObject({
      status: 'imported',
    });
    expect(await prisma.protocol.findFirstOrThrow()).toMatchObject({
      schemaVersion: 8,
      versionNumber: 1,
      hash: hashLegacyProtocol(legacyProtocol),
      stages: legacyProtocol.stages,
      localization,
    });
    expect(await separate(legacyProtocol)).toMatchObject({
      status: 'alreadyHere',
    });
  });

  it('stores one row when it is asked for four times at once', async () => {
    const outcomes = await Promise.all(
      Array.from({ length: 4 }, async () =>
        separate(withPhoto, [await uploadPhoto('smile')]),
      ),
    );
    expect(outcomes.map(({ status }) => status).toSorted()).toEqual([
      'alreadyHere',
      'alreadyHere',
      'alreadyHere',
      'imported',
    ]);
    expect(await prisma.protocol.count()).toBe(1);
    expect(await prisma.asset.count()).toBe(1);
    // The files of the other three stay unused: a protocol and a picture each.
    expect(
      await prisma.unreferencedFile.count({
        where: { NOT: { key: { startsWith: 'upload-' } } },
      }),
    ).toBe(6);
  });

  it('stores one row for a protocol without files too', async () => {
    const outcomes = await Promise.all(
      Array.from({ length: 4 }, () => separate(protocol)),
    );
    expect(
      outcomes.filter(({ status }) => status === 'alreadyHere'),
    ).toHaveLength(3);
    expect(await prisma.protocol.count()).toBe(1);
  });

  it('stores two protocols that contain the same new file at once', async () => {
    const outcomes = await Promise.all(
      ['One', 'Two'].map(async (label) =>
        separate(
          protocolWith({
            stages: [{ ...photoStage, label }, finish],
            assetManifest: { photo: PHOTO },
          }),
          [await uploadPhoto('smile')],
        ),
      ),
    );
    expect(outcomes).toMatchObject([
      { status: 'imported' },
      { status: 'imported' },
    ]);
    expect(await prisma.asset.count()).toBe(1);
  });

  it('waits for another import of the same content', async () => {
    let second: ReturnType<typeof separate> | undefined;
    let isDone = false;
    await prisma.$transaction(async (tx) => {
      await lockProtocolHash(tx, hashProtocol(protocol));
      second = separate(protocol).finally(() => {
        isDone = true;
      });
      // Long enough for an import that does not wait to finish.
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(isDone).toBe(false);
    });
    expect(await second).toMatchObject({ status: 'imported' });
  });

  it('gives up when other imports of the same content always finish first', async () => {
    let calls = 0;
    vi.mocked(findVersionsWithHash).mockImplementation(async () => [
      `other-${(calls += 1)}`,
    ]);
    try {
      await expect(separate(protocol)).rejects.toThrow('finishing first');
      expect(calls).toBe(6);
      expect(await prisma.protocol.count()).toBe(0);
    } finally {
      vi.mocked(findVersionsWithHash).mockReset();
    }
  });

  it('stores a protocol whose hash is stored with another description', async () => {
    const first = await separate(protocol);
    expect(
      await separate(protocolWith({ description: 'Changed' })),
    ).toMatchObject({ status: 'imported' });
    expect(await prisma.protocol.count()).toBe(2);
    expect(await separate(protocol)).toEqual({
      status: 'alreadyHere',
      lineageId: lineageOf(first),
      versionNumber: 1,
      name: 'Friends',
    });
    expect(await prisma.protocol.count()).toBe(2);
  });

  it('cannot store two schema 8 protocols with one hash', async () => {
    await separate(legacyProtocol);
    const changed = { ...legacyProtocol, description: 'Changed' };
    expect(await separate(changed)).toEqual({ status: 'hashTaken' });
    expect(await prisma.protocol.count()).toBe(1);
  });

  it.each([
    ['s3', '/api/assets/'],
    ['uploadthing', 'https://my-app.ufs.sh/f/'],
  ])('gives the files of %s their address', async (provider, address) => {
    storageConfig.mockResolvedValue({
      provider,
      token: UPLOADTHING_TOKEN,
    });
    await separate(withPhoto, [await uploadPhoto('smile')]);
    const row = await prisma.protocol.findFirstOrThrow({
      include: { assets: true },
    });
    expect(row.originalFileUrl).toBe(`${address}${row.originalFileKey}`);
    expect(row.assets).toMatchObject([
      { url: `${address}${row.assets[0]?.key}` },
    ]);
  });
});

describe('what a browser sends to import a protocol', () => {
  // The declared type says nothing about what arrives.
  const send = (sent: unknown): ReturnType<typeof importProtocol> =>
    Reflect.apply(importProtocol, undefined, [sent]);
  const photo = { source: 'uploaded', assetId: 'photo', key: 'photo' };
  const input = {
    protocol: withPhoto,
    files: [photo],
    target: {
      kind: 'separate',
      requestId: 'request',
      originalFileKey: 'original',
    },
  };
  const expectNothingStored = async () => {
    expect(await prisma.protocol.count()).toBe(0);
    expect(await prisma.protocolDraft.count()).toBe(0);
    expect(await prisma.asset.count()).toBe(0);
    expect(
      await prisma.unreferencedFile.count({
        where: { key: { in: ['photo', 'original'] } },
      }),
    ).toBe(2);
    expect(addEvent).not.toHaveBeenCalled();
  };

  beforeEach(async () => {
    files.set('photo', 'smile').set('original', 'archive');
    await recordUpload(['photo', 'original']);
  });

  it('is stored when nothing is wrong with it', async () => {
    expect(await send(input)).toMatchObject({ status: 'imported' });
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['no protocol', { ...input, protocol: null }],
    [
      'a damaged schema 9 protocol',
      { ...input, protocol: { ...withPhoto, stages: [{ type: 'No' }] } },
    ],
    [
      'a damaged schema 8 protocol',
      {
        ...input,
        files: [],
        protocol: { ...legacyProtocol, stages: [{ type: 'No' }] },
      },
    ],
    [
      'a protocol older than schema 8',
      {
        ...input,
        files: [],
        protocol: { ...legacyProtocol, schemaVersion: 7 },
      },
    ],
    [
      'an empty key, which no upload has',
      { ...input, files: [{ ...photo, key: '' }] },
    ],
    [
      'a file that the protocol does not name',
      { ...input, files: [photo, { ...photo, assetId: 'other' }] },
    ],
    [
      'a file under an id that the protocol does not name',
      { ...input, files: [{ ...photo, assetId: 'other' }] },
    ],
    [
      'a file for an API key',
      {
        ...input,
        protocol: protocolWith({
          assetManifest: { photo: { ...TOKEN, id: 'photo', value: 'example' } },
        }),
      },
    ],
    [
      'a protocol with a file that it says nothing about',
      { ...input, files: [] },
    ],
    ['a file twice', { ...input, files: [photo, photo] }],
  ])('is refused when it is %s', async (_, sent) => {
    expect(await send(sent)).toEqual({ status: 'invalid' });
    await expectNothingStored();
  });

  it.each([
    [
      'the original file',
      { target: { ...input.target, originalFileKey: 'not-issued' } },
    ],
    ['a resource', { files: [{ ...photo, key: 'not-issued' }] }],
  ])(
    'is refused when this server did not issue the key of %s',
    async (_, change) => {
      files.set('not-issued', 'smile');
      expect(await send({ ...input, ...change })).toEqual({
        status: 'filesGone',
      });
      expect(readKeys).not.toHaveBeenCalledWith('not-issued');
      await expectNothingStored();
    },
  );

  it('is refused when two resources have the same uploaded file', async () => {
    const protocolWithTwo = protocolWith({
      assetManifest: { photo: PHOTO, second: { ...PHOTO, id: 'second' } },
    });
    expect(
      await send({
        ...input,
        protocol: protocolWithTwo,
        files: [photo, { ...photo, assetId: 'second' }],
      }),
    ).toEqual({ status: 'filesGone' });
    await expectNothingStored();
  });

  it.each(['photo', 'original'])(
    'is refused without the upload %s',
    async (key) => {
      files.delete(key);
      expect(await send(input)).toEqual({ status: 'filesGone' });
      await expectNothingStored();
    },
  );

  it('is refused when a file that should be stored already is not', async () => {
    const stored = {
      ...input,
      files: [{ source: 'stored', assetId: 'photo', sha256: sha256('smile') }],
    };
    expect(await send(stored)).toEqual({ status: 'filesGone' });
    await expectNothingStored();

    await prisma.asset.create({
      data: PHOTO_ROW,
    });
    files.set('before', 'frown');
    expect(await send(stored)).toEqual({ status: 'filesGone' });

    await prisma.asset.updateMany({ data: { sha256: null } });
    files.set('before', 'smile');
    expect(await send(stored)).toMatchObject({ status: 'imported' });
    expect(
      await prisma.protocol.findFirstOrThrow({ include: { assets: true } }),
    ).toMatchObject({ assets: [{ key: 'before' }] });
  });
});

describe('a file that is not the sender’s to use', () => {
  it('is not read because an API key has its name as its id', async () => {
    files.set('private', 'secret report');
    await separate(
      protocolWith({
        assetManifest: { private: { ...TOKEN, id: 'private', value: 'any' } },
      }),
    );
    readKeys.mockClear();
    const planted = await prisma.asset.findMany();
    expect(planted).toMatchObject([{ assetId: 'private', type: 'apikey' }]);

    expect(
      await separate(withPhoto, [
        { source: 'uploaded', assetId: 'photo', key: 'private' },
      ]),
    ).toEqual({ status: 'filesGone' });
    expect(readKeys).not.toHaveBeenCalled();
    expect(await prisma.asset.findMany()).toEqual(planted);
  });

  it.each(['s3', 'uploadthing'])(
    'is not read because a resource uses it already: %s',
    async (provider) => {
      storageConfig.mockResolvedValue({ provider, token: UPLOADTHING_TOKEN });
      await separate(withPhoto, [await uploadPhoto('smile')]);
      const [stored] = await prisma.asset.findMany();
      if (!stored) throw new Error('Nothing is stored');
      const other = protocolWith({
        stages: [
          { ...photoStage, content: { en: '![A](asset:mine)' } },
          finish,
        ],
        assetManifest: { mine: { ...PHOTO, id: 'mine' } },
      });

      expect(
        await separate(other, [
          { source: 'uploaded', assetId: 'mine', key: stored.key },
        ]),
      ).toEqual({ status: 'filesGone' });
      const reads = readKeys.mock.calls.filter(([key]) => key === stored.key);
      // Only the import that stored it.
      expect(reads).toHaveLength(1);
      expect(await prisma.asset.findMany()).toEqual([stored]);
    },
  );

  it.each(['s3', 'uploadthing'])(
    'is not taken as the original file when it is in use already: %s',
    async (provider) => {
      storageConfig.mockResolvedValue({ provider, token: UPLOADTHING_TOKEN });
      await separate(withPhoto, [await uploadPhoto('smile')]);
      const stored = await prisma.protocol.findFirstOrThrow({
        include: { assets: true },
      });
      const usedKeys = [stored.assets[0]?.key, stored.originalFileKey];
      readKeys.mockClear();

      for (const key of usedKeys) {
        if (!key) throw new Error('A file is not stored');
        expect(
          await importProtocol({
            protocol,
            files: [],
            target: { ...newTarget(), originalFileKey: key },
          }),
        ).toEqual({ status: 'filesGone' });
      }
      expect(readKeys).not.toHaveBeenCalled();
      expect(
        await prisma.protocol.findMany({ include: { assets: true } }),
      ).toEqual([stored]);
    },
  );

  it('is not changed by a browser that sends another file to S3 later', async () => {
    const photo = await uploadPhoto('smile');
    let isCopied = false;
    readKeys.mockImplementation((key) => {
      if (isCopied) files.set(photo.key, 'frown');
      isCopied ||= key === photo.key;
    });

    await separate(withPhoto, [photo]);
    readKeys.mockReset();

    expect(files.get(photo.key)).toBe('frown');
    const row = await prisma.protocol.findFirstOrThrow({
      include: { assets: true },
    });
    const [asset] = row.assets;
    expect(files.get(asset?.key ?? '')).toBe('smile');
    expect(asset).toMatchObject({
      sha256: sha256('smile'),
      url: `/api/assets/${asset?.key}`,
    });
    expect(row.originalFileKey).not.toMatch(/^upload-/);
    expect(files.get(row.originalFileKey ?? '')).toBe('archive');
  });

  it.each(['a resource', 'the original file'])(
    'is not taken as %s from the dialog of somebody else',
    async (use) => {
      const photo = await uploadPhoto('smile');
      const { lineageId } = await createProtocol({ document: protocol });
      await prisma.user.create({ data: { id: 'ben', username: 'ben' } });
      await prisma.stagedResource.create({
        data: {
          id: 'staged',
          lineageId,
          userId: 'ben',
          tabId: 'tab',
          editId: 'edit',
          requestId: 'request',
          type: 'image',
          name: 'Photo',
          key: photo.key,
        },
      });

      const outcome =
        use === 'a resource'
          ? await separate(withPhoto, [photo])
          : await importProtocol({
              protocol,
              files: [],
              target: { ...newTarget(), originalFileKey: photo.key },
            });
      expect(outcome).toEqual({ status: 'filesGone' });
      expect(readKeys).not.toHaveBeenCalled();
      expect(
        await prisma.unreferencedFile.count({ where: { key: photo.key } }),
      ).toBe(1);
    },
  );
});

describe('a stored resource', () => {
  it('is not used when it is deleted during the import', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    const other = protocolWith({
      description: 'Changed',
      stages: [photoStage, finish],
      assetManifest: { photo: PHOTO },
    });
    let second: ReturnType<typeof separate> | undefined;
    await prisma.$transaction(async (tx) => {
      await lockProtocolHash(tx, hashProtocol(other));
      second = separate(other, [
        { source: 'stored', assetId: 'photo', sha256: sha256('smile') },
      ]);
      // Long enough for the import to find the resource, and then to wait.
      await new Promise((resolve) => setTimeout(resolve, 300));
      await prisma.asset.deleteMany();
    });
    expect(await second).toEqual({ status: 'filesGone' });
    expect(await prisma.protocol.count()).toBe(1);
  });
});

describe('a resource id that is stored with other contents', () => {
  const importedAssets = async () => {
    const row = await prisma.protocol.findFirstOrThrow({
      orderBy: { importedAt: 'desc' },
      include: { assets: true },
    });
    const [asset] = row.assets;
    if (!asset) throw new Error('The protocol has no resource');
    return { row, asset };
  };

  it('gets a new id, which the references follow, before the hash is made', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);

    expect(
      await separate(withPhoto, [await uploadPhoto('frown')]),
    ).toMatchObject({ status: 'imported' });

    const { row, asset } = await importedAssets();
    expect(asset).toMatchObject({ sha256: sha256('frown') });
    expect(asset.assetId).not.toBe('photo');
    expect(row.assetManifest).toEqual({
      [asset.assetId]: { ...PHOTO, id: asset.assetId },
    });
    expect(
      collectAssetReferences({ ...withPhoto, stages: row.stages }).map(
        ({ assetId }) => assetId,
      ),
    ).toEqual([asset.assetId]);
    expect(row.hash).not.toBe(hashProtocol(withPhoto));
    // The first protocol is as it was.
    expect(
      await prisma.asset.findUnique({ where: { assetId: 'photo' } }),
    ).toMatchObject({ sha256: sha256('smile') });
  });

  it('gets the same new id again, so that the file is recognised', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    await separate(withPhoto, [await uploadPhoto('frown')]);
    expect(
      await inspectImport({
        protocol: withPhoto,
        files: [{ assetId: 'photo', sha256: sha256('frown') }],
      }),
    ).toMatchObject({ status: 'alreadyHere' });
    expect(
      await separate(withPhoto, [await uploadPhoto('frown')]),
    ).toMatchObject({ status: 'alreadyHere' });
    expect(await prisma.asset.count()).toBe(2);
  });

  it('is not replaced by a stored file with the new id and other contents', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    await separate(withPhoto, [await uploadPhoto('frown')]);
    const { asset } = await importedAssets();
    await prisma.asset.update({
      where: { key: asset.key },
      data: { sha256: sha256('grimace') },
    });

    expect(await separate(withPhoto, [await uploadPhoto('frown')])).toEqual({
      status: 'filesGone',
    });
    expect(await prisma.protocol.count()).toBe(2);
  });

  it('is refused when the contents of the uploaded file are not known', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    await prisma.asset.create({
      data: {
        ...PHOTO_ROW,
        assetId: sha256('photo:unknown').slice(0, 32),
        key: 'planted',
      },
    });
    const unreadable = await uploadPhoto('frown');
    files.delete(unreadable.key);

    expect(await separate(withPhoto, [unreadable])).toEqual({
      status: 'filesGone',
    });
    expect(await prisma.protocol.count()).toBe(1);
  });

  it('gets a new id for an API key with another value', async () => {
    const withToken = (value: string) =>
      protocolWith({ assetManifest: { token: { ...TOKEN, value } } });
    await separate(withToken('first'));
    expect(await separate(withToken('second'))).toMatchObject({
      status: 'imported',
    });
    const { row, asset } = await importedAssets();
    expect(asset.value).toBe('second');
    expect(asset.assetId).not.toBe('token');
    expect(row.assetManifest).toEqual({
      [asset.assetId]: { ...TOKEN, id: asset.assetId },
    });
  });

  it('is followed in a schema 8 protocol too', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    await separate(legacyWithPhoto, [await uploadPhoto('frown')]);
    const { row, asset } = await importedAssets();
    expect(row.schemaVersion).toBe(8);
    expect(asset.assetId).not.toBe('photo');
    expect(row.stages).toMatchObject([
      { items: [{ content: 'Hello' }, { content: asset.assetId }] },
    ]);
  });
});

describe('looking at a file before it is imported', () => {
  const photo = { assetId: 'photo', sha256: sha256('smile') };

  it('refuses a protocol that is not valid, or that is not described', async () => {
    const damaged = { ...withPhoto, stages: [{ type: 'No' }] };
    expect(
      await inspectImport({
        protocol: damaged,
        files: [photo],
      }),
    ).toEqual({
      status: 'invalid',
    });
    expect(
      await inspectImport({
        protocol: withPhoto,
        files: [],
      }),
    ).toEqual({
      status: 'invalid',
    });
  });

  it('finds nothing in an empty Fresco, and names the files to upload', async () => {
    expect(
      await inspectImport({
        protocol: withPhoto,
        files: [photo],
      }),
    ).toEqual({ status: 'new', filesToUpload: ['photo'] });
  });

  it('says that the same protocol is here, whichever version it is', async () => {
    const lineageId = lineageOf(
      await separate(withPhoto, [await uploadPhoto('smile')]),
    );
    expect(
      await inspectImport({
        protocol: withPhoto,
        files: [photo],
      }),
    ).toEqual({
      status: 'alreadyHere',
      lineageId,
      versionNumber: 1,
      name: 'Friends',
    });
  });

  it('says that a changed description only resembles it', async () => {
    const lineageId = lineageOf(await separate(protocol));
    expect(
      await inspectImport({
        protocol: protocolWith({ description: 'Changed' }),
        files: [],
      }),
    ).toEqual({
      status: 'resembles',
      candidates: [
        {
          lineageId,
          name: 'Friends',
          liveVersion: 1,
          reasons: ['hash', 'name'],
        },
      ],
      canBeSeparate: true,
      filesToUpload: [],
    });
  });

  it('says that a file whose contents changed only resembles it', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    for (const other of [sha256('frown'), null]) {
      expect(
        await inspectImport({
          protocol: withPhoto,
          files: [{ assetId: 'photo', sha256: other }],
        }),
      ).toMatchObject({ status: 'resembles', filesToUpload: ['photo'] });
    }
  });

  it('recognises a protocol by one of its resources', async () => {
    const lineageId = lineageOf(
      await separate(withPhoto, [await uploadPhoto('smile')]),
    );
    await separate(protocolWith({ name: 'Unrelated', description: 'Other' }));
    expect(
      await inspectImport({
        protocol: protocolWith({
          name: 'Renamed',
          assetManifest: { copy: { ...PHOTO, id: 'copy' } },
        }),
        files: [{ assetId: 'copy', sha256: sha256('smile') }],
      }),
    ).toMatchObject({
      candidates: [
        { lineageId, reasons: ['resources'] },
        { name: 'Unrelated', reasons: ['hash'] },
      ].toSorted((a) => (a.reasons.includes('hash') ? -1 : 1)),
      filesToUpload: ['copy'],
    });
  });

  it('recognises a protocol that was never published by its name', async () => {
    const { lineageId } = await createProtocol({ document: protocol });
    expect(await inspectImport({ protocol, files: [] })).toMatchObject({
      status: 'resembles',
      candidates: [
        { lineageId, name: 'Friends', liveVersion: null, reasons: ['name'] },
      ],
    });
  });

  it('says that a schema 8 protocol with a stored hash cannot be separate', async () => {
    await separate(legacyProtocol);
    expect(
      await inspectImport({
        protocol: { ...legacyProtocol, description: 'Changed' },
        files: [],
      }),
    ).toMatchObject({ status: 'resembles', canBeSeparate: false });
  });

  it('says what keeps a protocol from being more than a draft', async () => {
    // Two answers that read the same are allowed only in a draft.
    const unfinished = {
      ...withPhoto,
      codebook: {
        ...withPhoto.codebook,
        ego: {
          variables: {
            [createProtocolObjectId()]: {
              name: 'Consent',
              type: 'boolean',
              options: [
                { label: { en: 'Yes' }, value: true },
                { label: { en: 'yes' }, value: false },
              ],
            },
          },
        },
      },
    };
    expect(
      await inspectImport({
        protocol: unfinished,
        files: [{ assetId: 'photo', missing: true }],
      }),
    ).toEqual({
      status: 'draftOnly',
      missing: {
        files: [{ assetId: 'photo', name: 'Family photo', type: 'image' }],
        issues: [expect.objectContaining({ message: expect.any(String) })],
      },
      candidates: [],
      filesToUpload: [],
    });
  });

  it('refuses a schema 8 protocol with a missing file, which cannot be a draft', async () => {
    const missing = {
      status: 'filesMissing',
      files: [{ assetId: 'photo', name: 'Family photo', type: 'image' }],
    };
    expect(
      await inspectImport({
        protocol: legacyWithPhoto,
        files: [{ assetId: 'photo', missing: true }],
      }),
    ).toEqual(missing);
    expect(
      await separate(legacyWithPhoto, [
        { source: 'missing', assetId: 'photo' },
      ]),
    ).toEqual(missing);
    expect(await prisma.protocol.count()).toBe(0);
  });
});

describe('a protocol that is valid only as a draft', () => {
  const missingPhoto: ImportFile = { source: 'missing', assetId: 'photo' };

  it('becomes an unpublished draft, with a list of what is missing', async () => {
    const outcome = await importProtocol({
      protocol: protocolWith({
        stages: [photoStage, finish],
        assetManifest: { photo: PHOTO, token: { ...TOKEN, value: 'secret' } },
      }),
      files: [missingPhoto],
      target: newTarget(),
    });

    expect(outcome).toEqual({
      status: 'draftCreated',
      lineageId: expect.any(String),
      name: 'Friends',
      missing: {
        files: [{ assetId: 'photo', name: 'Family photo', type: 'image' }],
        issues: [],
      },
      repeated: false,
    });
    expect(await prisma.protocol.count()).toBe(0);
    const draft = await readDraft(lineageOf(outcome));
    expect(draft).toMatchObject({
      name: 'Friends',
      baseVersionId: null,
      assets: [{ assetId: 'token' }],
    });
    expect(JSON.stringify(draft?.sections)).not.toContain('secret');
    expect(await reviewDraft(lineageOf(outcome))).toMatchObject({
      nextVersion: 1,
      missingFiles: [{ assetId: 'photo' }],
    });
    expect(vi.mocked(addEvent).mock.calls).toMatchObject([
      [
        'Protocol Created',
        'User ada created protocol "Friends"',
        { kind: 'protocolCreated' },
      ],
    ]);
  });

  describe.each(['s3', 'uploadthing'])(
    'when the same request arrives again, with %s',
    (provider) => {
      beforeEach(() => {
        storageConfig.mockResolvedValue({ provider, token: UPLOADTHING_TOKEN });
      });

      const unfinished = protocolWith({
        stages: [photoStage, finish],
        assetManifest: {
          photo: PHOTO,
          second: { ...PHOTO, id: 'second', name: 'Another photo' },
        },
      });
      const requestWithUpload = async () => {
        const photo = await uploadPhoto('smile');
        return {
          protocol: unfinished,
          files: [photo, { source: 'missing' as const, assetId: 'second' }],
          target: newTarget(),
        };
      };
      const expectOneDraft = async () => {
        expect(await prisma.protocolDraft.count()).toBe(1);
        expect(addEvent).toHaveBeenCalledOnce();
      };

      it('gives the draft that it created', async () => {
        const request = await requestWithUpload();
        const first = await importProtocol(request);
        expect(first).toMatchObject({
          status: 'draftCreated',
          repeated: false,
        });
        expect(await importProtocol(request)).toEqual({
          ...first,
          repeated: true,
        });
        await expectOneDraft();
        expect(await prisma.asset.count()).toBe(1);
      });

      it('recognises a protocol that it stored', async () => {
        const request = {
          protocol: withPhoto,
          files: [await uploadPhoto('smile')],
          target: { ...newTarget(), originalFileKey: await upload() },
        };
        const lineageId = lineageOf(await importProtocol(request));
        expect(await importProtocol(request)).toMatchObject({
          status: 'alreadyHere',
          lineageId,
        });
        expect(await prisma.protocol.count()).toBe(1);
      });

      it.each(['before', 'after'])(
        'gives the draft when the first one ends just %s the uploads are looked up',
        async (moment) => {
          const request = await requestWithUpload();
          const uploadedKeys = request.files.flatMap((file) =>
            'key' in file ? [file.key] : [],
          );
          const findMany = prisma.unreferencedFile.findMany.bind(
            prisma.unreferencedFile,
          );
          let first: Awaited<ReturnType<typeof importProtocol>> | undefined;
          const lookUp = vi
            .spyOn(prisma.unreferencedFile, 'findMany')
            .mockImplementationOnce(
              (args) =>
                new PrismaAnswer((resolve, reject) => {
                  const answer = async () => {
                    const seen = await findMany(args);
                    first = await importProtocol(request);
                    return moment === 'after' ? seen : findMany(args);
                  };
                  answer().then(resolve, reject);
                }),
            );

          try {
            expect(await importProtocol(request)).toEqual({
              ...first,
              repeated: true,
            });
          } finally {
            lookUp.mockRestore();
          }
          await expectOneDraft();
          // UploadThing keeps the key, so a second read would be of a used file.
          expect(
            readKeys.mock.calls.filter(([key]) => uploadedKeys.includes(key)),
          ).toHaveLength(provider === 's3' ? 2 : 1);
        },
      );

      it('creates one draft when it arrives three times at once', async () => {
        const request = await requestWithUpload();
        const outcomes = await Promise.all(
          Array.from({ length: 3 }, () => importProtocol(request)),
        );
        expect(new Set(outcomes.map(lineageOf)).size).toBe(1);
        await expectOneDraft();
      });

      it('gives the protocol when the draft was published and discarded since', async () => {
        const request = await requestWithUpload();
        const lineageId = lineageOf(await importProtocol(request));
        await prisma.protocol.create({
          data: {
            id: lineageId,
            lineageId,
            versionNumber: 1,
            hash: 'published',
            name: 'Friends',
            schemaVersion: 9,
            lastModified: new Date(),
            stages: [],
            codebook: {},
          },
        });
        await prisma.$executeRaw`UPDATE "ProtocolDraft" SET sections = NULL`;

        expect(await importProtocol(request)).toMatchObject({
          lineageId,
          repeated: true,
        });
        expect(await readDraft(lineageId)).toBeNull();
      });

      it('is another import when somebody else sends it', async () => {
        const request = {
          protocol: withPhoto,
          files: [missingPhoto],
          target: newTarget(),
        };
        const first = await importProtocol(request);
        await prisma.user.create({ data: { id: 'ben', username: 'ben' } });
        requireApiAuth.mockResolvedValue({
          user: { userId: 'ben', username: 'ben' },
        });
        const second = await importProtocol(request);
        expect(second).toMatchObject({ repeated: false });
        expect(lineageOf(second)).not.toBe(lineageOf(first));
      });
    },
  );

  it('does not take a stored file with the id of the missing one', async () => {
    await separate(withPhoto, [await uploadPhoto('smile')]);
    const outcome = await importProtocol({
      protocol: withPhoto,
      files: [missingPhoto],
      target: newTarget(),
    });
    if (outcome.status !== 'draftCreated') throw new Error(outcome.status);
    expect(outcome.missing.files).toHaveLength(1);
    expect(outcome.missing.files[0]?.assetId).not.toBe('photo');
    expect((await readDraft(outcome.lineageId))?.assets).toEqual([]);
  });

  it('is not possible for a complete protocol without its original file', async () => {
    expect(
      await importProtocol({
        protocol,
        files: [],
        target: newTarget(),
      }),
    ).toEqual({ status: 'invalid' });
  });
});

describe('importing the next version', () => {
  let requests = 0;
  const edit = async (lineageId: string) => {
    expect(await openDraft(lineageId)).toEqual({ status: 'open' });
    const lease = await acquireLease(
      lineageId,
      { userId: 'ada', username: 'ada', tabId: 'tab' },
      { takeOver: false },
    );
    if (lease.status !== 'acquired') throw new Error(lease.status);
    return lease.editor;
  };
  const targetOf = (lineageId: string, { fence }: { fence: bigint }) => ({
    kind: 'nextVersion' as const,
    lineageId,
    tabId: 'tab',
    fence,
    requestId: `request-${(requests += 1)}`,
  });
  const start = async () => {
    const lineageId = lineageOf(
      await separate(withPhoto, [await uploadPhoto('smile')]),
    );
    const editor = await edit(lineageId);
    vi.mocked(addEvent).mockClear();
    return { lineageId, editor, target: targetOf(lineageId, editor) };
  };
  const rename = (
    lineageId: string,
    editor: Awaited<ReturnType<typeof edit>>,
    name: string,
  ) =>
    applyToDraft({
      lineageId,
      editor,
      requestId: `request-${(requests += 1)}`,
      operation: 'apply',
      plan: (draft) => ({
        status: 'ok',
        writes: [
          [
            SETTINGS_SECTION,
            { ...draft.sections[SETTINGS_SECTION]?.document, name },
          ] as const,
        ],
      }),
    });
  const next = protocolWith({
    name: 'Next friends',
    stages: [photoStage, finish],
    assetManifest: { photo: PHOTO },
  });

  it('replaces the draft, empties the undo history and publishes nothing', async () => {
    const { lineageId, editor, target } = await start();

    const outcome = await importProtocol({
      protocol: next,
      files: [await uploadPhoto('frown')],
      target,
    });

    expect(outcome).toEqual({
      status: 'draftReplaced',
      lineageId,
      savedCopy: null,
      missing: { files: [], issues: [] },
    });
    const draft = await readDraft(lineageId);
    expect(draft).toMatchObject({
      name: 'Next friends',
      assets: [{ sha256: sha256('frown') }],
    });
    expect(await undoState(lineageId, editor)).toEqual({
      canUndo: false,
      canRedo: false,
    });
    expect(await prisma.protocol.count()).toBe(1);
    expect(await reviewDraft(lineageId)).toMatchObject({
      nextVersion: 2,
      unchanged: false,
      issues: [],
      missingFiles: [],
    });
    expect(addEvent).not.toHaveBeenCalled();
  });

  it('first sets a changed draft aside as a saved copy', async () => {
    const { lineageId, editor, target } = await start();
    await rename(lineageId, editor, 'My changes');

    const outcome = await importProtocol({
      protocol: next,
      files: [await uploadPhoto('frown')],
      target,
    });

    if (outcome.status !== 'draftReplaced') throw new Error(outcome.status);
    expect(outcome.savedCopy).toEqual({
      lineageId: expect.any(String),
      name: 'My changes (saved copy)',
    });
    expect(await readDraft(outcome.savedCopy?.lineageId ?? '')).toMatchObject({
      name: 'My changes (saved copy)',
      baseVersionId: null,
      assets: [{ assetId: 'photo' }],
    });
    expect(vi.mocked(addEvent).mock.calls).toMatchObject([
      [
        'Protocol Created',
        expect.any(String),
        { values: { protocol: 'My changes (saved copy)' } },
      ],
    ]);
  });

  it('does it once when the answer was lost', async () => {
    const { lineageId, editor, target } = await start();
    await rename(lineageId, editor, 'My changes');
    const request = {
      protocol: next,
      files: [await uploadPhoto('frown')],
      target,
    };

    const first = await importProtocol(request);
    const second = await importProtocol(request);

    expect(second).toEqual({ ...first, status: 'repeated' });
    expect(await prisma.protocolDraft.count()).toBe(2);
    expect(addEvent).toHaveBeenCalledOnce();
  });

  it('changes nothing without the lease', async () => {
    const { lineageId, target } = await start();
    const before = await readDraft(lineageId);
    const photo = await uploadPhoto('frown');
    expect(
      await importProtocol({
        protocol: next,
        files: [photo],
        target: { ...target, fence: target.fence + 1n },
      }),
    ).toMatchObject({ status: 'leaseLost' });
    expect(await readDraft(lineageId)).toEqual(before);
    expect(await prisma.asset.count()).toBe(1);
    // The new picture is still an upload.
    expect(
      await prisma.unreferencedFile.count({ where: { key: photo.key } }),
    ).toBe(1);
  });

  it('takes the size of a file from the storage', async () => {
    const { target } = await start();
    await importProtocol({
      protocol: next,
      files: [Object.assign(await uploadPhoto('frown'), { size: 1 })],
      target,
    });
    expect(
      await prisma.asset.findMany({
        where: { sha256: sha256('frown') },
        select: { size: true },
      }),
    ).toEqual([{ size: 'frown'.length }]);
  });

  it('changes nothing when a file has expired', async () => {
    const { lineageId, target } = await start();
    const before = await readDraft(lineageId);
    files.set('not-issued', 'frown');
    expect(
      await importProtocol({
        protocol: next,
        files: [{ source: 'uploaded', assetId: 'photo', key: 'not-issued' }],
        target,
      }),
    ).toEqual({ status: 'filesGone' });
    expect(await readDraft(lineageId)).toEqual(before);
  });

  it('migrates a schema 8 protocol, once its language is given', async () => {
    const { lineageId, target } = await start();
    const request = {
      protocol: legacyWithPhoto,
      files: [await uploadPhoto('frown')],
    };
    const before = await readDraft(lineageId);

    expect(await importProtocol({ ...request, target })).toEqual({
      status: 'needsMigration',
      preview: {
        stageChanges: [],
        optionValueChanges: [],
        dataFileAttributes: [],
      },
    });
    expect(await readDraft(lineageId)).toEqual(before);

    expect(
      await importProtocol({
        ...request,
        target: { ...target, authoringLocale: 'nl' },
      }),
    ).toMatchObject({ status: 'draftReplaced' });
    const draft = await readDraft(lineageId);
    expect(draft).toMatchObject({
      name: 'Older study',
      assets: [{ sha256: sha256('frown') }],
    });
    expect(JSON.stringify(draft?.sections)).toContain('"nl"');
  });

  // The list of protocols does this, where the protocol is not open.
  describe('without opening the protocol', () => {
    const request = (lineageId: string) => ({
      lineageId,
      requestId: `request-${(requests += 1)}`,
      protocol: next,
      files: [{ source: 'missing' as const, assetId: 'photo' }],
    });

    it('makes the draft and leaves it free for others to edit', async () => {
      const lineageId = lineageOf(await separate(protocol));

      expect(await importNextVersion(request(lineageId))).toMatchObject({
        status: 'draftReplaced',
        lineageId,
        savedCopy: null,
        missing: { files: [{ assetId: 'photo' }] },
      });
      await prisma.user.create({ data: { id: 'ben', username: 'ben' } });

      expect(await readDraft(lineageId)).toMatchObject({
        name: 'Next friends',
      });
      expect(
        await acquireLease(
          lineageId,
          { userId: 'ben', username: 'ben', tabId: 'other' },
          { takeOver: false },
        ),
      ).toMatchObject({ status: 'acquired' });
    });

    it('sets a changed draft aside', async () => {
      const { lineageId, editor } = await start();
      await rename(lineageId, editor, 'My changes');
      await releaseLease(lineageId, editor);

      expect(await importNextVersion(request(lineageId))).toMatchObject({
        status: 'draftReplaced',
        savedCopy: { name: 'My changes (saved copy)' },
      });
      expect(addEvent).toHaveBeenCalledOnce();
    });

    it('does it once when a new attempt uploads the files again', async () => {
      const { lineageId, editor } = await start();
      await rename(lineageId, editor, 'My changes');
      await releaseLease(lineageId, editor);
      const attempt = {
        ...request(lineageId),
        files: [await uploadPhoto('frown')],
      };
      const first = await importNextVersion(attempt);
      const again = await uploadPhoto('frown');
      const draft = await readDraft(lineageId);

      expect(await importNextVersion({ ...attempt, files: [again] })).toEqual({
        ...first,
        status: 'repeated',
      });
      expect(await prisma.protocolDraft.count()).toBe(2);
      expect(await readDraft(lineageId)).toEqual(draft);
      expect(
        await prisma.unreferencedFile.count({ where: { key: again.key } }),
      ).toBe(1);
    });

    it('takes the draft from nobody', async () => {
      const { lineageId } = await start();
      const before = await readDraft(lineageId);

      expect(await importNextVersion(request(lineageId))).toEqual({
        status: 'held',
        username: 'ada',
        isYou: true,
      });
      expect(await readDraft(lineageId)).toEqual(before);
    });

    it('asks for the language of a schema 8 file before it does anything', async () => {
      const lineageId = lineageOf(await separate(protocol));
      const legacy = {
        ...request(lineageId),
        protocol: legacyProtocol,
        files: [],
      };

      expect(await importNextVersion(legacy)).toMatchObject({
        status: 'needsMigration',
      });
      expect(await readDraft(lineageId)).toBeNull();

      expect(
        await importNextVersion({ ...legacy, authoringLocale: 'nl' }),
      ).toMatchObject({ status: 'draftReplaced' });
    });

    it('can follow a schema 8 version', async () => {
      const lineageId = lineageOf(await separate(legacyProtocol));
      expect(await importNextVersion(request(lineageId))).toMatchObject({
        status: 'draftReplaced',
      });
    });

    it('counts the draft as changed, and records the version it follows', async () => {
      const lineageId = lineageOf(await separate(legacyProtocol));
      const first = request(lineageId);
      await importNextVersion(first);

      expect(await readDraft(lineageId)).toMatchObject({
        name: 'Next friends',
        baseVersionId: lineageId,
      });
      expect(await importNextVersion(first)).toMatchObject({
        status: 'repeated',
        savedCopy: null,
      });
      expect(await importNextVersion(request(lineageId))).toMatchObject({
        status: 'draftReplaced',
        savedCopy: { name: 'Next friends (saved copy)' },
      });
    });

    it('can follow a schema 8 version that cannot be upgraded', async () => {
      const lineageId = lineageOf(
        await separate({
          ...legacyProtocol,
          codebook: {
            ...legacyProtocol.codebook,
            node: {
              person: {
                name: ' ',
                color: 'node-color-seq-1',
                shape: { default: 'circle' },
                variables: {},
              },
            },
          },
        }),
      );
      expect(await openDraft(lineageId)).toMatchObject({ status: 'refused' });

      expect(await importNextVersion(request(lineageId))).toMatchObject({
        status: 'draftReplaced',
      });
      expect(await readDraft(lineageId)).toMatchObject({
        name: 'Next friends',
        baseVersionId: lineageId,
      });
    });

    it('leaves no upgraded draft when the import throws', async () => {
      const lineageId = lineageOf(await separate(legacyProtocol));
      const photo = await uploadPhoto('smile');
      storageConfig.mockRejectedValue(new Error('No storage'));

      await expect(
        importNextVersion({ ...request(lineageId), files: [photo] }),
      ).rejects.toThrow('No storage');
      expect(await readDraft(lineageId)).toBeNull();
    });

    it('makes no draft while somebody still has the lease', async () => {
      const lineageId = lineageOf(await separate(legacyProtocol));
      await confirmMigration({ lineageId, authoringLocale: 'en' });
      const editor = await edit(lineageId);
      await discardDraft({ lineageId, editor, requestId: 'discard' });
      expect(await readDraft(lineageId)).toBeNull();

      expect(await importNextVersion(request(lineageId))).toEqual({
        status: 'held',
        username: 'ada',
        isYou: true,
      });
      expect(await readDraft(lineageId)).toBeNull();
    });

    it('makes no draft of a protocol that was deleted', async () => {
      expect(await importNextVersion(request('deleted'))).toEqual({
        status: 'noDraft',
      });
      expect(await readDraft('deleted')).toBeNull();
    });

    it.each([
      ['a schema 8 version', legacyProtocol],
      ['a version', protocol],
    ])('leaves no draft of %s when a file has expired', async (_, version) => {
      const lineageId = lineageOf(await separate(version));
      expect(
        await importNextVersion({
          ...request(lineageId),
          files: [
            {
              source: 'uploaded',
              assetId: 'photo',
              key: 'not-issued',
            },
          ],
        }),
      ).toEqual({ status: 'filesGone' });
      expect(await readDraft(lineageId)).toBeNull();
    });
  });
});
