import { Effect, Exit, Semaphore } from 'effect';
import { isEqual } from 'es-toolkit';

import type { ProtocolNotFound } from '@codaco/protocol-builder-core/contract/errors';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { createValue } from '@codaco/protocol-builder/host/createValue';

import type { LeaseAnswer } from './frescoRpcGroup';
import type { RemoteConnection } from './remoteConnection';
import type { LeaseRequest, LeaseView } from './viewModels';

const stageIdOf = (openSectionId: string | null) => {
  if (openSectionId === null) return null;
  const ref = parseSectionId(openSectionId);
  return ref.kind === 'stage' ? ref.stageId : null;
};

const viewOf = ({ lease, fence }: LeaseAnswer): LeaseView => {
  const { holder, request } = lease;
  if (holder === null) return { status: 'free' };
  if (fence !== null) {
    return {
      status: 'editing',
      request:
        request?.state === 'waiting'
          ? {
              person: { userId: request.userId, username: request.username },
              requestedAt: request.requestedAt.toISOString(),
            }
          : null,
    };
  }
  return {
    status: 'following',
    editor: { userId: holder.userId, username: holder.username },
    tab: holder.isYou ? 'own-other-tab' : 'other-user',
    openStageId: stageIdOf(lease.openSectionId),
    savedAt: lease.savedAt?.toISOString() ?? null,
    canStartNow: lease.canStartNow,
    requested: request?.isYou === true && request.state === 'waiting',
  };
};

type LeaseClientOptions = Readonly<{
  protocolId: string;
  ask: RemoteConnection['ask'];
  /**
   * Runs with a new lease, before this tab can write with it: another person
   * may have changed what the page has.
   */
  catchUp: Effect.Effect<void>;
  /** Called when this tab had the lease and has given it back. */
  onReleased: () => void;
}>;

const nextMicrotask = Effect.callback<void>((resume) => {
  queueMicrotask(() => resume(Effect.void));
});

/** The right to edit one draft, as this tab has it. */
export function createLeaseClient({
  protocolId,
  ask,
  catchUp,
  onReleased,
}: LeaseClientOptions) {
  const view = createValue<LeaseView>({ status: 'connecting' });
  let fence: bigint | null = null;
  /** Null until the page says whether it edits the draft or only shows it. */
  let wanted: boolean | null = null;
  /** Until the lease is asked for, an answer about who has it is out of date. */
  let isAcquiring = false;
  let hasEnded = false;
  let active = false;
  let openStageId: string | null = null;
  const turn = Semaphore.makeUnsafe(1);

  const statusNow = () => view.readable.getSnapshot().status;

  const accept = Effect.fnUntraced(function* (answer: LeaseAnswer) {
    // Left from before the tab was loaded again. `renew` gives it back.
    if (answer.fence !== null && !wanted && !hasEnded) {
      fence = answer.fence;
      return;
    }
    if (answer.fence !== null && answer.fence !== fence) {
      fence = null;
      yield* catchUp;
    }
    if (hasEnded) return;
    fence = answer.fence;
    if (isAcquiring && fence === null) return;
    const next = viewOf(answer);
    if (!isEqual(next, view.readable.getSnapshot())) view.set(next);
  });

  /** One call at a time, so that an old answer never replaces a new one. */
  const call = (request: Effect.Effect<LeaseAnswer, ProtocolNotFound>) =>
    turn.withPermits(1)(
      Effect.gen(function* () {
        if (hasEnded) return statusNow();
        const before = fence;
        yield* accept(yield* request);
        if (fence !== null && fence !== before && openStageId !== null) {
          yield* Effect.forkDetach(renew, { startImmediately: true });
        }
        return statusNow();
      }),
    );

  const giveBack = Effect.gen(function* () {
    const hadLease = fence !== null;
    const given = yield* Effect.exit(
      call(ask((client) => client('ReleaseLease', { protocolId }))),
    );
    // Without an answer, the lease ends by itself.
    if (Exit.isSuccess(given) && hadLease) onReleased();
  });

  const acquire = (takeOver: boolean) =>
    ask((client) => client('AcquireLease', { protocolId, takeOver }));

  /** Keeps the lease, or asks who has it. Asks for a wanted one until an answer comes. */
  const renew: Effect.Effect<void> = Effect.gen(function* () {
    yield* call(
      Effect.suspend(() => {
        if (wanted && statusNow() === 'connecting') return acquire(false);
        const wasActive = active;
        active = false;
        return ask((client) =>
          client('RenewLease', {
            protocolId,
            active: wasActive,
            openSectionId:
              openStageId === null
                ? null
                : sectionId({ kind: 'stage', stageId: openStageId }),
          }),
        ).pipe(
          Effect.onError(() =>
            Effect.sync(() => {
              active ||= wasActive;
            }),
          ),
        );
      }),
    ).pipe(Effect.ignoreCause);
    if (!wanted && fence !== null) {
      yield* Effect.forkDetach(giveBack, { startImmediately: true });
    }
  });

  return {
    view: view.readable,
    fence: () => fence,
    acquire: Effect.suspend(() => {
      wanted = true;
      isAcquiring = true;
      if (statusNow() === 'free') view.set({ status: 'connecting' });
      // Without an answer, the next `check` asks again.
      return Effect.ignoreCause(
        call(
          Effect.suspend(() => {
            isAcquiring = false;
            return acquire(false);
          }),
        ),
      );
    }),
    release: Effect.suspend(() => {
      // A person who only looked at the draft has nothing to give back.
      if (!wanted && fence === null) return Effect.void;
      wanted = false;
      // A page that is only drawn again asks for the lease at once.
      return Effect.andThen(
        nextMicrotask,
        Effect.suspend(() => (wanted ? Effect.void : giveBack)),
      );
    }),
    /** Finds out who has the lease, for a page that only shows the draft. */
    watch: Effect.suspend(() => {
      wanted ??= false;
      return renew;
    }),
    /**
     * Keeps the lease, or finds out who has it, without taking it. A tab that
     * was loaded again still has its lease, and the undo history with it, so
     * nothing is asked or given back before the page says whether it edits.
     */
    check: Effect.suspend(() => (wanted === null ? Effect.void : renew)),
    request: Effect.suspend(() => {
      wanted = true;
      return call(ask((client) => client('RequestLease', { protocolId })));
    }),
    answer: ({ person, requestedAt }: LeaseRequest, give: boolean) =>
      call(
        ask((client) =>
          client('AnswerLeaseRequest', {
            protocolId,
            request: {
              userId: person.userId,
              requestedAt: new Date(requestedAt),
            },
            answer: give ? 'handOver' : 'keep',
          }),
        ),
      ),
    startNow: Effect.suspend(() => {
      wanted = true;
      return call(acquire(true));
    }),
    /** Called when the draft is no longer stored. Nobody can edit it any more. */
    end: (status: 'deleted' | 'discarded') => {
      hasEnded = true;
      fence = null;
      view.set({ status });
    },
    reportActivity: () => {
      active = true;
    },
    reportOpenStage: (stageId: string | null) =>
      Effect.suspend(() => {
        if (stageId === openStageId) return Effect.void;
        openStageId = stageId;
        return fence === null ? Effect.void : renew;
      }),
  };
}

export type LeaseClient = ReturnType<typeof createLeaseClient>;
