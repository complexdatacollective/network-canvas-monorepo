import { configureStore } from '@reduxjs/toolkit';
import { expect, vi } from 'vitest';

import {
  completeStudyContext,
  parseProtocolReviewSettings,
} from '@codaco/protocol-builder-core/review/settings';
import { makeProtocol } from '@codaco/protocol-builder-core/testing/reviewFixtures';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import type { ArchitectStore } from '~/protocolBuilder/architectStore';
import { reviewSessionOf } from '~/protocolReview/reviewListener';
import { getProtocol } from '~/selectors/protocol';

/** The app's store, with the review following the active protocol as it does in the app. */
export const makeReviewStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  reviewSessionOf(store);
  return store;
};

export type ReviewStore = ReturnType<typeof makeReviewStore>;

/** The review session of the open protocol. */
export const sessionOf = (store: ArchitectStore) => {
  const session = reviewSessionOf(store).getSnapshot();
  if (session === null) throw new Error('No protocol is open');
  return session;
};

export const stateOf = (store: ArchitectStore) =>
  sessionOf(store).getSnapshot();

/** Waits until every finding's fix has been checked against the protocol. */
export const fixesChecked = (store: ArchitectStore) =>
  vi.waitFor(() => {
    expect(
      stateOf(store).findings.map(({ availability }) => availability),
    ).not.toContain('checking');
  });

/** Stops a review that a test left running, if a protocol is open. */
export const stopReview = (store: ArchitectStore) =>
  reviewSessionOf(store).getSnapshot()?.cancel();

let opened = 0;

/**
 * Switches the tab to `protocol` as library row `id` (a fresh one by
 * default), owned here, without waiting for its review record.
 */
export const switchToProtocol = (
  store: ReviewStore,
  protocol: CurrentProtocol = makeProtocol(),
  id = `protocol-${(opened += 1)}`,
) => {
  store.dispatch(setProtocolLockState('owned'));
  store.dispatch(setActiveProtocolId(id));
  store.dispatch(setActiveProtocol(protocol));
  return id;
};

/** Opens `protocol` as the app does, and waits for its review record. */
export const openProtocol = async (
  store: ReviewStore,
  protocol?: CurrentProtocol,
  id?: string,
) => {
  const openedId = switchToProtocol(store, protocol, id);
  await vi.waitFor(() => {
    expect(stateOf(store).recordRead).toBe(true);
  });
  return openedId;
};

/** The study details that the open protocol contains, if they are complete. */
export const studyContextOf = (store: ArchitectStore) =>
  completeStudyContext(
    parseProtocolReviewSettings(
      getProtocol(store.getState())?.experiments?.protocolReview,
    ).studyDetails,
  );
