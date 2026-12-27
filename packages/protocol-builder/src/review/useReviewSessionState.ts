import { useSyncExternalStore } from 'react';

import type { ReviewSession, ReviewSessionState } from './reviewSession.ts';

export const useReviewSessionState = (
  session: ReviewSession,
): ReviewSessionState =>
  useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
