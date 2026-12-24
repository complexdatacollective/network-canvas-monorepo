import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withInterfaceText } from '@codaco/interview/supplied-wording';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  CurrentProtocolSchema,
  hashProtocol,
} from '@codaco/protocol-validation';
import { cleanupUploadedFiles, insertProtocol } from '~/actions/protocols';
import { prisma } from '~/lib/db';
import { lockProtocolHash } from '~/lib/protocol/lineageLock';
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
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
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
