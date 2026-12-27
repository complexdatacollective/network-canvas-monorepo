import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createBlankProtocol,
  createProtocolFromTemplate,
  duplicateProtocol,
  startDraft,
} from '~/actions/createProtocol';
import { addEvent } from '~/lib/activityFeed';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { readDraft } from '~/lib/protocol-draft/draftStore';
import { listTemplates } from '~/lib/protocol-templates/templates';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { recordUpload } from '~/lib/storage/unreferencedFiles';

const { requireApiAuth, isStorageReady, written } = vi.hoisted(() => ({
  requireApiAuth: vi.fn(),
  isStorageReady: vi.fn<() => Promise<boolean>>(),
  written: vi.fn<(name: string, size: number) => void>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/i18n/server', async () => {
  const { createAppIntl } = await import('@codaco/app-i18n/messages');
  return { getServerIntl: async () => createAppIntl({ locale: 'en' }) };
});
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));
vi.mock('~/queries/storageProvider', () => ({ isStorageReady }));
vi.mock('~/lib/storage/config', () => ({
  getStorageConfig: async () => ({ provider: 's3' }),
}));
vi.mock(import('~/lib/storage/unreferencedFiles'), async (original) => {
  const actual = await original();
  return { ...actual, recordUpload: vi.fn(actual.recordUpload) };
});
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        writeAsset: ({ name, contents }) => {
          written(name, contents.byteLength);
          return Effect.succeed(`key-${written.mock.calls.length}`);
        },
      }),
    ),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  requireApiAuth.mockResolvedValue({
    user: { userId: 'ada', username: 'ada' },
  });
  isStorageReady.mockResolvedValue(true);
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
});

const blank = { name: 'Friends', locales: ['en', 'es'], defaultLocale: 'es' };

describe('a visitor who is not signed in', () => {
  it('cannot create a protocol', async () => {
    requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
    await expect(createBlankProtocol(blank)).rejects.toThrow('Unauthorized');
    await expect(
      createProtocolFromTemplate({ templateId: 'sample', name: 'Sample' }),
    ).rejects.toThrow('Unauthorized');
    await expect(duplicateProtocol('a')).rejects.toThrow('Unauthorized');
    await expect(startDraft('a')).rejects.toThrow('Unauthorized');
    expect(await prisma.protocolDraft.count()).toBe(0);
  });
});

describe('a new protocol', () => {
  it('is an unpublished draft with the languages that were chosen', async () => {
    const { lineageId } = await createBlankProtocol(blank);

    const draft = await readDraft(lineageId);
    expect(draft).toMatchObject({ name: 'Friends' });
    expect(JSON.stringify(draft?.sections)).toContain('"defaultLocale":"es"');
    expect(await prisma.protocol.count()).toBe(0);
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Created',
      'User ada created protocol "Friends"',
      {
        kind: 'protocolCreated',
        values: { username: 'ada', protocol: 'Friends' },
      },
    );
    expect(vi.mocked(safeUpdateTag).mock.calls.flat()).toContain(
      'activityFeed',
    );
  });

  it.each([
    ['no name', { ...blank, name: ' ' }],
    [
      'a default language that is not one of them',
      { ...blank, locales: ['en'] },
    ],
  ])('is refused with %s', async (_, input) => {
    await expect(createBlankProtocol(input)).rejects.toThrow();
    expect(await prisma.protocolDraft.count()).toBe(0);
  });
});

describe('a protocol from a template', () => {
  it('can be made from every template and from the sample', async () => {
    const templates = await listTemplates();
    expect(templates).toHaveLength(10);
    expect(
      templates.filter(({ hasFiles }) => hasFiles).map(({ id }) => id),
    ).toEqual(expect.arrayContaining(['transnational-networks', 'sample']));

    for (const { id, name } of templates) {
      expect(
        await createProtocolFromTemplate({ templateId: id, name }),
      ).toMatchObject({ status: 'created', name });
    }
    expect(await prisma.protocolDraft.count()).toBe(10);
    // Nothing is published until a researcher does it.
    expect(await prisma.protocol.count()).toBe(0);
  });

  it('gets its name, its files and its API key', async () => {
    const outcome = await createProtocolFromTemplate({
      templateId: 'transnational-networks',
      name: 'My study',
    });
    if (outcome.status !== 'created') throw new Error(outcome.status);

    const draft = await prisma.protocolDraft.findUniqueOrThrow({
      where: { lineageId: outcome.lineageId },
      include: { assets: true },
    });
    expect(draft.name).toBe('My study');
    expect(draft.assets.map(({ type }) => type).toSorted()).toEqual([
      'apikey',
      'geojson',
    ]);
    const key = draft.assets.find(({ type }) => type === 'apikey');
    // Compared as booleans, so that a failure does not print the key.
    expect(Boolean(key?.value)).toBe(true);
    expect(JSON.stringify(draft.sections).includes(key?.value ?? '')).toBe(
      false,
    );
    expect(await prisma.unreferencedFile.count()).toBe(0);
  });

  it('uses the stored files again the second time', async () => {
    const create = () =>
      createProtocolFromTemplate({ templateId: 'sample', name: 'Sample' });
    await create();
    expect(written).toHaveBeenCalledTimes(10);
    await create();
    expect(written).toHaveBeenCalledTimes(10);
    expect(await prisma.asset.count()).toBe(10);
  });

  it('uploads a file again when its first upload cannot be used any more', async () => {
    // An upload without a record is one that a sweep has already deleted.
    vi.mocked(recordUpload).mockResolvedValueOnce();
    expect(
      await createProtocolFromTemplate({
        templateId: 'transnational-networks',
        name: 'My study',
      }),
    ).toMatchObject({ status: 'created' });
    expect(written).toHaveBeenCalledTimes(2);
    expect(
      await prisma.asset.findMany({ where: { type: 'geojson' } }),
    ).toMatchObject([{ key: 'key-2' }]);
  });

  it('needs file storage only when it contains files', async () => {
    isStorageReady.mockResolvedValue(false);
    expect(
      await createProtocolFromTemplate({
        templateId: 'sample',
        name: 'Sample',
      }),
    ).toEqual({ status: 'noStorage' });
    expect(written).not.toHaveBeenCalled();
    expect(await prisma.protocolDraft.count()).toBe(0);

    expect(
      await createProtocolFromTemplate({
        templateId: 'mental-health-networks',
        name: 'Support',
      }),
    ).toMatchObject({ status: 'created' });
  });

  it('is refused when there is no such template', async () => {
    await expect(
      createProtocolFromTemplate({ templateId: '../sample', name: 'Sample' }),
    ).rejects.toThrow('no such template');
  });
});

const createLiveVersion = (
  lineageId: string,
  assetManifest: Record<string, Record<string, string>> = {},
) =>
  prisma.protocol.create({
    data: {
      id: lineageId,
      lineageId,
      versionNumber: 1,
      name: 'Friends',
      ownName: 'Friends',
      hash: 'hash',
      schemaVersion: 9,
      lastModified: new Date(),
      liveSince: new Date(),
      originalFileKey: 'file',
      originalFileUrl: '',
      stages: [
        {
          id: '6c662896-1336-467b-ab94-c203ab5069be',
          type: 'FinishSession',
          label: 'Finish',
          outcome: 'completed',
          mode: 'confirmation',
          content: { en: 'The end' },
          finishedContent: { en: 'Thank you' },
        },
      ],
      assetManifest,
      codebook: { node: {}, edge: {}, ego: {} },
      localization: { defaultLocale: 'en', locales: ['en'] },
    },
  });

describe('a duplicate', () => {
  it('is a new protocol with the contents of the draft', async () => {
    const first = await createProtocolFromTemplate({
      templateId: 'transnational-networks',
      name: 'My study',
    });
    if (first.status !== 'created') throw new Error(first.status);

    const outcome = await duplicateProtocol(first.lineageId);

    expect(outcome).toMatchObject({
      status: 'created',
      name: 'My study (copy)',
    });
    if (outcome.status !== 'created') throw new Error(outcome.status);
    expect(outcome.lineageId).not.toBe(first.lineageId);
    expect(
      await prisma.protocolDraft.findUniqueOrThrow({
        where: { lineageId: outcome.lineageId },
        select: { name: true, _count: { select: { assets: true } } },
      }),
    ).toEqual({ name: 'My study (copy)', _count: { assets: 2 } });
    // The files are stored once.
    expect(await prisma.asset.count()).toBe(2);
  });

  it('is a copy of the live version when there is no draft', async () => {
    const { lineageId } = await createBlankProtocol(blank);
    await prisma.protocolDraft.deleteMany();
    await createLiveVersion(lineageId);

    const outcome = await duplicateProtocol(lineageId);

    expect(outcome).toMatchObject({
      status: 'created',
      name: 'Friends (copy)',
    });
    expect(await prisma.protocolDraft.findMany()).toMatchObject([
      { name: 'Friends (copy)', baseVersionId: null },
    ]);
    // The protocol itself does not get a draft.
    expect(await readDraft(lineageId)).toBeNull();

    expect(await startDraft(lineageId)).toEqual({ status: 'open' });
    expect(await readDraft(lineageId)).toMatchObject({ name: 'Friends' });
  });

  it('is a copy of the draft when there is also a live version', async () => {
    const { lineageId } = await createBlankProtocol(blank);
    await createLiveVersion(lineageId);
    vi.mocked(addEvent).mockClear();

    const outcome = await duplicateProtocol(lineageId);

    if (outcome.status !== 'created') throw new Error(outcome.status);
    const copy = await readDraft(outcome.lineageId);
    expect(copy).toMatchObject({ name: 'Friends (copy)', baseVersionId: null });
    // The default language of the live version is English.
    expect(JSON.stringify(copy?.sections)).toContain('"defaultLocale":"es"');
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Created',
      expect.any(String),
      {
        kind: 'protocolCreated',
        values: { username: 'ada', protocol: 'Friends (copy)' },
      },
    );
  });

  it('is a copy of the live version when an unchanged draft is of another version', async () => {
    const { lineageId } = await createBlankProtocol(blank);
    const { stages, codebook } = await createLiveVersion(lineageId);
    // Version 2 was live before version 1 was made live again.
    const second = await prisma.protocol.create({
      data: {
        lineageId,
        versionNumber: 2,
        name: 'Friends',
        ownName: 'Friends',
        hash: 'hash 2',
        schemaVersion: 9,
        lastModified: new Date(),
        liveSince: new Date(0),
        stages: stages ?? [],
        codebook: codebook ?? {},
      },
    });
    await prisma.protocolDraft.update({
      where: { lineageId },
      data: { baseVersionId: second.id },
    });

    const outcome = await duplicateProtocol(lineageId);

    if (outcome.status !== 'created') throw new Error(outcome.status);
    const copy = await readDraft(outcome.lineageId);
    expect(JSON.stringify(copy?.sections)).toContain('"defaultLocale":"en"');
  });

  it('does not get a resource that the live version lacks from another protocol', async () => {
    await createLiveVersion('study', {
      photo: { type: 'image', name: 'Photo', source: 'photo.png' },
      map: { type: 'image', name: 'Map', source: 'map.png' },
    });
    const image = { type: 'image', url: '', size: 1 };
    await prisma.asset.create({
      data: {
        ...image,
        key: 'own-key',
        assetId: 'map',
        name: 'map.png',
        protocols: { connect: { id: 'study' } },
      },
    });
    await prisma.asset.create({
      data: { ...image, key: 'other-key', assetId: 'photo', name: 'photo.png' },
    });

    const outcome = await duplicateProtocol('study');

    if (outcome.status !== 'created') throw new Error(outcome.status);
    const copy = await readDraft(outcome.lineageId);
    expect(copy?.assets.map(({ key }) => key)).toEqual(['own-key']);
  });

  describe('of a version without the names of its resources', () => {
    const createNameless = async (originalFileKey: string | null) => {
      await createLiveVersion('study');
      await prisma.protocol.update({
        where: { id: 'study' },
        data: {
          assetManifest: Prisma.DbNull,
          originalFileKey,
          assets: {
            create: {
              key: 'photo',
              assetId: 'photo',
              name: 'f3a1.png',
              type: 'image',
              url: '',
              size: 1,
            },
          },
        },
      });
    };

    it('says that they are lost, as does a new draft, but only once', async () => {
      await createNameless(null);
      expect(await duplicateProtocol('study')).toMatchObject({
        status: 'created',
        namesLost: true,
      });
      expect(await startDraft('study')).toEqual({
        status: 'open',
        namesLost: true,
      });
      expect(await startDraft('study')).toEqual({ status: 'open' });
    });

    it('is not made while the original file cannot be read', async () => {
      await createNameless('file');
      await expect(duplicateProtocol('study')).rejects.toThrow('read now');
      await expect(startDraft('study')).rejects.toThrow('read now');
      expect(await prisma.protocolDraft.count()).toBe(0);
    });
  });

  it('does not upgrade a schema 8 protocol', async () => {
    await prisma.protocol.create({
      data: {
        id: 'old',
        lineageId: 'old',
        versionNumber: 1,
        name: 'Old',
        hash: 'old',
        schemaVersion: 8,
        assetManifest: {},
        lastModified: new Date(),
        liveSince: new Date(),
        originalFileKey: 'file',
        originalFileUrl: '',
        stages: [],
        codebook: { node: {}, edge: {}, ego: {} },
      },
    });
    expect(await duplicateProtocol('old')).toEqual({ status: 'needsUpgrade' });
    expect(await startDraft('old')).toEqual({ status: 'needsUpgrade' });
    expect(await prisma.protocolDraft.count()).toBe(0);
  });

  it('is not made when the protocol was deleted', async () => {
    expect(await duplicateProtocol('gone')).toEqual({ status: 'notFound' });
    expect(await startDraft('gone')).toEqual({ status: 'notFound' });
  });
});
