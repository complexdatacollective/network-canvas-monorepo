'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useStore } from 'react-redux';

import type {
  ContextualValuesOf,
  LocalizedString,
  MAX_NODES_BINDING,
  MIN_NODES_BINDING,
} from '@codaco/protocol-validation';

import { useCurrentStep } from '../contexts/CurrentStepContext';
import { useResolveLocalizedString } from '../localization/ProtocolLocalizationProvider';
import { getStageNodeCount } from '../selectors/session';
import type { RootState } from '../store/store';
import useReadyForNextStage from './useReadyForNextStage';
import { useStageSubjectName } from './useStageSubjectName';
import useStageValidation from './useStageValidation';

type UseNodeLimitsOptions = {
  stageNodeCount: number;
  minNodes: number;
  maxNodes: number;
  /**
   * The stage's words for a minimum and a maximum, shown only when set. Each
   * shows the stage's values, the number of nodes and the stage's node type.
   */
  minNodesNotice?: LocalizedString;
  maxNodesNotice?: LocalizedString;
  isLastPrompt: boolean;
  /**
   * How many people are being added: their answers can take a while to
   * save, and until they are in the network they still count toward the
   * maximum. `adding` is the number the stage last rendered with, and
   * `readAdding` reads it as it is now, for a drop that adds several people
   * one after another.
   */
  adding?: number;
  readAdding?: () => number;
};

const NONE_ADDING = () => 0;

function useNodeLimits({
  stageNodeCount,
  minNodes,
  maxNodes,
  minNodesNotice,
  maxNodesNotice,
  isLastPrompt,
  adding = 0,
  readAdding = NONE_ADDING,
}: UseNodeLimitsOptions) {
  const resolve = useResolveLocalizedString();
  const store = useStore<RootState>();
  const { displayedStep } = useCurrentStep();
  const subject = useStageSubjectName();

  const maxNodesReached = stageNodeCount >= maxNodes;
  const minNodesMet = !minNodes || !isLastPrompt || stageNodeCount >= minNodes;

  const { updateReady } = useReadyForNextStage();

  // A stage that sets no minimum has no notice to show, and the schema makes
  // the notice required whenever it does set one.
  const minNodesMessage = minNodesNotice
    ? resolve(minNodesNotice, {
        count: minNodes,
        subject,
      } satisfies ContextualValuesOf<typeof MIN_NODES_BINDING>).text
    : undefined;

  const { showHint, closeHint } = useStageValidation({
    constraints: [
      {
        direction: 'forwards',
        isMet: minNodesMet,
        hint: {
          description: minNodesMessage,
          variant: 'destructive',
          timeout: 4000,
        },
      },
    ],
  });

  // Resolved on every render, so a change of interview language replaces the
  // maximum's notice, which stays up until the participant moves on.
  const maxNodesMessage = maxNodesNotice
    ? resolve(maxNodesNotice, {
        count: maxNodes,
        subject,
      } satisfies ContextualValuesOf<typeof MAX_NODES_BINDING>).text
    : undefined;

  const maxHintRef = useRef<string | null>(null);

  useEffect(() => {
    if (!maxNodesReached) {
      if (maxHintRef.current) {
        closeHint(maxHintRef.current);
        maxHintRef.current = null;
      }
      return undefined;
    }

    // Defer showing the hint so StrictMode's cleanup (clearTimeout) cancels
    // the pending timer rather than closing a hint already on screen.
    const timeout = setTimeout(() => {
      maxHintRef.current = showHint({
        target: 'forward',
        description: maxNodesMessage,
        variant: 'success',
        timeout: 0,
      });
    }, 0);

    return () => {
      clearTimeout(timeout);
      if (maxHintRef.current) {
        closeHint(maxHintRef.current);
        maxHintRef.current = null;
      }
    };
  }, [maxNodesReached, maxNodesMessage, showHint, closeHint]);

  useEffect(() => {
    updateReady(minNodesMet || maxNodesReached);
  }, [minNodesMet, maxNodesReached, updateReady]);

  // The maximum's notice and whether the participant may move on follow the
  // people who are in the network. No one else may be added while the
  // people being added would take the stage to its maximum.
  const isFull = stageNodeCount + adding >= maxNodes;

  // Whether one more person can be added now. Read from the store rather
  // than the render, so it counts the people that a drop has added so far,
  // and those still being added.
  const hasRoom = useCallback(
    () =>
      getStageNodeCount(store.getState(), displayedStep) + readAdding() <
      maxNodes,
    [store, displayedStep, readAdding, maxNodes],
  );

  return { maxNodesReached, minNodesMet, isFull, hasRoom };
}

export default useNodeLimits;
