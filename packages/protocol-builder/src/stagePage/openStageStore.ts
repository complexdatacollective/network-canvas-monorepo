import { createContext, useContext } from 'react';

import type {
  CurrentProtocol,
  InterfaceTextUpdate,
  Stage,
} from '@codaco/protocol-validation';

import type { Readable } from '../host/editorHost.ts';
import {
  NOTHING_STAGED,
  type StagedCodebook,
} from '../state/stagedCodebook.ts';
import {
  type Carry,
  carryStageChange,
  type OpenStage,
} from './openStageChange.ts';

/**
 * What the stage editor on screen holds, for the parts of the page that are
 * outside the editor. Some of them ask from a `popstate` or `beforeunload`
 * handler, so the value can be read without a render.
 */
export type OpenStageDraft = Readonly<{
  /** A stage editor is mounted. */
  open: boolean;
  /** Whether the host granted the editor the stage, so that it may write. */
  editing: boolean;
  /** Whether it holds anything that the protocol does not. */
  dirty: boolean;
  /** The stage as a save would write it. */
  stage: Stage | undefined;
  /** The shared words that a save would write with the stage. */
  interfaceText: readonly InterfaceTextUpdate[];
  /** The codebook changes that a save would write with the stage. */
  codebook: StagedCodebook;
}>;

export type OpenStageStore = Readable<OpenStageDraft> &
  Readonly<{
    publish: (draft: OpenStageDraft) => void;
    close: () => void;
    /** `carry` receives the rewrite that `stageChangeRewrite` works out. */
    registerStage: (stageId: string, carry: Carry) => () => void;
    /** The registered stage. A stage that is being created is not registered. */
    openStageId: () => string | null;
    /** Carries a change to the protocol into the registered stage's draft. */
    carryIntoOpenStage: (
      before: CurrentProtocol,
      after: CurrentProtocol,
    ) => void;
  }>;

const NO_WORDS: readonly InterfaceTextUpdate[] = Object.freeze([]);

const CLOSED: OpenStageDraft = Object.freeze({
  open: false,
  editing: false,
  dirty: false,
  stage: undefined,
  interfaceText: NO_WORDS,
  codebook: NOTHING_STAGED,
});

export function createOpenStageStore(): OpenStageStore {
  const listeners = new Set<() => void>();
  let draft = CLOSED;
  let registered: OpenStage | null = null;

  const announce = (next: OpenStageDraft) => {
    if (next === draft) return;
    draft = next;
    // A copy, because a listener may unsubscribe while this is running.
    for (const listener of Array.from(listeners)) listener();
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => draft,
    publish: announce,
    close: () => announce(CLOSED),
    registerStage: (stageId, carry) => {
      const entry: OpenStage = { stageId, carry };
      registered = entry;
      return () => {
        if (registered === entry) registered = null;
      };
    },
    openStageId: () => registered?.stageId ?? null,
    carryIntoOpenStage: (before, after) => {
      if (registered !== null) carryStageChange(registered, before, after);
    },
  };
}

export const OpenStageStoreContext = createContext<OpenStageStore | undefined>(
  undefined,
);

export function useOpenStageStore(): OpenStageStore {
  const store = useContext(OpenStageStoreContext);
  if (store === undefined) {
    throw new Error('useOpenStageStore was used outside EditorHostProvider');
  }
  return store;
}
