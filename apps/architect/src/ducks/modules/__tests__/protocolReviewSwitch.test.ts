// fake-indexeddb must be installed before Dexie opens a database.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  Finding,
  ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import {
  makeFinding,
  makeProtocol,
  op,
  WELCOME_STAGE_ID,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import type { ReviewOutcome } from '@codaco/protocol-builder/review/reviewServices';
import { setProtocolLockState } from '~/ducks/modules/app';
import {
  readReviewRecord,
  writeReviewRecord,
} from '~/protocolReview/reviewStore';

/**
 * Rule G: a review thunk never acts for a protocol that is no longer the
 * active one, and never mixes two protocols' data. Each test holds one of the
 * thunk's awaits open, switches protocols, then lets it finish.
 */
import {
  fixesChecked,
  makeReviewStore,
  openProtocol,
  sessionOf,
  stateOf,
  stopReview,
  type ReviewStore,
  switchToProtocol,
} from './protocolReviewStore';

vi.mock('~/analytics', () => ({
  posthog: { capture: vi.fn() },
  sendFeedbackEvent: vi.fn(async () => {}),
}));

const client = vi.hoisted(() => ({ requestReview: vi.fn() }));
vi.mock('~/protocolReview/reviewClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/protocolReview/reviewClient')>()),
  requestReview: client.requestReview,
}));

/** Awaits the test holds open: while `hold` is set, each call waits for release. */
const gates = vi.hoisted(() => {
  const make = () => ({ hold: false, waiting: [] as (() => void)[] });
  return { reads: make(), edits: make(), writes: make() };
});

const passGate = async (gate: { hold: boolean; waiting: (() => void)[] }) => {
  if (!gate.hold) return;
  await new Promise<void>((resolve) => {
    gate.waiting.push(resolve);
  });
};

const release = (gate: { hold: boolean; waiting: (() => void)[] }) => {
  gate.hold = false;
  for (const resume of gate.waiting.splice(0)) resume();
};

vi.mock('~/protocolReview/reviewStore', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('~/protocolReview/reviewStore')>();
  return {
    ...actual,
    readReviewRecord: async (protocolId: string) => {
      await passGate(gates.reads);
      return actual.readReviewRecord(protocolId);
    },
    writeReviewRecord: async (
      ...args: Parameters<typeof actual.writeReviewRecord>
    ) => {
      await passGate(gates.writes);
      return actual.writeReviewRecord(...args);
    },
  };
});

vi.mock(
  '@codaco/protocol-builder-core/review/protocolFix',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('@codaco/protocol-builder-core/review/protocolFix')
      >();
    return {
      ...actual,
      editProtocol: async (
        ...args: Parameters<typeof actual.editProtocol>
      ): ReturnType<typeof actual.editProtocol> => {
        await passGate(gates.edits);
        return actual.editProtocol(...args);
      },
    };
  },
);

const TITLE: Finding = makeFinding('title', [
  op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Welcome to our study'),
]);

const RESULT: ReviewResult = {
  reviewId: '0b8f4c1e-9d0a-4a3e-8f8f-1f2e3d4c5b6a',
  findings: [TITLE],
  quota: { limit: 5, remaining: 4, resetsAt: '2099-01-01T00:00:00.000Z' },
};

const reviewed = async (target: ReviewStore) => {
  const id = await openProtocol(target);
  client.requestReview.mockResolvedValueOnce({
    kind: 'result',
    result: RESULT,
  } satisfies ReviewOutcome);
  await sessionOf(target).start();
  await fixesChecked(target);
  return id;
};

/** Protocol B: another protocol with its own study details. */
const otherProtocol = () => makeProtocol({ name: 'Another study' });

const protocolOf = (target: ReviewStore) =>
  target.getState().activeProtocol.present;

let store: ReviewStore;

beforeEach(() => {
  store = makeReviewStore();
  gates.reads.hold = false;
  gates.edits.hold = false;
  gates.writes.hold = false;
  client.requestReview.mockReset();
});

afterEach(() => {
  release(gates.reads);
  release(gates.edits);
  release(gates.writes);
  stopReview(store);
});

describe('rule G', () => {
  it('a review still saving cannot end the run of the protocol opened after it', async () => {
    await openProtocol(store);
    client.requestReview.mockResolvedValueOnce({
      kind: 'result',
      result: RESULT,
    } satisfies ReviewOutcome);
    gates.writes.hold = true;
    // A's answer has arrived and only its save is outstanding.
    const first = sessionOf(store).start();
    await vi.waitFor(() =>
      expect(gates.writes.waiting.length).toBeGreaterThan(0),
    );
    const savingA = gates.writes.waiting.splice(0);
    gates.writes.hold = false;

    await openProtocol(store, otherProtocol());
    const { promise: answerB, resolve: answerBWith } =
      Promise.withResolvers<ReviewOutcome>();
    client.requestReview.mockReturnValueOnce(answerB);
    const second = sessionOf(store).start();
    await vi.waitFor(() => expect(stateOf(store).run.status).toBe('running'));

    for (const resume of savingA) resume();
    await first;
    // B's review is still in flight, so its run must still say so.
    expect(stateOf(store).run.status).toBe('running');

    answerBWith({ kind: 'aborted' });
    await second;
  });

  it('a start sends nothing when the protocol changes while its record is read', async () => {
    gates.reads.hold = true;
    const a = switchToProtocol(store, makeProtocol());
    // The record of A has not been read yet, so the start waits for it.
    const run = sessionOf(store).start();
    await vi.waitFor(() =>
      expect(gates.reads.waiting.length).toBeGreaterThan(0),
    );
    const b = switchToProtocol(store, otherProtocol());
    release(gates.reads);

    expect(await run).toEqual({ status: 'cancelled' });
    expect(client.requestReview).not.toHaveBeenCalled();
    expect((await readReviewRecord(a)).review).toBeNull();
    expect((await readReviewRecord(b)).review).toBeNull();
  });

  it('a sharing choice saves nothing when the protocol changes while its record is read', async () => {
    gates.reads.hold = true;
    const a = switchToProtocol(store, makeProtocol());
    const choice = sessionOf(store).setShareReviews(true);
    await vi.waitFor(() =>
      expect(gates.reads.waiting.length).toBeGreaterThan(0),
    );
    const b = switchToProtocol(store, otherProtocol());
    release(gates.reads);
    await choice;

    expect((await readReviewRecord(a)).shareReviews).toBeNull();
    expect((await readReviewRecord(b)).shareReviews).toBeNull();
    expect(stateOf(store).shareReviews).toBeNull();
  });

  it('a fix changes nothing when the protocol changes while the fix is checked', async () => {
    const a = await reviewed(store);
    gates.edits.hold = true;
    const decision = sessionOf(store).decide('title', 'fix');
    await vi.waitFor(() =>
      expect(gates.edits.waiting.length).toBeGreaterThan(0),
    );
    switchToProtocol(store, otherProtocol());
    // What the store holds for the other protocol: opening one drops the
    // wording Network Canvas supplies, so it is not the object passed in.
    const other = protocolOf(store);
    release(gates.edits);

    expect(await decision).toEqual({ ok: false, reason: 'no_review' });
    expect(protocolOf(store)).toBe(other);
    expect((await readReviewRecord(a)).review?.findings[0]?.decision).toBe(
      'undecided',
    );
  });

  it('an undo changes nothing when the protocol changes while the undo is checked', async () => {
    const a = await reviewed(store);
    expect(await sessionOf(store).decide('title', 'fix')).toEqual({
      ok: true,
    });
    gates.edits.hold = true;
    const undo = sessionOf(store).undoFix('title');
    await vi.waitFor(() =>
      expect(gates.edits.waiting.length).toBeGreaterThan(0),
    );
    switchToProtocol(store, otherProtocol());
    // What the store holds for the other protocol: opening one drops the
    // wording Network Canvas supplies, so it is not the object passed in.
    const other = protocolOf(store);
    release(gates.edits);

    expect(await undo).toEqual({ ok: false, reason: 'no_review' });
    expect(protocolOf(store)).toBe(other);
    expect((await readReviewRecord(a)).review?.findings[0]?.decision).toBe(
      'fix',
    );
  });

  it('shows no record of a protocol that is no longer open', async () => {
    const a = await openProtocol(store);
    await sessionOf(store).setShareReviews(true);
    await openProtocol(store, otherProtocol());

    gates.reads.hold = true;
    switchToProtocol(store, makeProtocol(), a);
    await vi.waitFor(() =>
      expect(gates.reads.waiting.length).toBeGreaterThan(0),
    );
    const readingA = gates.reads.waiting.splice(0);
    gates.reads.hold = false;
    await openProtocol(store, otherProtocol());
    for (const resume of readingA) resume();
    expect((await readReviewRecord(a)).shareReviews).toBe(true);
    expect(stateOf(store).shareReviews).toBeNull();
  });
});

/**
 * Only the tab that owns a protocol's saved copy starts a review of it or
 * saves anything about its review, and a tab that becomes the owner reads
 * what the previous owner saved.
 */
describe('tab ownership', () => {
  it('a tab that becomes the owner reads the sharing choice the other tab saved', async () => {
    const a = await openProtocol(store);
    await sessionOf(store).setShareReviews(true);
    expect(stateOf(store).shareReviews).toBe(true);

    store.dispatch(setProtocolLockState('open-elsewhere'));
    // The owning tab opts out, then closes.
    await writeReviewRecord({
      ...(await readReviewRecord(a)),
      shareReviews: false,
    });
    store.dispatch(setProtocolLockState('owned'));

    await vi.waitFor(() => expect(stateOf(store).shareReviews).toBe(false));
  });

  it('a tab that does not own the protocol starts no review and saves no choice', async () => {
    const a = await openProtocol(store);
    store.dispatch(setProtocolLockState('open-elsewhere'));

    expect(await sessionOf(store).start()).toEqual({
      status: 'notEditing',
    });
    expect(client.requestReview).not.toHaveBeenCalled();
    await sessionOf(store).setShareReviews(true);
    expect((await readReviewRecord(a)).shareReviews).toBeNull();

    // The control: the same protocol, owned, does send its review.
    store.dispatch(setProtocolLockState('owned'));
    client.requestReview.mockResolvedValueOnce({
      kind: 'result',
      result: RESULT,
    } satisfies ReviewOutcome);
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
    expect(client.requestReview).toHaveBeenCalledTimes(1);
  });

  it('a review whose answer arrives after another tab took the protocol is not reported as completed', async () => {
    const a = await openProtocol(store);
    const { promise: answer, resolve: answerWith } =
      Promise.withResolvers<ReviewOutcome>();
    client.requestReview.mockReturnValueOnce(answer);
    const run = sessionOf(store).start();
    await vi.waitFor(() => expect(stateOf(store).run.status).toBe('running'));

    store.dispatch(setProtocolLockState('open-elsewhere'));
    answerWith({ kind: 'result', result: RESULT });

    // Nothing could be saved from here, so nothing completed.
    expect(await run).toEqual({ status: 'notEditing' });
    expect(stateOf(store).run.status).toBe('idle');
    expect(stateOf(store).summary).toBeNull();
    expect((await readReviewRecord(a)).review).toBeNull();
  });

  it('a review asked for one protocol does not start for the one opened since', async () => {
    await openProtocol(store);
    const askedFor = sessionOf(store);
    await openProtocol(store, otherProtocol());

    expect(await askedFor.start()).toEqual({ status: 'cancelled' });
    expect(client.requestReview).not.toHaveBeenCalled();

    // The control: asked for the protocol that is open, it is sent.
    client.requestReview.mockResolvedValueOnce({
      kind: 'result',
      result: RESULT,
    } satisfies ReviewOutcome);
    expect(await sessionOf(store).start()).toMatchObject({
      status: 'completed',
    });
  });
});
