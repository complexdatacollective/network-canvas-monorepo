'use client';

import {
  combineReducers,
  configureStore,
  type Middleware,
} from '@reduxjs/toolkit';
import { omit } from 'es-toolkit';
import { useDispatch } from 'react-redux';

import { NULL_TRACKER, type Tracker } from '../analytics/tracker';
import type { InterviewPayload, SyncHandler } from '../contract/types';
import type { SoundEngine } from '../sounds/soundEngine';
import { createAnalyticsListenerMiddleware } from './middleware/analyticsListener';
import { createInteractionSoundListenerMiddleware } from './middleware/interactionSoundListener';
import { createInterviewLogger } from './middleware/logger';
import { createSyncMiddleware } from './middleware/syncMiddleware';
import { createWritesInFlightMiddleware } from './middleware/writesInFlight';
import protocol from './modules/protocol';
import session from './modules/session';
import ui from './modules/ui';
import { createEncryptedValueRedaction } from './redactEncryptedValues';

const rootReducer = combineReducers({
  session,
  protocol,
  ui,
});

type StoreOptions = {
  onSync: SyncHandler;
  isDevelopment?: boolean;
  extraMiddleware?: Middleware[];
  tracker?: Tracker;
  /**
   * Plays an interaction sound for a change to the network, and says whether
   * a drop is being carried out, whose own sound is the only one heard for
   * what it changes. Called whether or not sounds are on: the player decides,
   * at the moment of each change.
   */
  interactionSounds?: Pick<SoundEngine, 'play' | 'isHandlingDrop'>;
};

export const store = (
  { session: sessionPayload, protocol: protocolPayload }: InterviewPayload,
  options: StoreOptions,
) => {
  const { middleware: syncMiddleware, flush } = createSyncMiddleware({
    onSync: options.onSync,
  });
  const {
    middleware: writesInFlightMiddleware,
    writesSettled,
    trackWrite,
    onWriteRefused,
  } = createWritesInFlightMiddleware();
  // A write still protecting its answers is stored before they are handed to
  // the host, and the result says whether every write under way was stored,
  // so finishing or closing can stay when one was refused. While the page
  // unloads there is no time to wait for them. A session the host refused to
  // store counts as a refused write.
  const flushSync = async (flushOptions?: { unloading?: boolean }) => {
    const settling = flushOptions?.unloading ? undefined : writesSettled();
    const stored = (await settling) ?? true;
    const synced = await flush(flushOptions);
    return stored && synced;
  };
  const tracker = options.tracker ?? NULL_TRACKER;
  const analyticsMiddleware = createAnalyticsListenerMiddleware({
    tracker,
  }).middleware;
  const soundMiddleware = options.interactionSounds
    ? [
        createInteractionSoundListenerMiddleware(options.interactionSounds)
          .middleware,
      ]
    : [];
  // The protocol, and so which variables are encrypted, never changes during
  // an interview.
  const redaction = createEncryptedValueRedaction(protocolPayload.codebook);

  // Object.assign rather than a cast so the store's inferred type (dispatch
  // thunk overloads included) survives alongside the added functions.
  return Object.assign(
    configureStore({
      reducer: rootReducer,
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({
          serializableCheck: {
            ignoredActions: ['dialogs/addDialog', 'dialogs/open/pending'],
          },
        }).concat(
          ...(options.isDevelopment ? [createInterviewLogger(redaction)] : []),
          writesInFlightMiddleware,
          syncMiddleware,
          analyticsMiddleware,
          ...soundMiddleware,
          ...(options.extraMiddleware ?? []),
        ),
      // Anyone with the extension could otherwise read an interview's state
      // and actions in a production build.
      devTools: options.isDevelopment
        ? {
            actionSanitizer: redaction.action,
            stateSanitizer: redaction.state,
          }
        : false,
      preloadedState: {
        session: omit(sessionPayload, ['localeOptions']),
        protocol: protocolPayload,
      },
    }),
    { flushSync, writesSettled, trackWrite, onWriteRefused },
  );
};

export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = ReturnType<typeof store>['dispatch'];
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
