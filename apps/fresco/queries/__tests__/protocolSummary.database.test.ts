import { beforeEach, describe, expect, it, vi } from 'vitest';

import { prisma } from '~/lib/db';
import { createVersion, day } from '~/lib/db/__tests__/database/versionFixture';
import { type Prisma } from '~/lib/db/generated/client';

import { getProtocolSummary, listProtocols } from '../protocolSummary';

const createInterview = async (
  protocolId: string,
  times: Pick<
    Prisma.InterviewUncheckedCreateInput,
    'startTime' | 'finishTime' | 'exportTime'
  >,
) => {
  const participant = await prisma.participant.create({
    data: { identifier: crypto.randomUUID() },
  });
  return prisma.interview.create({
    data: { protocolId, participantId: participant.id, network: {}, ...times },
  });
};

beforeEach(async () => {
  await prisma.interview.deleteMany();
  await prisma.participant.deleteMany();
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.user.deleteMany();
});

describe('getProtocolSummary', () => {
  it('is null for an id that no protocol has', async () => {
    await createVersion('a');
    expect(await getProtocolSummary('other')).toBeNull();
  });

  it('is null for the id of a later version, which is not in any address', async () => {
    await createVersion('a');
    await createVersion('b', { lineageId: 'a', versionNumber: 2 });
    expect(await getProtocolSummary('b')).toBeNull();
  });

  it('reads one protocol that was stored before versions existed', async () => {
    await createVersion('a', {
      name: 'Study.netcanvas',
      schemaVersion: 8,
      stages: [{ id: '1' }, { id: '2' }],
    });
    expect(await getProtocolSummary('a')).toMatchObject({
      lineageId: 'a',
      name: 'Study',
      versionCount: 1,
      draft: null,
      live: { rowId: 'a', versionNumber: 1, schemaVersion: 8, stageCount: 2 },
      versions: [{ rowId: 'a', isLive: true }],
      lastInterviewAt: null,
    });
  });

  it('counts the interviews of each version, and of all of them', async () => {
    await createVersion('a', { liveSince: day(1) });
    await createVersion('b', {
      lineageId: 'a',
      versionNumber: 2,
      liveSince: day(2),
    });
    await createInterview('a', {
      startTime: day(3),
      finishTime: day(3),
      exportTime: day(4),
    });
    await createInterview('a', { startTime: day(5), finishTime: day(5) });
    await createInterview('b', { startTime: day(6) });

    const summary = await getProtocolSummary('a');
    expect(summary?.versions).toMatchObject([
      {
        versionNumber: 2,
        isLive: true,
        interviews: { total: 1, completed: 0, inProgress: 1, notExported: 1 },
      },
      {
        versionNumber: 1,
        isLive: false,
        interviews: { total: 2, completed: 2, inProgress: 0, notExported: 1 },
      },
    ]);
    expect(summary?.interviews).toEqual({
      total: 3,
      completed: 2,
      inProgress: 1,
      notExported: 2,
    });
    expect(summary?.lastInterviewAt).toBe(day(6).toISOString());
  });

  it('has the numbers of its own versions only, and reads no stage or interview', async () => {
    await createVersion('a', { stages: [{ id: '1' }] });
    await createVersion('other', { stages: [{ id: '1' }, { id: '2' }] });
    await createInterview('other', { startTime: day(9) });
    const read = vi.spyOn(prisma.protocol, 'findMany');

    expect(await getProtocolSummary('a')).toMatchObject({
      live: { stageCount: 1 },
      interviews: { total: 0, completed: 0, inProgress: 0, notExported: 0 },
      lastInterviewAt: null,
    });
    const select = read.mock.calls[0]?.[0]?.select;
    expect(select).toMatchObject({ id: true });
    expect(select).not.toHaveProperty('stages');
    expect(select).not.toHaveProperty('interviews');
    read.mockRestore();
  });

  it('says who edited the draft last and who is editing it', async () => {
    const user = await prisma.user.create({ data: { username: 'Ana Ruiz' } });
    await createVersion('a', { versionNumber: 1 });
    await prisma.protocolDraft.create({
      data: {
        lineageId: 'a',
        sections: {},
        baseVersionId: 'a',
        sequence: 7,
        cleanSequence: 4,
        updatedAt: day(8),
        events: {
          create: {
            sequence: 7,
            operation: 'SubmitSection',
            requestId: 'request',
            changes: [],
            result: {},
            authorName: 'Ben Okafor',
          },
        },
        lease: {
          create: {
            userId: user.id,
            username: 'Ana Ruiz',
            tabId: 'tab',
            expiresAt: new Date(Date.now() + 60_000),
            lastActivityAt: new Date(),
          },
        },
      },
    });

    const summary = await getProtocolSummary('a');
    expect(summary?.draft).toEqual({
      basedOnVersion: 1,
      sequence: 7,
      changedSincePublish: 3,
      lastEditedAt: day(8).toISOString(),
      lastEditedBy: 'Ben Okafor',
      editor: { userId: user.id, username: 'Ana Ruiz' },
    });

    await prisma.protocolEditLease.update({
      where: { lineageId: 'a' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await getProtocolSummary('a'))?.draft?.editor).toBeNull();
  });

  describe('with a draft that nobody has changed', () => {
    const createVersions = async (schemaVersion = 9) => {
      await createVersion('a', {
        versionNumber: 1,
        schemaVersion,
        liveSince: day(1),
      });
      await createVersion('b', {
        lineageId: 'a',
        versionNumber: 2,
        schemaVersion,
        liveSince: day(2),
        publishedAt: day(2),
      });
    };
    const createUnchanged = async (baseVersionId: string | null) => {
      const user = await prisma.user.create({ data: { username: 'Ana Ruiz' } });
      await prisma.protocolDraft.create({
        data: {
          lineageId: 'a',
          sections: {},
          baseVersionId,
          sequence: 5,
          cleanSequence: 5,
          updatedAt: day(9),
          lease: {
            create: {
              userId: user.id,
              username: 'Ana Ruiz',
              tabId: 'tab',
              expiresAt: new Date(Date.now() + 60_000),
              lastActivityAt: new Date(),
            },
          },
        },
      });
    };

    it.each([
      ['the live version', 'b'],
      ['an earlier version', 'a'],
    ])(
      'shows neither the draft from %s nor who has it open',
      async (_, base) => {
        await createVersions();
        await createUnchanged(base);
        expect((await getProtocolSummary('a'))?.draft).toBeNull();
        expect(await listProtocols()).toMatchObject([
          { draft: null, lastEditedAt: day(2).toISOString() },
        ]);
      },
    );

    it('gives it to the page of the draft itself', async () => {
      await createVersions();
      await createUnchanged('b');
      const summary = await getProtocolSummary('a', {
        withUnchangedDraft: true,
      });
      expect(summary?.draft).toMatchObject({
        basedOnVersion: 2,
        changedSincePublish: 0,
        editor: { username: 'Ana Ruiz' },
      });
    });

    it.each(['a', 'b'])('shows it once there is a change', async (base) => {
      await createVersions();
      await createUnchanged(base);
      await prisma.protocolDraft.update({
        where: { lineageId: 'a' },
        data: { sequence: 6 },
      });
      expect(await listProtocols()).toMatchObject([
        { draft: { changedSincePublish: 1 } },
      ]);
    });

    it('does not show one from a later version, when an earlier one is live', async () => {
      await createVersions();
      await createUnchanged('b');
      await prisma.protocol.update({
        where: { id: 'a' },
        data: { liveSince: day(3) },
      });
      expect((await getProtocolSummary('a'))?.draft).toBeNull();
    });

    it('shows one that is an upgrade to the current schema', async () => {
      await createVersions(8);
      await createUnchanged('b');
      expect((await getProtocolSummary('a'))?.draft).toMatchObject({
        changedSincePublish: 1,
      });
    });
  });

  it('has no draft when only the empty row of one is left', async () => {
    await createVersion('a');
    await prisma.protocolDraft.create({ data: { lineageId: 'a' } });
    expect((await getProtocolSummary('a'))?.draft).toBeNull();
  });

  it('reads a protocol that was never published', async () => {
    await prisma.protocolDraft.create({
      data: { lineageId: 'new', name: 'New study', sections: {} },
    });
    expect(await getProtocolSummary('new')).toMatchObject({
      lineageId: 'new',
      name: 'New study',
      live: null,
      versionCount: 0,
      versions: [],
      draft: { basedOnVersion: null, lastEditedBy: null },
    });
  });
});

describe('listProtocols', () => {
  it('is empty before there is a protocol', async () => {
    expect(await listProtocols()).toEqual([]);
  });

  it('has one entry for each protocol, the last edited first', async () => {
    await createVersion('a', { liveSince: day(1), stages: [{}, {}] });
    await createVersion('b', {
      lineageId: 'a',
      versionNumber: 2,
      ownName: 'Study two',
      liveSince: day(2),
      publishedAt: day(2),
      stages: [{}],
    });
    await createVersion('older', { ownName: 'Older', importedAt: day(1) });
    await createInterview('a', { startTime: day(3), finishTime: day(3) });
    await createInterview('b', { startTime: day(4) });
    await prisma.protocolDraft.createMany({
      data: [
        {
          lineageId: 'new',
          name: 'New study',
          sections: {},
          updatedAt: day(9),
        },
        // Left from a draft that was discarded.
        { lineageId: 'older', updatedAt: day(10) },
      ],
    });

    const protocols = await listProtocols();

    expect(protocols).toMatchObject([
      {
        lineageId: 'new',
        name: 'New study',
        live: null,
        versionCount: 0,
        draft: { basedOnVersion: null },
        lastEditedAt: day(9).toISOString(),
      },
      {
        lineageId: 'a',
        name: 'Study two',
        live: { rowId: 'b', versionNumber: 2, stageCount: 1 },
        versionCount: 2,
        draft: null,
        interviews: { total: 2, completed: 1, inProgress: 1, notExported: 2 },
        lastInterviewAt: day(4).toISOString(),
        lastEditedAt: day(2).toISOString(),
      },
      {
        lineageId: 'older',
        draft: null,
        interviews: { total: 0 },
        lastEditedAt: day(1).toISOString(),
      },
    ]);
    // The list needs only the live version, and its page is sent to a browser.
    for (const protocol of protocols) {
      expect(protocol).not.toHaveProperty('versions');
    }
  });

  it('gives each protocol its own draft and editor', async () => {
    const user = await prisma.user.create({ data: { username: 'Ana Ruiz' } });
    for (const lineageId of ['a', 'b']) {
      await createVersion(lineageId);
      await prisma.protocolDraft.create({
        data: { lineageId, sections: {}, sequence: 1, updatedAt: day(8) },
      });
    }
    await prisma.protocolEditLease.create({
      data: {
        lineageId: 'b',
        userId: user.id,
        username: 'Ana Ruiz',
        tabId: 'tab',
        expiresAt: new Date(Date.now() + 60_000),
        lastActivityAt: new Date(),
      },
    });

    const editors = new Map(
      (await listProtocols()).map(({ lineageId, draft }) => [
        lineageId,
        draft?.editor,
      ]),
    );

    expect(editors).toEqual(
      new Map([
        ['a', null],
        ['b', { userId: user.id, username: 'Ana Ruiz' }],
      ]),
    );
  });
});
