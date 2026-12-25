import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cleanupUploadedFiles,
  deleteProtocols,
  getDeletionSummary,
} from '~/actions/protocols';
import { addEvents } from '~/lib/activityFeed';
import { prisma, type TransactionClient } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';
import { acquireLease } from '~/lib/protocol-draft/lease';
import { withLineageLock } from '~/lib/protocol/lineageLock';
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
  addEvents: vi.fn(),
}));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));
vi.mock('~/lib/storage/unreferencedFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/storage/unreferencedFiles')>()),
  sweepUnreferencedFiles: vi.fn(),
  sweepAfterResponse: vi.fn(),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.unreferencedFile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.participant.deleteMany();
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

    it('has unpublished changes when the draft is an upgrade of its version', async () => {
      const { id } = await storeProtocol('older', [], { schemaVersion: 8 });
      await prisma.protocolDraft.create({
        data: { lineageId: id, sections: {}, baseVersionId: id },
      });
      expect(await getDeletionSummary([id])).toMatchObject([
        { hasUnpublishedChanges: true },
      ]);
    });

    it('has no unpublished changes when the draft equals its version', async () => {
      const { id } = await storeProtocol('first', []);
      await prisma.protocolDraft.create({
        data: {
          lineageId: id,
          sections: {},
          baseVersionId: id,
          sequence: 3,
          cleanSequence: 3,
        },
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
    await recordUpload(['left-over']);
    await prisma.protocol.create({
      data: {
        hash: 'stored',
        name: 'Stored',
        schemaVersion: 9,
        lastModified: new Date(),
        stages: [],
        codebook: {},
        originalFileKey: 'a.netcanvas',
      },
    });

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
