'use client';

import { useEffect } from 'react';

import type {
  ContextualValuesOf,
  LocalizedString,
  NODE_TYPE_BINDING,
} from '@codaco/protocol-validation';

import { useResolveLocalizedString } from '../localization/ProtocolLocalizationProvider';
import useReadyForNextStage from './useReadyForNextStage';
import { useStageSubjectName } from './useStageSubjectName';
import useStageValidation from './useStageValidation';

type UseCompletePlacementOptions = {
  /** How many of the prompt's nodes are still waiting to be placed. */
  unplacedCount: number;
  /** The stage's `behaviours.requireCompletePlacement`. */
  required: boolean | undefined;
  /** The stage's words for the gate, which the schema requires while it is
   * on. They may name the stage's node type (`subject`). */
  notice: LocalizedString | undefined;
};

/**
 * What both bin interfaces do about nodes left in the drawer: pulse Next once
 * every node is placed, and, when the stage asks for complete placement, keep
 * the participant on the prompt until it is.
 */
function useCompletePlacement({
  unplacedCount,
  required,
  notice,
}: UseCompletePlacementOptions) {
  const resolve = useResolveLocalizedString();
  const subject = useStageSubjectName();
  const { updateReady } = useReadyForNextStage();

  const allPlaced = unplacedCount === 0;

  useEffect(() => {
    updateReady(allPlaced);
  }, [allPlaced, updateReady]);

  // With the gate off there is nothing to check, so no handler is registered.
  useStageValidation({
    constraints:
      required !== true
        ? []
        : [
            {
              direction: 'forwards',
              isMet: allPlaced,
              kind: 'unplaced_nodes',
              toast: {
                description: notice
                  ? resolve(notice, {
                      subject,
                    } satisfies ContextualValuesOf<typeof NODE_TYPE_BINDING>)
                      .text
                  : undefined,
                variant: 'destructive',
                anchor: 'forward',
                timeout: 4000,
              },
            },
          ],
  });
}

export default useCompletePlacement;
