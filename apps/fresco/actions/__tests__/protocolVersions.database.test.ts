import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeVersionLive } from '~/actions/protocolVersions';
import { addEvent } from '~/lib/activityFeed';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({
  requireApiAuth: () =>
    Promise.resolve({ user: { userId: 'u', username: 'ada' } }),
}));
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));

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
