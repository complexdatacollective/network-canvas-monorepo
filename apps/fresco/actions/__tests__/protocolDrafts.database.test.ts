import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  discardProtocolDraft,
  editProtocolFromVersion,
} from '~/actions/protocolDrafts';
import { publishProtocol } from '~/actions/protocolVersions';
import { addEvent } from '~/lib/activityFeed';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { readDraft, store, writeOnce } from '~/lib/protocol-draft/draftStore';
import { acquireLease, readLease } from '~/lib/protocol-draft/lease';
import {
  createProtocol,
  writesToReplace,
} from '~/lib/protocol-draft/openDraft';

const { requireApiAuth } = vi.hoisted(() => ({ requireApiAuth: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('~/lib/auth/guards', () => ({ requireApiAuth }));
vi.mock('~/i18n/server', async () => {
  const { createAppIntl } = await import('@codaco/app-i18n/messages');
  return { getServerIntl: async () => createAppIntl({ locale: 'en' }) };
});
vi.mock('~/lib/activityFeed', () => ({ addEvent: vi.fn() }));
vi.mock('~/lib/storage/readStoredFile', () => ({
  readStoredFile: () => Promise.reject(new Error('No connection')),
}));
vi.mock('~/lib/cache', () => ({ safeUpdateTag: vi.fn() }));
vi.mock('~/lib/storage/unreferencedFiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/lib/storage/unreferencedFiles')>()),
  sweepAfterResponse: vi.fn(),
}));

const ada = { userId: 'ada', username: 'ada', tabId: 'ada-tab' };
const ben = { userId: 'ben', username: 'ben', tabId: 'ben-tab' };

const named = (name: string) => createEmptyProtocol({ name });

const leaseOf = async (lineageId: string, person = ada) => {
  const lease = await acquireLease(lineageId, person, { takeOver: false });
  if (lease.status !== 'acquired') throw new Error(lease.status);
  return lease.editor;
};

/** Gives the protocol of the draft another name, which is one change. */
const rename = async (lineageId: string, name: string) => {
  const editor = await leaseOf(lineageId);
  const request = { lineageId, editor, requestId: `rename to ${name}` };
  await writeOnce(request, 'replace', (tx, draft) =>
    store(tx, draft, request, {
      operation: 'replace',
      writes: writesToReplace(draft, named(name)),
      resultWith: {},
    }),
  );
};

const publish = async (lineageId: string) => {
  const { fence, tabId } = await leaseOf(lineageId);
  const draft = await readDraft(lineageId);
  const outcome = await publishProtocol({
    lineageId,
    tabId,
    fence,
    requestId: `publish ${String(draft?.sequence)}`,
    reviewedSequence: draft?.sequence ?? 0n,
  });
  if (outcome.status !== 'published') throw new Error(outcome.status);
  return outcome.versionId;
};

/** Version 1 is “First” and version 2, which is live, is “Second”. */
const createStudy = async () => {
  const { lineageId } = await createProtocol({ document: named('First') });
  await publish(lineageId);
  await rename(lineageId, 'Second');
  await publish(lineageId);
  vi.mocked(addEvent).mockClear();
  return lineageId;
};

const draftOf = async (lineageId: string) => {
  const draft = await readDraft(lineageId);
  if (!draft) throw new Error('There is no draft');
  const { name, sequence, cleanSequence, baseVersionId } = draft;
  return { name, isChanged: sequence > cleanSequence, baseVersionId };
};

beforeEach(async () => {
  vi.clearAllMocks();
  requireApiAuth.mockResolvedValue({ user: ada });
  await prisma.protocolDraft.deleteMany();
  await prisma.protocol.deleteMany();
  await prisma.asset.deleteMany();
  await prisma.user.deleteMany();
  await prisma.user.createMany({
    data: [ada, ben].map(({ userId, username }) => ({ id: userId, username })),
  });
});

describe('editing from a version', () => {
  const edit = (lineageId: string, replaceChanges = false) =>
    editProtocolFromVersion({
      lineageId,
      versionId: lineageId,
      tabId: ada.tabId,
      requestId: 'edit',
      replaceChanges,
    });

  it('makes an unchanged draft equal to the version', async () => {
    const lineageId = await createStudy();
    expect(await edit(lineageId)).toEqual({ status: 'open' });
    expect(await draftOf(lineageId)).toEqual({
      name: 'First',
      isChanged: false,
      baseVersionId: lineageId,
    });
    expect((await readLease(lineageId, ada)).holder).toMatchObject({
      sameTab: true,
    });
    expect(addEvent).not.toHaveBeenCalled();
  });

  it('asks before it replaces a changed draft, and does not take the lease yet', async () => {
    const lineageId = await createStudy();
    await rename(lineageId, 'Third');
    await prisma.protocolEditLease.deleteMany();
    expect(await edit(lineageId)).toEqual({ status: 'hasChanges' });
    expect(await draftOf(lineageId)).toMatchObject({
      name: 'Third',
      isChanged: true,
    });
    expect((await readLease(lineageId, ben)).holder).toBeNull();
  });

  it('keeps a changed draft as a protocol of its own', async () => {
    const lineageId = await createStudy();
    await rename(lineageId, 'Third');
    expect(await edit(lineageId, true)).toEqual({ status: 'open' });
    expect(await draftOf(lineageId)).toMatchObject({
      name: 'First',
      isChanged: false,
    });
    const copies = await prisma.protocolDraft.findMany({
      where: { lineageId: { not: lineageId } },
      select: { name: true },
    });
    expect(copies).toEqual([{ name: 'Third (saved copy)' }]);
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Created',
      expect.any(String),
      {
        kind: 'protocolCreated',
        values: { username: 'ada', protocol: 'Third (saved copy)' },
      },
    );
  });

  it('starts a draft from the version when there is none', async () => {
    const lineageId = await createStudy();
    await prisma.protocolDraft.deleteMany();
    expect(await edit(lineageId)).toEqual({ status: 'open' });
    expect(await draftOf(lineageId)).toMatchObject({ name: 'First' });
  });

  describe('without the names of its resources', () => {
    const loseNames = (lineageId: string, originalFileKey: string | null) =>
      prisma.protocol.update({
        where: { id: lineageId },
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

    it.each(['an existing draft', 'no draft'])(
      'says once that they are lost, with %s',
      async (state) => {
        const lineageId = await createStudy();
        await loseNames(lineageId, null);
        if (state === 'no draft') await prisma.protocolDraft.deleteMany();
        expect(await edit(lineageId)).toEqual({
          status: 'open',
          namesLost: true,
        });
        expect(
          await editProtocolFromVersion({
            lineageId,
            versionId: lineageId,
            tabId: ada.tabId,
            requestId: 'edit again',
            replaceChanges: false,
          }),
        ).toEqual({ status: 'open' });
      },
    );

    it('leaves the draft while the original file cannot be read', async () => {
      const lineageId = await createStudy();
      await loseNames(lineageId, 'original');
      expect(await edit(lineageId, true)).toEqual({ status: 'unavailable' });
      expect((await draftOf(lineageId)).name).toBe('Second');
    });
  });

  it('changes nothing while another person edits', async () => {
    const lineageId = await createStudy();
    await prisma.protocolEditLease.deleteMany();
    await leaseOf(lineageId, ben);
    expect(await edit(lineageId, true)).toEqual({
      status: 'held',
      username: 'ben',
      isYou: false,
    });
    expect((await draftOf(lineageId)).name).toBe('Second');
  });

  it('refuses a version of another protocol and one of an older schema', async () => {
    const lineageId = await createStudy();
    const other = await createStudy();
    expect(
      await editProtocolFromVersion({
        lineageId,
        versionId: other,
        tabId: ada.tabId,
        requestId: 'edit',
        replaceChanges: true,
      }),
    ).toEqual({ status: 'unavailable' });
    await prisma.protocol.update({
      where: { id: lineageId },
      data: { schemaVersion: 8 },
    });
    expect(await edit(lineageId, true)).toEqual({ status: 'unavailable' });
    expect((await draftOf(lineageId)).name).toBe('Second');
  });
});

describe('discarding a draft', () => {
  const discard = async (lineageId: string) => {
    const { tabId, fence } = await leaseOf(lineageId);
    return discardProtocolDraft({
      lineageId,
      tabId,
      fence,
      requestId: 'discard',
    });
  };

  it('removes the changes and records it once', async () => {
    const lineageId = await createStudy();
    await rename(lineageId, 'Third');
    expect(await discard(lineageId)).toEqual({ status: 'discarded' });
    expect(await discard(lineageId)).toEqual({ status: 'discarded' });
    expect(await draftOf(lineageId)).toMatchObject({
      name: 'Second',
      isChanged: false,
    });
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Draft Discarded',
      expect.any(String),
      expect.objectContaining({ kind: 'protocolDraftDiscarded' }),
    );
  });

  it('deletes a protocol that has no version', async () => {
    const { lineageId } = await createProtocol({ document: named('Study') });
    expect(await discard(lineageId)).toEqual({ status: 'deleted' });
    expect(await readDraft(lineageId)).toBeNull();
    expect(addEvent).toHaveBeenCalledExactlyOnceWith(
      'Protocol Uninstalled',
      expect.any(String),
      {
        kind: 'protocolUninstalled',
        values: { username: 'ada', protocol: 'Study' },
      },
    );
  });

  it('is refused for a person who does not have the lease', async () => {
    const lineageId = await createStudy();
    await rename(lineageId, 'Third');
    expect(
      await discardProtocolDraft({
        lineageId,
        tabId: 'another',
        fence: 99n,
        requestId: 'discard',
      }),
    ).toEqual({ status: 'leaseLost' });
    expect((await draftOf(lineageId)).name).toBe('Third');
    expect(addEvent).not.toHaveBeenCalled();
  });
});

it('refuses a visitor who is not signed in', async () => {
  const lineageId = await createStudy();
  await rename(lineageId, 'Third');
  const { tabId, fence } = await leaseOf(lineageId);
  requireApiAuth.mockRejectedValue(new Error('Unauthorized'));
  const request = { lineageId, tabId, requestId: 'request' };

  await expect(discardProtocolDraft({ ...request, fence })).rejects.toThrow(
    'Unauthorized',
  );
  await expect(
    editProtocolFromVersion({
      ...request,
      versionId: lineageId,
      replaceChanges: true,
    }),
  ).rejects.toThrow('Unauthorized');

  expect((await draftOf(lineageId)).name).toBe('Third');
  expect(await prisma.protocolDraft.count()).toBe(1);
});
