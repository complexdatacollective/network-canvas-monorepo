import { createId } from '@paralleldrive/cuid2';
import { Cause, Effect, Predicate, Redacted, Schema, Semaphore } from 'effect';

import {
  type ApplyInputSchema,
  ProtocolOperationSchema,
} from '@codaco/protocol-builder-core/contract/editingSchemas';
import {
  NotEditing,
  type OperationRefused,
} from '@codaco/protocol-builder-core/contract/errors';
import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { createValue } from '@codaco/protocol-builder/host/createValue';

import type { DraftFeed } from './draftFeed';
import { accessFor } from './leaseAccess';
import type { LeaseClient } from './leaseClient';
import type { Answer, RemoteCall, RemoteConnection } from './remoteConnection';
import { valueWhen } from './valueWhen';
import type { SaveState } from './viewModels';

type WireOperation = (typeof ApplyInputSchema.Type)['operation'];

type ApplyOutcome =
  | Readonly<{ status: 'saved' }>
  | Readonly<{ status: 'unchanged' }>
  | Readonly<{ status: 'refused'; refusal: OperationRefused['refusal'] }>
  | Readonly<{ status: 'readOnly'; reason: ReadOnlyReason }>
  | Readonly<{
      status: 'failed';
      retryable: boolean;
      withdraw?: () => void;
    }>;

/**
 * The changes that are sent again when they got no answer. What the person
 * typed for them is still on the screen, as unsaved. The editor takes every
 * other change back and says that it was not made, so it must not be made later.
 */
const SENT_AGAIN: ReadonlySet<string> = new Set<WireOperation['type']>([
  'setDetails',
  'setLocalizedStrings',
  'setReviewStudyContext',
]);

/** Starts work at once, without waiting for it. */
const inBackground = Effect.forkDetach({ startImmediately: true });

const isWireOperation = Schema.is(ProtocolOperationSchema);

const NO_HISTORY = { canUndo: false, canRedo: false };

const LEASE_REFUSALS = ['NotEditing', 'NotLockHolder', 'SectionsLocked'];

const isLeaseRefusal = (error: unknown) =>
  LEASE_REFUSALS.some((tag) => Predicate.isTagged(error, tag));

type DraftWriterOptions = Readonly<{
  protocolId: string;
  connection: Pick<RemoteConnection, 'ask'>;
  feed: Pick<DraftFeed, 'refresh' | 'subscribe'>;
  lease: Pick<LeaseClient, 'view' | 'fence' | 'check'>;
  reportError: (error: unknown, context: string) => void;
}>;

/** Every change that this tab makes to the draft, one at a time. */
export function createDraftWriter({
  protocolId,
  connection,
  feed,
  lease,
  reportError,
}: DraftWriterOptions) {
  const turn = Semaphore.makeUnsafe(1);
  const saves = createValue<SaveState>('saved');
  const history =
    createValue<Readonly<{ canUndo: boolean; canRedo: boolean }>>(NO_HISTORY);
  /** Changes that got no answer, in order, with the lease of each one. */
  const unsaved = new Map<
    string,
    Readonly<{ operation: WireOperation; under: bigint }>
  >();
  /** An undo or a redo that got no answer, and may have been done. */
  let unanswered: Readonly<{
    procedure: 'Undo' | 'Redo';
    requestId: string;
    under: bigint;
  }> | null = null;
  /** Whether a change without an answer may have been made. */
  let isUncertain = false;
  /** How often the page has received changes to the draft. */
  let deliveries = 0;
  const lost = createValue(false);
  let losses = 0;
  let saving = 0;
  let historyAnswers = 0;

  const showSaves = () => {
    if (saving > 0) saves.set('saving');
    else if (unsaved.size > 0) saves.set({ failed: true, retry });
    else saves.set('saved');
  };

  const lose = () => {
    losses += 1;
    lost.set(true);
  };

  const loadHistory = Effect.suspend(() => {
    historyAnswers += 1;
    const asked = historyAnswers;
    return connection
      .ask((client) => client('GetHistory', { protocolId }))
      .pipe(
        Effect.map(({ canUndo, canRedo }) => {
          if (asked === historyAnswers) history.set({ canUndo, canRedo });
        }),
        // Without an answer, the next change asks again.
        Effect.ignoreCause,
      );
  });

  /**
   * Sends again what got no answer, before anything newer. It dies when there
   * is still no answer, so that the newer change is not sent either.
   */
  const sendUnsaved = Effect.suspend(() => {
    if (unsaved.size === 0) return Effect.void;
    return Effect.forEach(
      Array.from(unsaved),
      ([requestId, { operation, under }]) =>
        Effect.suspend(() => {
          if (!unsaved.has(requestId)) return Effect.void;
          if (lease.fence() !== under) {
            if (unsaved.delete(requestId)) lose();
            return Effect.void;
          }
          return connection
            .ask((client) =>
              client('Apply', { protocolId, requestId, operation }),
            )
            .pipe(
              Effect.catch((error) =>
                Effect.gen(function* () {
                  if (isLeaseRefusal(error)) yield* inBackground(lease.check);
                  else reportError(error, operation.type);
                  if (unsaved.delete(requestId)) lose();
                }),
              ),
              Effect.tap(() => Effect.sync(() => unsaved.delete(requestId))),
            );
        }),
      { discard: true },
    ).pipe(
      Effect.tap(() => feed.refresh),
      Effect.tap(() =>
        lease.fence() === null ? Effect.void : inBackground(loadHistory),
      ),
    );
  });

  const showSaving = <A, E>(change: Effect.Effect<A, E>) =>
    Effect.suspend(() => {
      saving += 1;
      showSaves();
      return Effect.ensuring(
        change,
        Effect.sync(() => {
          saving -= 1;
          showSaves();
        }),
      );
    });

  /**
   * Makes a change under the lease that the tab has now, and ends when the page
   * has the result. When the lease changes before the turn of the change comes,
   * it is refused with `refusal`: it was made from an older draft.
   */
  const write = <A, E, Refusal>(
    call: RemoteCall<A, E>,
    refusal: () => Refusal,
    /** Called without an answer, before the turn of the next change. */
    onNoAnswer: (
      attempt: Readonly<{ under: bigint; isShown: boolean }>,
    ) => void = () => undefined,
  ): Effect.Effect<A, Effect.Error<Answer<A, E>> | Refusal> => {
    type Written = Effect.Effect<A, Effect.Error<Answer<A, E>> | Refusal>;
    return Effect.suspend((): Written => {
      const under = lease.fence();
      if (under === null) return Effect.fail(refusal());
      let sentAt = deliveries;
      return turn
        .withPermits(1)(
          sendUnsaved.pipe(
            Effect.andThen(
              Effect.suspend((): Written => {
                if (lease.fence() !== under) return Effect.fail(refusal());
                unanswered = null;
                sentAt = deliveries;
                return connection.ask(call);
              }),
            ),
            Effect.tap(() => feed.refresh),
            Effect.tapDefect(() =>
              Effect.gen(function* () {
                const isShown = sentAt !== deliveries;
                if (isShown) yield* inBackground(loadHistory);
                else isUncertain = true;
                onNoAnswer({ under, isShown });
              }),
            ),
          ),
        )
        .pipe(
          Effect.tap(() => inBackground(loadHistory)),
          Effect.tapError((error) =>
            isLeaseRefusal(error) ? inBackground(lease.check) : Effect.void,
          ),
          showSaving,
        );
    });
  };

  const reasonNow = (): ReadOnlyReason => {
    const access = accessFor(lease.view.getSnapshot());
    return access.state === 'readOnly'
      ? access.reason
      : { kind: 'unavailable' };
  };
  const notEditing = () => new NotEditing({ reason: reasonNow() });

  const send = (operation: WireOperation): Effect.Effect<ApplyOutcome> => {
    const requestId = createId();
    const withdraw = () => {
      if (unsaved.delete(requestId)) showSaves();
    };
    return write(
      (client) => client('Apply', { protocolId, requestId, operation }),
      notEditing,
      ({ under }) => {
        // Whoever waits for the change must not go on without it.
        if (!SENT_AGAIN.has(operation.type)) losses += 1;
        else if (lease.fence() === under) {
          unsaved.set(requestId, { operation, under });
        } else lose();
      },
    ).pipe(
      Effect.map(({ changedSections }): ApplyOutcome => ({
        status: changedSections.length === 0 ? 'unchanged' : 'saved',
      })),
      Effect.catch((error): Effect.Effect<ApplyOutcome> => {
        switch (error._tag) {
          case 'OperationRefused':
            return Effect.succeed({
              status: 'refused',
              refusal: error.refusal,
            });
          case 'NotEditing':
            return Effect.succeed({
              status: 'readOnly',
              reason: error.reason,
            });
          case 'SectionsLocked':
            return Effect.succeed({
              status: 'readOnly',
              reason: reasonNow(),
            });
          case 'InvalidShape':
          case 'PromotionFailed':
          case 'ProtocolNotFound':
          default:
            reportError(error, operation.type);
            return Effect.succeed({ status: 'failed', retryable: false });
        }
      }),
      Effect.catchDefect(() =>
        Effect.sync((): ApplyOutcome => ({
          status: 'failed',
          retryable: true,
          ...(unsaved.has(requestId) && { withdraw }),
        })),
      ),
    );
  };

  const retry = () => {
    Effect.runFork(
      turn
        .withPermits(1)(sendUnsaved)
        .pipe(
          // Without an answer, the changes wait for the next attempt.
          Effect.catchDefect(() => Effect.void),
          showSaving,
        ),
    );
  };

  // Only this tab changes the draft, so what arrives after an undo without an
  // answer is that undo. The next press is then for another step.
  feed.subscribe((events) => {
    if (!events.some(({ type }) => type === 'revision')) return;
    deliveries += 1;
    if (!isUncertain) return;
    isUncertain = false;
    unanswered = null;
    Effect.runFork(loadHistory);
  });

  lease.view.subscribe(() => {
    if (lease.view.getSnapshot().status === 'editing') return;
    if (unsaved.size > 0) lose();
    unsaved.clear();
    isUncertain = false;
    historyAnswers += 1;
    history.set(NO_HISTORY);
    showSaves();
  });

  const move = (
    procedure: 'Undo' | 'Redo',
  ): Effect.Effect<readonly ProtocolSectionId[] | null> =>
    Effect.suspend(() => {
      // The same undo, tried again: only one step is undone.
      const requestId =
        unanswered?.procedure === procedure &&
        unanswered.under === lease.fence()
          ? unanswered.requestId
          : createId();
      return write(
        (client) => client(procedure, { protocolId, requestId }),
        notEditing,
        ({ under, isShown }) => {
          if (!isShown) unanswered = { procedure, requestId, under };
        },
      ).pipe(
        Effect.map((answer) =>
          answer.applied ? answer.changedSections : null,
        ),
        // Nothing of the person's is lost, so they can press the button again.
        Effect.catchCause((cause) =>
          Effect.sync(() => {
            reportError(Cause.squash(cause), procedure);
            return null;
          }),
        ),
      );
    });

  return {
    saves: saves.readable,
    /** Whether every change until now is saved, once none is being saved. */
    settled: Effect.suspend(() => {
      const before = losses;
      return Effect.map(
        valueWhen(saves.readable, (state) => state !== 'saving'),
        () => unsaved.size === 0 && losses === before,
      );
    }),
    /** Whether a change can no longer be saved, until the person dismisses it. */
    lost: { ...lost.readable, dismiss: () => lost.set(false) },
    history: history.readable,
    loadHistory,
    write,
    apply: (operation: ProtocolOperation): Effect.Effect<ApplyOutcome> => {
      const wire =
        operation.type === 'replaceProtocol'
          ? { ...operation, protocol: Redacted.make(operation.protocol) }
          : operation;
      if (isWireOperation(wire)) return send(wire);
      return Effect.sync(() => {
        reportError(new Error('The operation is malformed'), operation.type);
        return { status: 'failed', retryable: false };
      });
    },
    /** Without an answer, the person adds the resource again. */
    commit: (editId: string, resourceId: string) =>
      send({ type: 'commitResources', editId, resourceIds: [resourceId] }),
    /** The sections that changed, or `null` when nothing was undone. */
    undo: move('Undo'),
    redo: move('Redo'),
  };
}

export type DraftWriter = ReturnType<typeof createDraftWriter>;
