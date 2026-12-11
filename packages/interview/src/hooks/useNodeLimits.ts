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

  const { showToast, closeToast } = useStageValidation({
    constraints: [
      {
        direction: 'forwards',
        isMet: minNodesMet,
        toast: {
          description: minNodesMessage,
          variant: 'destructive',
          anchor: 'forward',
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

  const maxToastRef = useRef<string | null>(null);

  useEffect(() => {
    if (!maxNodesReached) {
      if (maxToastRef.current) {
        closeToast(maxToastRef.current);
        maxToastRef.current = null;
      }
      return undefined;
    }

    // Defer toast creation so StrictMode's cleanup (clearTimeout) cancels
    // the pending timer rather than closing an already-rendered toast.
    const timeout = setTimeout(() => {
      maxToastRef.current = showToast({
        description: maxNodesMessage,
        variant: 'success',
        anchor: 'forward',
        timeout: 0,
      });
    }, 0);

    return () => {
      clearTimeout(timeout);
      if (maxToastRef.current) {
        closeToast(maxToastRef.current);
        maxToastRef.current = null;
      }
    };
  }, [maxNodesReached, maxNodesMessage, showToast, closeToast]);

  useEffect(() => {
    updateReady(minNodesMet || maxNodesReached);
  }, [minNodesMet, maxNodesReached, updateReady]);

  return { maxNodesReached, minNodesMet };
}

export default useNodeLimits;
