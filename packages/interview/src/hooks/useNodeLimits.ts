'use client';

import { useEffect, useRef } from 'react';

import type {
  ContextualValuesOf,
  LocalizedString,
  MAX_NODES_BINDING,
  MIN_NODES_BINDING,
} from '@codaco/protocol-validation';

import { useResolveLocalizedString } from '../localization/ProtocolLocalizationProvider';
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
};

function useNodeLimits({
  stageNodeCount,
  minNodes,
  maxNodes,
  minNodesNotice,
  maxNodesNotice,
  isLastPrompt,
}: UseNodeLimitsOptions) {
  const resolve = useResolveLocalizedString();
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

  return { maxNodesReached, minNodesMet };
}

export default useNodeLimits;
