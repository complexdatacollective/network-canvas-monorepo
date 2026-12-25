import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { prisma } from '~/lib/db';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

import {
  claimUploads,
  expireUploads,
  recordUpload,
  releaseFiles,
  sweepUnreferencedFiles,
} from '../unreferencedFiles';

const { deleteFromStorage } = vi.hoisted(() => ({
  deleteFromStorage: vi.fn<(keys: string[]) => Promise<void>>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.mock(AssetStorage, {
        deleteAssets: (keys) =>
          Effect.tryPromise({
            try: () => deleteFromStorage(keys),
            catch: (cause) =>
              new AssetStorageError({ cause, userMessage: 'Failed' }),
          }),
      }),
    ),
}));

const HOUR = 60 * 60 * 1000;
const fromNow = (milliseconds: number) => new Date(Date.now() + milliseconds);

const claim = (keys: string[]) =>
  prisma.$transaction((tx) => claimUploads(tx, keys));
const release = (keys: string[]) =>
  prisma.$transaction((tx) => releaseFiles(tx, keys));
const storedKeys = async () =>
  (await prisma.unreferencedFile.findMany({ orderBy: { key: 'asc' } })).map(
    ({ key }) => key,
  );

const storeAsset = (key: string, type = 'image') =>
  prisma.asset.create({
    data: {
      key,
      assetId: `asset-${key}`,
      name: key,
      type,
      url: '',
      size: 1,
    },
  });

const storeProtocol = (originalFileKey: string, assetKeys: string[] = []) =>
  prisma.protocol.create({
    data: {
      hash: `hash-${originalFileKey}`,
      name: 'Study',
      schemaVersion: 9,
      lastModified: new Date(),
      stages: [],
      codebook: {},
      originalFileKey,
      assets: { connect: assetKeys.map((key) => ({ key })) },
    },
  });

/** Chooses an uploaded file in a dialog of a draft. */
const stageFile = async (key: string) => {
  const user = await prisma.user.create({ data: { username: 'Ana Ruiz' } });
  await prisma.protocolDraft.create({ data: { lineageId: 'study' } });
  await prisma.stagedResource.create({
    data: {
      id: 'staged',
      lineageId: 'study',
      userId: user.id,
      tabId: 'tab',
      editId: 'edit',
      requestId: 'request',
      type: 'image',
      name: 'Photo',
      key,
    },
  });
};

beforeEach(async () => {
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
  await prisma.user.deleteMany();
  deleteFromStorage.mockReset();
  deleteFromStorage.mockResolvedValue();
});

describe('an upload', () => {
  it('stays for 24 hours', async () => {
    await recordUpload(['a']);

    const row = await prisma.unreferencedFile.findUniqueOrThrow({
      where: { key: 'a' },
    });
    expect(row.claimedAt).toBeNull();
    expect(
      Math.abs(row.deleteAfter.getTime() - (Date.now() + 24 * HOUR)),
    ).toBeLessThan(60_000);

    expect(await sweepUnreferencedFiles()).toBe(0);
    expect(deleteFromStorage).not.toHaveBeenCalled();
    expect(await storedKeys()).toEqual(['a']);
  });

  it('may be recorded twice', async () => {
    await recordUpload(['a', 'b']);
    await recordUpload(['b', 'b', 'c']);
    expect(await storedKeys()).toEqual(['a', 'b', 'c']);
  });

  it('is deleted after that time', async () => {
    await recordUpload(['a', 'b']);
    await prisma.unreferencedFile.update({
      where: { key: 'a' },
      data: { deleteAfter: fromNow(-1000) },
    });

    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(deleteFromStorage.mock.calls).toEqual([[['a']]]);
    expect(await storedKeys()).toEqual(['b']);
  });

  it('is not deleted once a protocol has claimed it', async () => {
    await recordUpload(['a', 'b']);
    await prisma.unreferencedFile.updateMany({
      data: { deleteAfter: fromNow(-1000) },
    });

    expect(await claim(['a', 'a'])).toEqual({ status: 'ok' });
    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(deleteFromStorage.mock.calls).toEqual([[['b']]]);
  });
});

describe('expireUploads', () => {
  it('leaves alone a file that somebody chose in a dialog that is open', async () => {
    await recordUpload(['a', 'b']);
    await stageFile('a');

    await expireUploads(['a', 'b']);
    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(await storedKeys()).toEqual(['a']);
  });
});

describe('claimUploads', () => {
  it('names the files that cannot be used, and claims none', async () => {
    await recordUpload(['a']);
    expect(await claim(['a', 'gone'])).toEqual({
      status: 'expired',
      keys: ['gone'],
    });
    expect(await storedKeys()).toEqual(['a']);
  });

  it('accepts an empty list', async () => {
    expect(await claim([])).toEqual({ status: 'ok' });
  });

  it('gives expired for a file that a sweep has started to delete', async () => {
    await release(['a']);
    let duringSweep: unknown;
    deleteFromStorage.mockImplementation(async () => {
      duringSweep = await claim(['a']);
    });

    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(duringSweep).toEqual({ status: 'expired', keys: ['a'] });
  });

  it('keeps the file from a sweep that starts before the claim is committed', async () => {
    await release(['a']);
    await prisma.$transaction(async (tx) => {
      expect(await claimUploads(tx, ['a'])).toEqual({ status: 'ok' });
      expect(await sweepUnreferencedFiles()).toBe(0);
      await tx.asset.create({
        data: {
          key: 'a',
          assetId: 'a',
          name: 'a',
          type: 'image',
          url: '',
          size: 1,
        },
      });
    });

    expect(await sweepUnreferencedFiles()).toBe(0);
    expect(deleteFromStorage).not.toHaveBeenCalled();
  });
});

describe('releaseFiles', () => {
  it('makes a file due at once, and also an upload that had time left', async () => {
    await recordUpload(['a']);
    await release(['a', 'b', 'b', '']);

    expect(await sweepUnreferencedFiles()).toBe(2);
    expect(deleteFromStorage.mock.calls[0]?.[0].toSorted()).toEqual(['a', 'b']);
    expect(await storedKeys()).toEqual([]);
  });

  it('never releases a file that another version or a draft uses', async () => {
    await storeAsset('by-version');
    await storeProtocol('original.netcanvas', ['by-version']);
    await storeAsset('by-draft');
    await prisma.protocolDraft.create({
      data: { lineageId: 'l', assets: { connect: { key: 'by-draft' } } },
    });

    await release(['by-version', 'by-draft', 'original.netcanvas', 'unused']);

    expect(await storedKeys()).toEqual(['unused']);
    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(deleteFromStorage.mock.calls).toEqual([[['unused']]]);
  });

  it('leaves alone a file that somebody chose in a dialog that is open', async () => {
    await recordUpload(['a']);
    await stageFile('a');
    await release(['a']);
    expect(await sweepUnreferencedFiles()).toBe(0);
    expect(await storedKeys()).toEqual(['a']);
  });
});

describe('releaseFiles and an API key', () => {
  it('releases a file that has the same key as an API key', async () => {
    await storeAsset('api-key', 'apikey');
    await storeAsset('image');
    await release(['api-key', 'image']);
    expect(await storedKeys()).toEqual(['api-key']);
  });
});

describe('sweepUnreferencedFiles', () => {
  it('does not delete a file that came into use after it was released', async () => {
    await release(['asset', 'original', 'unused']);
    await storeAsset('asset');
    await storeProtocol('original');

    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(deleteFromStorage.mock.calls).toEqual([[['unused']]]);
  });

  it('deletes a waiting file that has the same key as an API key', async () => {
    await storeAsset('api-key', 'apikey');
    await storeAsset('image');
    await prisma.unreferencedFile.createMany({
      data: ['api-key', 'image'].map((key) => ({
        key,
        deleteAfter: fromNow(-1000),
      })),
    });

    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(deleteFromStorage.mock.calls).toEqual([[['api-key']]]);
  });

  it('keeps the row when storage fails, and tries again after 10 minutes', async () => {
    await release(['a']);
    deleteFromStorage.mockRejectedValueOnce(new Error('storage is down'));
    await expect(sweepUnreferencedFiles()).rejects.toThrow();
    expect(await storedKeys()).toEqual(['a']);

    expect(await sweepUnreferencedFiles()).toBe(0);
    expect(deleteFromStorage).toHaveBeenCalledTimes(1);

    await prisma.unreferencedFile.update({
      where: { key: 'a' },
      data: { claimedAt: fromNow(-9 * 60_000) },
    });
    expect(await sweepUnreferencedFiles()).toBe(0);

    await prisma.unreferencedFile.update({
      where: { key: 'a' },
      data: { claimedAt: fromNow(-11 * 60_000) },
    });
    expect(await sweepUnreferencedFiles()).toBe(1);
    expect(await storedKeys()).toEqual([]);
  });

  it('deletes each file once when several sweeps run at the same time', async () => {
    const keys = Array.from({ length: 30 }, (_, index) => `file-${index}`);
    await release(keys);

    const counts = await Promise.all(
      Array.from({ length: 5 }, () => sweepUnreferencedFiles()),
    );

    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(30);
    expect(
      deleteFromStorage.mock.calls.flatMap(([deleted]) => deleted).toSorted(),
    ).toEqual(keys.toSorted());
  });

  it('deletes the changes of a draft after 30 days', async () => {
    const event = (sequence: bigint, createdAt: Date) => ({
      sequence,
      operation: 'edit',
      requestId: `request-${sequence}`,
      changes: [],
      result: {},
      authorName: 'ada',
      createdAt,
    });
    await prisma.protocolDraft.create({
      data: {
        lineageId: 'l',
        events: {
          create: [
            event(1n, fromNow(-31 * 24 * HOUR)),
            event(2n, fromNow(-29 * 24 * HOUR)),
          ],
        },
      },
    });

    await sweepUnreferencedFiles();

    expect(
      await prisma.protocolDraftEvent.findMany({ select: { sequence: true } }),
    ).toEqual([{ sequence: 2n }]);
  });
});
