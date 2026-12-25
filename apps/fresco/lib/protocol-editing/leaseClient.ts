import { isEqual } from 'es-toolkit';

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
  run: RemoteConnection['run'];
  /**
   * Called with a new lease, before this tab can write with it: another person
   * may have changed what the page has.
   */
  catchUp: () => Promise<void>;
  /** Called when this tab had the lease and has given it back. */
  onReleased: () => void;
}>;

/** The right to edit one draft, as this tab has it. */
export function createLeaseClient({
  protocolId,
  run,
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
  let last: Promise<unknown> = Promise.resolve();

  const accept = async (answer: LeaseAnswer) => {
    // Left from before the tab was loaded again. `renew` gives it back.
    if (answer.fence !== null && !wanted && !hasEnded) {
      fence = answer.fence;
      return;
    }
    if (answer.fence !== null && answer.fence !== fence) {
      fence = null;
      await catchUp();
    }
    if (hasEnded) return;
    fence = answer.fence;
    if (isAcquiring && fence === null) return;
    const next = viewOf(answer);
    if (!isEqual(next, view.readable.getSnapshot())) view.set(next);
  };

  /** One call at a time, so that an old answer never replaces a new one. */
  const call = (
    ask: () => Promise<LeaseAnswer>,
  ): Promise<LeaseView['status']> => {
    const answered = last.then(async () => {
      if (hasEnded) return view.readable.getSnapshot().status;
      const before = fence;
      await accept(await ask());
      if (fence !== null && fence !== before && openStageId !== null) {
        void renew();
      }
      return view.readable.getSnapshot().status;
    });
    last = answered.catch(() => undefined);
    return answered;
  };

  const giveBack = async () => {
    const hadLease = fence !== null;
    try {
      await call(() => run((client) => client('ReleaseLease', { protocolId })));
    } catch {
      // The lease then ends by itself.
      return;
    }
    if (hadLease) onReleased();
  };

  const ask = (takeOver: boolean) =>
    run((client) => client('AcquireLease', { protocolId, takeOver }));

  /** Keeps the lease, or asks who has it. Asks for a wanted one until an answer comes. */
  const renew = async () => {
    await call(async () => {
      if (wanted && view.readable.getSnapshot().status === 'connecting') {
        return ask(false);
      }
      const wasActive = active;
      active = false;
      try {
        return await run((client) =>
          client('RenewLease', {
            protocolId,
            active: wasActive,
            openSectionId:
              openStageId === null
                ? null
                : sectionId({ kind: 'stage', stageId: openStageId }),
          }),
        );
      } catch (error) {
        active ||= wasActive;
        throw error;
      }
    }).catch(() => undefined);
    if (!wanted && fence !== null) void giveBack();
  };

  return {
    view: view.readable,
    fence: () => fence,
    acquire: () => {
      wanted = true;
      isAcquiring = true;
      if (view.readable.getSnapshot().status === 'free') {
        view.set({ status: 'connecting' });
      }
      // Without an answer, the next `check` asks again.
      call(() => {
        isAcquiring = false;
        return ask(false);
      }).catch(() => undefined);
    },
    release: () => {
      // A person who only looked at the draft has nothing to give back.
      if (!wanted && fence === null) return;
      wanted = false;
      // A page that is only drawn again asks for the lease at once.
      queueMicrotask(() => {
        if (!wanted) void giveBack();
      });
    },
    /** Finds out who has the lease, for a page that only shows the draft. */
    watch: () => {
      wanted ??= false;
      void renew();
    },
    /**
     * Keeps the lease, or finds out who has it, without taking it. A tab that
     * was loaded again still has its lease, and the undo history with it, so
     * nothing is asked or given back before the page says whether it edits.
     */
    check: async () => {
      if (wanted !== null) await renew();
    },
    request: () => {
      wanted = true;
      return call(() =>
        run((client) => client('RequestLease', { protocolId })),
      );
    },
    answer: ({ person, requestedAt }: LeaseRequest, give: boolean) =>
      call(() =>
        run((client) =>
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
    startNow: () => {
      wanted = true;
      return call(() => ask(true));
    },
    /** Called when the draft is no longer stored. Nobody can edit it any more. */
    end: (status: 'deleted' | 'discarded') => {
      hasEnded = true;
      fence = null;
      view.set({ status });
    },
    reportActivity: () => {
      active = true;
    },
    reportOpenStage: (stageId: string | null) => {
      if (stageId === openStageId) return;
      openStageId = stageId;
      if (fence !== null) void renew();
    },
  };
}

export type LeaseClient = ReturnType<typeof createLeaseClient>;
