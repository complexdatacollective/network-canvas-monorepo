import type { Readable } from '@codaco/protocol-builder/host/editorHost';
import {
  createReviewSession,
  type ReviewSession,
  type ReviewSessionEvent,
} from '@codaco/protocol-builder/review/reviewSession';
import { getActiveProtocolId } from '~/ducks/modules/app';
import { protocolReview } from '~/ducks/modules/protocolReview';
import { getArchitectIntl } from '~/i18n/imperative';
import type { ArchitectStore } from '~/protocolBuilder/architectStore';
import { openStage } from '~/protocolBuilder/editorDrafts';
import { createProtocolEditing } from '~/protocolBuilder/protocolEditing';
import { getProtocol } from '~/selectors/protocol';
import { reportError } from '~/utils/reportError';

import {
  captureReviewCompleted,
  captureReviewDecision,
  captureReviewFailed,
  captureReviewStarted,
  completedPayload,
  decisionPayload,
} from './reviewAnalytics';

const captureEvent = (event: ReviewSessionEvent) => {
  switch (event.type) {
    case 'started':
      captureReviewStarted({ share: event.share, provider: event.provider });
      return;
    case 'completed':
      captureReviewCompleted(
        completedPayload(event.findings, event.durationMs),
        event.provider,
      );
      return;
    case 'failed':
      captureReviewFailed(event.failure);
      return;
    case 'decision':
      captureReviewDecision(decisionPayload(event.decision, event.finding));
      return;
    default:
  }
};

const createSession = (store: ArchitectStore) => {
  const { protocol, edit } = createProtocolEditing(store);
  return createReviewSession(
    {
      numbersStages: true,
      protocol,
      edit,
      review: protocolReview,
      reportError: (error, context) => {
        reportError(error, { operation: context });
      },
    },
    {
      locale: () => getArchitectIntl().locale,
      openStage,
      onEvent: captureEvent,
    },
  );
};

const sessions = new WeakMap<ArchitectStore, Readable<ReviewSession | null>>();

const followActiveProtocol = (
  store: ArchitectStore,
): Readable<ReviewSession | null> => {
  const listeners = new Set<() => void>();
  let sessionId: string | null = null;
  let session: ReviewSession | null = null;
  const follow = () => {
    const state = store.getState();
    const id = getActiveProtocolId(state);
    // The id is known before the protocol has been read from the library.
    if (id === sessionId || (id !== null && getProtocol(state) === null)) {
      return;
    }
    sessionId = id;
    session?.dispose();
    session = id === null ? null : createSession(store);
    for (const listener of Array.from(listeners)) listener();
  };
  follow();
  store.subscribe(follow);
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => session,
  };
};

/**
 * The review of the active protocol, from the first time that it is asked for:
 * a session starts when a protocol opens and is disposed of when it closes,
 * whatever is on screen, so a review carries on while the researcher moves
 * between pages.
 *
 * It follows the store by subscription, not by listener middleware, because a
 * reload restores the active id through redux-remember's enhancer, whose
 * action never passes through middleware.
 */
export const reviewSessionOf = (
  store: ArchitectStore,
): Readable<ReviewSession | null> => {
  const known = sessions.get(store);
  if (known !== undefined) return known;
  const followed = followActiveProtocol(store);
  sessions.set(store, followed);
  return followed;
};
