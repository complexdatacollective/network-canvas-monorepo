import { createHash } from 'node:crypto';

import { Effect, Layer } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { planCommitResources } from '@codaco/protocol-builder-core/planning/operationPlans';
import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { prisma } from '~/lib/db';
import { AssetStorageError } from '~/lib/storage/errors';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { sweepFiles } from '~/lib/storage/sweepFiles';
import { recordUpload } from '~/lib/storage/unreferencedFiles';

import { applyToDraft, planContextOf, readDraft } from '../draftStore';
import { acquireLease } from '../lease';
import {
  discardStaged,
  listStaged,
  stageKey,
  stageUpload,
} from '../stagedResources';
import type { Editor } from '../types';
import { ada, clearDrafts, createDraft, wait } from './draftFixture';

const { storageConfig } = vi.hoisted(() => ({
  storageConfig: vi.fn<() => Promise<{ provider: string }>>(),
}));
const files = new Map<string, Uint8Array>();
const afterCopy = vi.fn<(from: string) => void>();

vi.mock('server-only', () => ({}));
vi.mock('~/lib/storage/fileUrl', () => ({
  createFileUrlBuilder: () =>
    Promise.resolve((key: string) => `/api/assets/${key}`),
}));
vi.mock('~/lib/storage/config', () => ({ getStorageConfig: storageConfig }));
vi.mock('~/lib/storage/layers/StorageLayer', () => ({
  getStorageLayer: () =>
    Promise.resolve(
      Layer.succeed(AssetStorage, {
        generatePresignedUploadUrls: () => Effect.die('not used'),
        copyAsset: (from, to) => {
          const contents = files.get(from);
          if (!contents) {
            return Effect.fail(
              new AssetStorageError({ cause: 'gone', userMessage: 'gone' }),
            );
          }
          files.set(to, contents);
          afterCopy(from);
          return Effect.void;
        },
        writeAsset: () => Effect.die('not used'),
        confirmAsset: () => Effect.die('not used'),
        deleteAssets: () => Effect.void,
        readAsset: (key) => {
          const contents = files.get(key);
          return contents
            ? Effect.succeed(contents)
            : Effect.fail(
                new AssetStorageError({ cause: 'gone', userMessage: 'gone' }),
              );
        },
      }),
    ),
}));

const LINEAGE = 'study';
const EDIT = {
  lineageId: LINEAGE,
  userId: ada.userId,
  tabId: ada.tabId,
  editId: 'edit-1',
};
const KEY_VALUE = 'pk.the-secret-value';
const PICTURE = new TextEncoder().encode('a picture');
const PICTURE_SHA = createHash('sha256').update(PICTURE).digest('hex');

let editor: Editor;

const upload = async (key: string, contents: Uint8Array = PICTURE) => {
  files.set(key, contents);
  await recordUpload([key]);
};

const stagePicture = (key: string, requestId = key) =>
  stageUpload({
    ...EDIT,
    requestId,
    key,
    type: 'image',
    name: 'Portrait',
    source: 'Portrait.PNG',
    contentType: 'image/png',
  });

const stagedId = async (staged: ReturnType<typeof stagePicture>) => {
  const outcome = await staged;
  if (outcome.status !== 'staged') throw new Error(outcome.status);
  return outcome.resource.id;
};

const commit = (resourceIds: string[], requestId = 'commit-1', edit = EDIT) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'apply',
    requestId,
    promote: { editId: edit.editId, resourceIds },
    plan: (draft, entries) =>
      planCommitResources(planContextOf(draft), entries),
  });

const makeStagedOld = () =>
  prisma.stagedResource.updateMany({
    data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
  });

beforeEach(async () => {
  files.clear();
  afterCopy.mockReset();
  storageConfig.mockResolvedValue({ provider: 'uploadthing' });
  await prisma.unreferencedFile.deleteMany();
  await clearDrafts();
  await createDraft(LINEAGE);
  const lease = await acquireLease(LINEAGE, ada, { takeOver: false });
  if (lease.status !== 'acquired') throw new Error(lease.status);
  editor = lease.editor;
});

describe('stageUpload', () => {
  it('names a file by its contents, and stages it once for a request', async () => {
    await upload('file-1');

    const first = await stagePicture('file-1');
    const second = await stagePicture('file-1');

    expect(first).toMatchObject({
      status: 'staged',
      resource: {
        type: 'image',
        name: 'Portrait',
        source: `${PICTURE_SHA}.png`,
        size: PICTURE.byteLength,
        url: '/api/assets/file-1',
      },
    });
    expect(second).toEqual(first);
    expect(await listStaged(EDIT)).toHaveLength(1);
  });

  it('refuses a file that was not uploaded, is empty or is staged already', async () => {
    files.set('object', PICTURE);
    await upload('empty', new Uint8Array());
    await upload('file-1');
    await stagePicture('file-1');

    expect(await stagePicture('object')).toEqual({ status: 'notUploaded' });
    expect(await stagePicture('empty')).toEqual({ status: 'empty' });
    expect(await stagePicture('file-1', 'another-request')).toEqual({
      status: 'notUploaded',
    });
  });

  it('is not changed by a browser that sends another file to S3 later', async () => {
    storageConfig.mockResolvedValue({ provider: 's3' });
    await upload('file-1');

    const first = await stagePicture('file-1');
    files.set('file-1', new Uint8Array([1]));
    // The same request is a new copy, but not a new resource.
    expect(await stagePicture('file-1')).toEqual(first);
    if (first.status !== 'staged') throw new Error(first.status);
    await commit([first.resource.id]);

    const [asset] = await prisma.asset.findMany();
    expect(asset).toMatchObject({ sha256: PICTURE_SHA });
    expect(asset?.key).not.toBe('file-1');
    expect(files.get(asset?.key ?? '')).toEqual(PICTURE);
  });

  it('describes its own copy when a browser sends another file to S3 meanwhile', async () => {
    storageConfig.mockResolvedValue({ provider: 's3' });
    await upload('file-1');
    afterCopy.mockImplementation((from) => {
      files.set(from, new Uint8Array([1]));
    });

    expect(await stagePicture('file-1')).toMatchObject({
      status: 'staged',
      resource: {
        source: `${PICTURE_SHA}.png`,
        sha256: PICTURE_SHA,
        size: PICTURE.byteLength,
      },
    });
    expect(files.get('file-1')).toEqual(new Uint8Array([1]));
  });

  it.each(['s3', 'uploadthing'])(
    'says that storage does not answer: %s',
    async (provider) => {
      storageConfig.mockResolvedValue({ provider });
      await recordUpload(['lost']);
      expect(await stagePicture('lost')).toEqual({ status: 'unavailable' });
    },
  );
});

describe('listStaged and discardStaged', () => {
  it('reach only the resources of one edit in one tab', async () => {
    await upload('file-1');
    const id = await stagedId(stagePicture('file-1'));

    for (const other of [
      { ...EDIT, editId: 'edit-2' },
      { ...EDIT, tabId: 'ada-2' },
      { ...EDIT, userId: 'ben' },
    ]) {
      expect(await listStaged(other)).toEqual([]);
      expect(await discardStaged(other, id)).toBe(0);
    }
    expect(await listStaged(EDIT)).toHaveLength(1);
  });

  it('never give the value of an API key', async () => {
    const staged = await stageKey({
      ...EDIT,
      requestId: 'key',
      name: 'Mapbox',
      value: KEY_VALUE,
    });
    expect(JSON.stringify([staged, await listStaged(EDIT)])).not.toContain(
      KEY_VALUE,
    );
  });

  it('let a discarded file be deleted', async () => {
    await upload('file-1');
    const id = await stagedId(stagePicture('file-1'));

    expect(await discardStaged(EDIT, id)).toBe(1);

    const deleted: string[] = [];
    await sweepFiles(prisma, (keys) => {
      deleted.push(...keys);
      return Promise.resolve();
    });
    expect(deleted).toEqual(['file-1']);
  });
});

describe('a write that uses staged resources', () => {
  it('makes each one an asset of the draft', async () => {
    await upload('file-1');
    const picture = await stagedId(stagePicture('file-1'));
    const key = await stageKey({
      ...EDIT,
      requestId: 'key',
      name: 'Mapbox',
      value: KEY_VALUE,
    });

    const written = await commit([picture, key.id]);

    expect(written).toMatchObject({
      status: 'applied',
      result: {
        details: { promoted: [{ id: picture }, { id: key.id }] },
      },
    });
    const draft = await readDraft(LINEAGE);
    expect(draft?.sections[ASSETS_SECTION]?.document).toEqual({
      [picture]: {
        type: 'image',
        name: 'Portrait',
        source: `${PICTURE_SHA}.png`,
      },
      [key.id]: { type: 'apikey', name: 'Mapbox' },
    });
    const assets = await prisma.asset.findMany({ orderBy: { type: 'asc' } });
    expect(assets).toMatchObject([
      { key: key.id, assetId: key.id, value: KEY_VALUE, size: 0, url: '' },
      {
        key: 'file-1',
        assetId: picture,
        name: `${PICTURE_SHA}.png`,
        sha256: PICTURE_SHA,
        value: null,
      },
    ]);
    expect(draft?.assets).toHaveLength(2);
    expect(await listStaged(EDIT)).toEqual([]);
    expect(await prisma.unreferencedFile.count()).toBe(0);

    const events = await prisma.protocolDraftEvent.findMany();
    const stored = JSON.stringify([written, events, draft], (_key, value) =>
      typeof value === 'bigint' ? String(value) : value,
    );
    expect(stored).toContain('Mapbox');
    expect(stored).not.toContain(KEY_VALUE);
  });

  it('gives a repeated request the first answer', async () => {
    await upload('file-1');
    const picture = await stagedId(stagePicture('file-1'));

    const first = await commit([picture]);
    const second = await commit([picture]);

    if (first.status !== 'applied') throw new Error(first.status);
    expect(second).toEqual({ status: 'repeated', result: first.result });
  });

  it('writes nothing when a resource is not staged in that edit', async () => {
    await upload('file-1');
    const picture = await stagedId(stagePicture('file-1'));

    await expect(commit([picture, 'unknown'])).resolves.toEqual({
      status: 'promotionFailed',
      resourceId: 'unknown',
    });
    await expect(
      commit([picture], 'commit-2', { ...EDIT, editId: 'edit-2' }),
    ).resolves.toEqual({ status: 'promotionFailed', resourceId: picture });
    expect(await prisma.asset.count()).toBe(0);
    expect(await listStaged(EDIT)).toHaveLength(1);
  });

  it('writes nothing when the file is about to be deleted', async () => {
    await upload('file-1');
    const picture = await stagedId(stagePicture('file-1'));
    await prisma.unreferencedFile.updateMany({
      data: { claimedAt: new Date() },
    });

    await expect(commit([picture])).resolves.toEqual({
      status: 'promotionFailed',
      resourceId: picture,
    });
    expect((await readDraft(LINEAGE))?.sequence).toBe(0n);
    expect(await prisma.asset.count()).toBe(0);
  });

  it.each([
    ['discard', () => discardStaged(EDIT)],
    ['sweep', () => sweepFiles(prisma, () => Promise.resolve())],
  ])('loses nothing to a %s that runs meanwhile', async (_name, remove) => {
    await upload('file-1');
    const picture = await stagedId(stagePicture('file-1'));
    const key = await stageKey({
      ...EDIT,
      requestId: 'key',
      name: 'Mapbox',
      value: KEY_VALUE,
    });
    await makeStagedOld();

    const [written, removed] = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT key FROM "UnreferencedFile" FOR UPDATE`;
      const writing = commit([picture, key.id]);
      await vi.waitFor(async () => {
        const [blocked] = await prisma.$queryRaw<{ count: bigint }[]>`
          SELECT count(*) FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'`;
        expect(blocked?.count).toBe(1n);
      });
      const removing = remove();
      await Promise.race([removing, wait(500)]);
      return [() => writing, () => removing] as const;
    });

    expect(await written()).toMatchObject({ status: 'applied' });
    expect(await removed()).toBe(0);
    expect((await readDraft(LINEAGE))?.assets).toHaveLength(2);
    expect(await prisma.asset.count({ where: { value: KEY_VALUE } })).toBe(1);
  });

  it('and a discard at the same moment do not both succeed', async () => {
    const key = await stageKey({
      ...EDIT,
      requestId: 'key',
      name: 'Mapbox',
      value: KEY_VALUE,
    });
    const outcomes = await Promise.all([discardStaged(EDIT), commit([key.id])]);

    const draft = await readDraft(LINEAGE);
    expect(
      Object.keys(draft?.sections[ASSETS_SECTION]?.document ?? {}),
    ).toEqual(draft?.assets.map(({ assetId }) => assetId));
    expect(outcomes[1].status).toBe(
      outcomes[0] === 1 ? 'promotionFailed' : 'applied',
    );
  });

  it('keeps the resources staged when the plan is refused', async () => {
    await upload('file-1');
    const picture = await stagedId(stagePicture('file-1'));

    const outcome = await applyToDraft({
      lineageId: LINEAGE,
      editor,
      operation: 'apply',
      requestId: 'refused',
      promote: { editId: EDIT.editId, resourceIds: [picture] },
      plan: () => ({ status: 'notFound' as const }),
    });

    expect(outcome.status).toBe('refused');
    expect(await listStaged(EDIT)).toHaveLength(1);
    expect(await prisma.unreferencedFile.count()).toBe(1);
  });
});

it('deletes what stayed staged for a day', async () => {
  await stageKey({
    ...EDIT,
    requestId: 'old',
    name: 'Old',
    value: KEY_VALUE,
  });
  await makeStagedOld();
  await stageKey({
    ...EDIT,
    requestId: 'new',
    name: 'New',
    value: KEY_VALUE,
  });

  await sweepFiles(prisma, () => Promise.resolve());

  expect(await listStaged(EDIT)).toMatchObject([{ name: 'New' }]);
});
