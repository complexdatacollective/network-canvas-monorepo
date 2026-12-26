import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  makeVersionLive,
  publishProtocol,
  reviewPublication,
} from '~/actions/protocolVersions';
import { addEvent } from '~/lib/activityFeed';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { acquireLease } from '~/lib/protocol-draft/lease';
import { createProtocol } from '~/lib/protocol-draft/openDraft';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import { sweepAfterResponse } from '~/lib/storage/unreferencedFiles';

const { requireApiAuth } = vi.hoisted(() => ({ requireApiAuth: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));
vi.mock('~/lib/storage/unreferencedFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/storage/unreferencedFiles')>()),
  sweepAfterResponse: vi.fn(),
}));

const DAY = 86_400_000;

const storeVersion = (
  id: string,
  version: { lineageId?: string; versionNumber?: number; liveSince?: Date },
) =>
  prisma.protocol.create({
    data: {
      id,
      hash: 'hash',
      name: 'Friends.netcanvas',
      ownName: 'Friends',
      schemaVersion: 9,
      lastModified: new Date(),
      stages: [],
      codebook: {},
      ...version,
    },
  });

beforeEach(async () => {
  vi.clearAllMocks();
  requireApiAuth.mockResolvedValue({ user: { userId: 'u', username: 'ada' } });
  await prisma.protocolDraft.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.create({ data: { id: 'u', username: 'ada' } });
  await prisma.protocol.deleteMany();
  await storeVersion('one', {});
  await storeVersion('two', {
    lineageId: 'one',
    versionNumber: 2,
    liveSince: new Date(Date.now() + DAY),
  });
  await storeVersion('other', {});
});

describe('makeVersionLive', () => {
  it('refuses a visitor who is not signed in', async () => {
    requireApiAuth.mockRejectedValue(new Error('Unauthorized'));

    await expect(
      makeVersionLive({ lineageId: 'one', versionId: 'one' }),
    ).rejects.toThrow('Unauthorized');

    expect((await resolveLiveVersion('one'))?.id).toBe('two');
    expect(addEvent).not.toHaveBeenCalled();
  });

  it('makes an earlier version the live one, even after a version whose time is in the future', async () => {
    expect(
      await makeVersionLive({ lineageId: 'one', versionId: 'one' }),
    ).toEqual({ status: 'live', versionNumber: 1 });

    expect(await resolveLiveVersion('two')).toEqual({
      id: 'one',
      lineageId: 'one',
      versionNumber: 1,
    });
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Version Made Live',
      'User ada made version 1 of protocol "Friends" the live version',
      {
        kind: 'protocolVersionMadeLive',
        values: { username: 'ada', protocol: 'Friends', version: 1 },
      },
      { schemaVersion: 9, versionNumber: 1 },
    );
    expect(new Set(vi.mocked(safeUpdateTag).mock.calls.flat())).toEqual(
      new Set([
        'activityFeed',
        'getInterviews',
        'getProtocols',
        'summaryStatistics',
      ]),
    );

    await makeVersionLive({ lineageId: 'one', versionId: 'two' });
    expect((await resolveLiveVersion('one'))?.id).toBe('two');
  });

  it('changes and records nothing for the version that is already live', async () => {
    const before = await prisma.protocol.findMany({ orderBy: { id: 'asc' } });

    expect(
      await makeVersionLive({ lineageId: 'one', versionId: 'two' }),
    ).toEqual({ status: 'live', versionNumber: 2 });

    expect(await prisma.protocol.findMany({ orderBy: { id: 'asc' } })).toEqual(
      before,
    );
    expect(addEvent).not.toHaveBeenCalled();
  });

  it('refuses a version of another protocol, and one that does not exist', async () => {
    for (const versionId of ['other', 'nothing']) {
      expect(await makeVersionLive({ lineageId: 'one', versionId })).toEqual({
        status: 'notFound',
      });
    }
    // The id of a later version is not the id of the protocol.
    expect(
      await makeVersionLive({ lineageId: 'two', versionId: 'two' }),
    ).toEqual({ status: 'notFound' });
    expect((await resolveLiveVersion('one'))?.id).toBe('two');
    expect(addEvent).not.toHaveBeenCalled();
  });
});

describe('publishing a draft', () => {
  const start = async () => {
    const { lineageId } = await createProtocol({
      document: createEmptyProtocol({ name: 'Study' }),
    });
    const lease = await acquireLease(
      lineageId,
      { userId: 'u', username: 'ada', tabId: 'tab' },
      { takeOver: false },
    );
    if (lease.status !== 'acquired') throw new Error(lease.status);
    return {
      lineageId,
      tabId: 'tab',
      fence: lease.editor.fence,
      requestId: 'request',
      reviewedSequence: 0n,
    };
  };

  it('publishes what was reviewed, and records it once when the answer is lost', async () => {
    const request = await start();
    const { lineageId } = request;
    expect(await reviewPublication(lineageId)).toMatchObject({
      sequence: request.reviewedSequence,
      nextVersion: 1,
    });

    const publication = { versionId: lineageId, versionNumber: 1 };
    expect(await publishProtocol({ ...request, note: 'First' })).toEqual({
      status: 'published',
      name: 'Study',
      ...publication,
    });
    expect(await publishProtocol({ ...request, note: 'First' })).toEqual({
      status: 'repeated',
      ...publication,
    });

    expect(await prisma.protocol.findMany({ where: { lineageId } })).toEqual([
      expect.objectContaining({ publishedById: 'u', versionNote: 'First' }),
    ]);
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Published',
      'User ada published version 1 of protocol "Study"',
      {
        kind: 'protocolPublished',
        values: { username: 'ada', protocol: 'Study', version: 1 },
      },
      { schemaVersion: 9, versionNumber: 1 },
    );
    expect(sweepAfterResponse).toHaveBeenCalledOnce();
    expect(new Set(vi.mocked(safeUpdateTag).mock.calls.flat())).toEqual(
      new Set([
        'activityFeed',
        'getInterviews',
        'getProtocols',
        'summaryStatistics',
      ]),
    );
  });

  it('records nothing when nothing was published', async () => {
    const request = await start();

    expect(await publishProtocol({ ...request, reviewedSequence: 5n })).toEqual(
      { status: 'changed', sequence: 0n },
    );

    expect(addEvent).not.toHaveBeenCalled();
    expect(sweepAfterResponse).not.toHaveBeenCalled();
    expect(safeUpdateTag).not.toHaveBeenCalled();
  });

  it('refuses a visitor who is not signed in', async () => {
    const request = await start();
    requireApiAuth.mockRejectedValue(new Error('Unauthorized'));

    await expect(reviewPublication(request.lineageId)).rejects.toThrow(
      'Unauthorized',
    );
    await expect(publishProtocol(request)).rejects.toThrow('Unauthorized');

    expect(
      await prisma.protocol.count({ where: { lineageId: request.lineageId } }),
    ).toBe(0);
  });
});
