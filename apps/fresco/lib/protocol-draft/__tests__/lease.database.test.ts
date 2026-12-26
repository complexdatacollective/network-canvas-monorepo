import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { prisma } from '~/lib/db';
import { withLineageLock } from '~/lib/protocol/lineageLock';

import {
  acquireLease,
  answerLeaseRequest,
  checkLease,
  IDLE_MS,
  LEASE_MS,
  readLease,
  releaseLease,
  renewLease,
  requestLease,
} from '../lease';
import type { Editor, Person } from '../types';
import { readUndoFrom } from '../undoHistory';
import {
  ada,
  ben,
  clearDrafts,
  createDraft,
  expireLease,
  makeIdle,
  wait,
} from './draftFixture';

vi.mock('server-only', () => ({}));

const LINEAGE = 'study';
const adaElsewhere: Person = { ...ada, tabId: 'ada-2' };
const SECOND = 1000;

const take = async (person: Person, takeOver = false) => {
  const outcome = await acquireLease(LINEAGE, person, { takeOver });
  if (outcome.status !== 'acquired') throw new Error(outcome.status);
  return outcome;
};

/** Asks for the lease, and gives the request as the editor sees it. */
const ask = async (person: Person) => {
  const { request } = await requestLease(LINEAGE, person);
  if (!request) throw new Error('There is no request');
  return request;
};

const check = (editor: Editor) =>
  withLineageLock(LINEAGE, (tx) => checkLease(tx, LINEAGE, editor));

const setSequence = (sequence: bigint) =>
  prisma.protocolDraft.update({
    where: { lineageId: LINEAGE },
    data: { sequence },
  });

beforeEach(async () => {
  await clearDrafts();
  await createDraft(LINEAGE);
});

describe('acquireLease', () => {
  it('gives no lease of a draft that was discarded', async () => {
    await prisma.$executeRaw`UPDATE "ProtocolDraft" SET sections = NULL`;
    expect(await acquireLease(LINEAGE, ada, { takeOver: false })).toEqual({
      status: 'noDraft',
    });
    expect(await prisma.protocolEditLease.count()).toBe(0);
  });

  it('has one winner in each of 20 races for an expired lease', async () => {
    let { fence } = (await take(ada)).editor;
    for (let race = 0; race < 20; race += 1) {
      await expireLease(LINEAGE);
      const outcomes = await Promise.all(
        [ada, ben].map((person) =>
          acquireLease(LINEAGE, person, { takeOver: false }),
        ),
      );
      const won = outcomes.flatMap((outcome) =>
        outcome.status === 'acquired' ? [outcome.editor.fence] : [],
      );
      expect(won).toEqual([fence + 1n]);
      fence += 1n;
    }
  });

  it('lasts for two minutes, also when the server is not in UTC', async () => {
    await take(ada);
    const [server] = await prisma.$queryRaw<{ zone: string }[]>`
      SELECT current_setting('timezone') AS zone`;
    expect(server?.zone).toBe('Africa/Johannesburg');

    const { expiresAt } = await prisma.protocolEditLease.findUniqueOrThrow({
      where: { lineageId: LINEAGE },
    });
    expect(Math.abs(expiresAt.getTime() - Date.now() - LEASE_MS)).toBeLessThan(
      5 * SECOND,
    );
    const { expiresInMs, idleMs } = await readLease(LINEAGE, ada);
    expect(expiresInMs).toBeGreaterThan(LEASE_MS - 5 * SECOND);
    expect(expiresInMs).toBeLessThanOrEqual(LEASE_MS);
    expect(idleMs).toBeGreaterThanOrEqual(0);
    expect(idleMs).toBeLessThan(5 * SECOND);
  });

  it('gives the same tab the same lease and the same undo history again', async () => {
    const first = await take(ada);
    await setSequence(3n);
    expect(await take(ada)).toEqual(first);
  });

  it('is a new lease with a new undo history after an expiry', async () => {
    const { editor } = await take(ada);
    await setSequence(3n);
    await expireLease(LINEAGE);

    const again = await take(ada);
    expect(again).toMatchObject({
      editor: { fence: editor.fence + 1n },
      undoFrom: 3n,
    });
    expect(await check(editor)).toBe(false);
  });

  it('is refused while somebody else is active, also as a take-over', async () => {
    await take(ada);
    for (const takeOver of [false, true]) {
      expect(await acquireLease(LINEAGE, ben, { takeOver })).toMatchObject({
        status: 'held',
        lease: {
          holder: { username: 'ada', isYou: false, sameTab: false },
          canStartNow: false,
        },
      });
    }
  });

  it('takes over from a person who has been inactive for 10 minutes', async () => {
    const { editor } = await take(ada);
    await setSequence(3n);

    await makeIdle(LINEAGE, 9);
    expect(await acquireLease(LINEAGE, ben, { takeOver: true })).toMatchObject({
      status: 'held',
    });

    await makeIdle(LINEAGE, 11);
    expect((await readLease(LINEAGE, ben)).canStartNow).toBe(true);
    expect((await readLease(LINEAGE, ben)).idleMs).toBeGreaterThan(IDLE_MS);
    expect(await acquireLease(LINEAGE, ben, { takeOver: false })).toMatchObject(
      { status: 'held' },
    );
    expect(await take(ben, true)).toMatchObject({
      editor: { fence: editor.fence + 1n },
      undoFrom: 3n,
    });
    expect(await check(editor)).toBe(false);
  });

  it('moves to another tab of the same person only as a take-over, with the undo history', async () => {
    const { editor } = await take(ada);
    await setSequence(3n);

    expect(
      await acquireLease(LINEAGE, adaElsewhere, { takeOver: false }),
    ).toMatchObject({
      status: 'held',
      lease: { holder: { isYou: true, sameTab: false }, canStartNow: true },
    });
    expect(await take(adaElsewhere, true)).toMatchObject({
      editor: { fence: editor.fence + 1n, tabId: 'ada-2' },
      undoFrom: 0n,
    });
    expect(await acquireLease(LINEAGE, ada, { takeOver: false })).toMatchObject(
      { status: 'held' },
    );
  });

  it('waits for a write in progress, whose activity then refuses a take-over', async () => {
    const { editor } = await take(ada);
    await makeIdle(LINEAGE, 11);

    let takeOver: ReturnType<typeof acquireLease> | undefined;
    let finished = false;
    await withLineageLock(LINEAGE, async (tx) => {
      takeOver = acquireLease(LINEAGE, ben, { takeOver: true }).finally(() => {
        finished = true;
      });
      await wait(300);
      expect(finished).toBe(false);
      expect(await checkLease(tx, LINEAGE, editor)).toBe(true);
    });
    expect(await takeOver).toMatchObject({ status: 'held' });
  });

  it('is free after the account of the editor was deleted', async () => {
    const { editor } = await take(ada);
    await prisma.user.delete({ where: { id: ada.userId } });

    expect(await readLease(LINEAGE, ben)).toMatchObject({
      holder: null,
      canStartNow: true,
    });
    expect((await take(ben)).editor.fence).toBe(editor.fence + 1n);
  });

  it('is not given for a protocol without a draft', async () => {
    expect(await acquireLease('missing', ada, { takeOver: false })).toEqual({
      status: 'noDraft',
    });
  });
});

describe('checkLease', () => {
  it('refuses another tab, another person and an earlier lease', async () => {
    const { editor } = await take(ada);
    expect(await check({ ...editor, tabId: 'ada-2' })).toBe(false);
    expect(await check({ ...editor, userId: 'ben' })).toBe(false);
    expect(await check({ ...editor, fence: editor.fence - 1n })).toBe(false);
    expect(await check(editor)).toBe(true);
  });
});

describe('renewLease', () => {
  it('extends the lease, and counts as activity only when it says so', async () => {
    const { editor } = await take(ada);
    await makeIdle(LINEAGE, 5);
    await prisma.$executeRaw`
      UPDATE "ProtocolEditLease"
      SET "expiresAt" = "expiresAt" - interval '1 minute'`;

    const quiet = await renewLease(LINEAGE, editor, { active: false });
    expect(quiet.status).toBe('renewed');
    expect(quiet.lease.idleMs).toBeGreaterThanOrEqual(300 * SECOND);
    expect(quiet.lease.expiresInMs).toBeGreaterThan(LEASE_MS - 5 * SECOND);

    const active = await renewLease(LINEAGE, editor, { active: true });
    expect(active.lease.idleMs).toBeLessThan(5 * SECOND);
  });

  it('says which section is open, until it is told otherwise', async () => {
    const { editor } = await take(ada);
    const open = sectionId({ kind: 'stage', stageId: 'first' });
    const renew = async (openSectionId?: typeof open | null) =>
      (await renewLease(LINEAGE, editor, { active: true, openSectionId })).lease
        .openSectionId;

    expect(await renew(open)).toBe(open);
    expect(await renew()).toBe(open);
    expect((await readLease(LINEAGE, ben)).openSectionId).toBe(open);
    expect(await renew(null)).toBeNull();
  });

  it('cannot revive an expired lease', async () => {
    const { editor } = await take(ada);
    await expireLease(LINEAGE);
    expect(await renewLease(LINEAGE, editor, { active: true })).toMatchObject({
      status: 'leaseLost',
      lease: { holder: null },
    });
    expect((await readLease(LINEAGE, ada)).holder).toBeNull();
  });
});

describe('releaseLease', () => {
  it('frees the lease, whose number is not used again', async () => {
    const { editor } = await take(ada);
    await releaseLease(LINEAGE, editor);
    expect((await readLease(LINEAGE, ben)).holder).toBeNull();
    expect((await take(ben)).editor.fence).toBe(editor.fence + 1n);
  });

  it('does nothing for somebody who no longer has it', async () => {
    const { editor } = await take(ada);
    await expireLease(LINEAGE);
    await take(ben);
    await releaseLease(LINEAGE, editor);
    expect((await readLease(LINEAGE, ben)).holder).toMatchObject({
      isYou: true,
    });
  });
});

describe('readLease', () => {
  it('says who edits and when the draft was last saved', async () => {
    await take(ada);
    expect(await readLease(LINEAGE, ben)).toMatchObject({
      holder: { userId: 'ada', username: 'ada' },
      savedAt: new Date('2026-01-01'),
    });
  });
});

describe('a request for the lease', () => {
  it('is seen by both people, and as declined after "keep"', async () => {
    const { editor } = await take(ada);
    expect((await requestLease(LINEAGE, ben)).request).toEqual({
      userId: 'ben',
      username: 'ben',
      isYou: true,
      state: 'waiting',
      requestedAt: expect.any(Date),
    });
    expect((await readLease(LINEAGE, ada)).request).toEqual({
      userId: 'ben',
      username: 'ben',
      isYou: false,
      state: 'waiting',
      requestedAt: expect.any(Date),
    });

    expect(
      await answerLeaseRequest(LINEAGE, editor, await ask(ben), 'keep'),
    ).toMatchObject({
      status: 'answered',
      lease: { holder: { isYou: true }, request: { state: 'kept' } },
    });
    expect((await readLease(LINEAGE, ben)).request?.state).toBe('kept');
    expect((await requestLease(LINEAGE, ben)).request?.state).toBe('waiting');
  });

  it('gives the lease to the tab that asked, with a new undo history', async () => {
    const { editor } = await take(ada);
    await setSequence(3n);
    const request = await ask(ben);

    expect(
      await answerLeaseRequest(LINEAGE, editor, request, 'handOver'),
    ).toMatchObject({
      status: 'answered',
      lease: { holder: { username: 'ben', isYou: false }, request: null },
    });
    expect(await check(editor)).toBe(false);
    expect(await readUndoFrom(LINEAGE, { ...ben, tabId: 'ben-2' })).toBeNull();
    expect(await take(ben)).toEqual({
      status: 'acquired',
      editor: { ...ben, fence: editor.fence + 1n },
      undoFrom: 3n,
    });
  });

  it('gives the lease to another tab of the same person with the undo history', async () => {
    const { editor } = await take(ada);
    await setSequence(3n);
    const request = await ask(adaElsewhere);

    expect(
      await answerLeaseRequest(LINEAGE, editor, request, 'handOver'),
    ).toMatchObject({
      status: 'answered',
      lease: { holder: { isYou: true, sameTab: false }, request: null },
    });
    expect(await check(editor)).toBe(false);
    expect(await take(adaElsewhere)).toEqual({
      status: 'acquired',
      editor: { ...adaElsewhere, fence: editor.fence + 1n },
      undoFrom: 0n,
    });
  });

  it('survives a reload of the page of the editor', async () => {
    await take(ada);
    await requestLease(LINEAGE, ben);
    await take(ada);
    expect((await readLease(LINEAGE, ada)).request).toMatchObject({
      username: 'ben',
      state: 'waiting',
    });
  });

  it('is gone when the lease has gone to somebody else', async () => {
    await take(ada);
    await requestLease(LINEAGE, ben);
    await expireLease(LINEAGE);
    await take({ ...ben, tabId: 'ben-2' });
    expect((await readLease(LINEAGE, ben)).request).toBeNull();
  });

  it('is gone when the tab that asked takes the lease itself', async () => {
    await take(ada);
    await requestLease(LINEAGE, adaElsewhere);
    await take(adaElsewhere, true);
    expect((await readLease(LINEAGE, ada)).request).toBeNull();
  });

  it('is not made while the lease is free', async () => {
    const { editor } = await take(ada);
    await releaseLease(LINEAGE, editor);
    expect(await requestLease(LINEAGE, ben)).toMatchObject({
      holder: null,
      canStartNow: true,
      request: null,
    });
    await take(ada);
    expect((await readLease(LINEAGE, ada)).request).toBeNull();
  });

  it.each(['handOver', 'keep'] as const)(
    'is not answered in place of another that the editor saw: %s',
    async (answer) => {
      const { editor } = await take(ada);
      const seen = await ask(ben);
      const latest = await ask(adaElsewhere);

      expect(
        await answerLeaseRequest(LINEAGE, editor, seen, answer),
      ).toMatchObject({
        status: 'noRequest',
        lease: { holder: { sameTab: true }, request: latest },
      });
      expect(await check(editor)).toBe(true);

      await wait(5);
      await ask(adaElsewhere);
      expect(
        await answerLeaseRequest(LINEAGE, editor, latest, answer),
      ).toMatchObject({
        status: 'noRequest',
        lease: { request: { state: 'waiting' } },
      });
    },
  );

  it('cannot be answered without a request, or without the lease', async () => {
    const { editor } = await take(ada);
    const request = { userId: 'ben', requestedAt: new Date() };
    expect(
      await answerLeaseRequest(LINEAGE, editor, request, 'handOver'),
    ).toMatchObject({
      status: 'noRequest',
      lease: { holder: { isYou: true } },
    });

    const waiting = await ask(ben);
    await expireLease(LINEAGE);
    expect(
      await answerLeaseRequest(LINEAGE, editor, waiting, 'handOver'),
    ).toMatchObject({ status: 'leaseLost', lease: { holder: null } });
  });
});
