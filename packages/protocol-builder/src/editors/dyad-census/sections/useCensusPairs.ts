import { useMemo } from 'react';

import { getCensusTypePairs } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import { useStageNodeTypes } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';

/** The prompt's edge type, when the codebook still has it. */
export const knownEdgeType = (
  codebook: EdgeRulesCodebook,
  value: unknown,
): string | undefined =>
  typeof value === 'string' &&
  value !== '' &&
  codebook.edge !== undefined &&
  Object.hasOwn(codebook.edge, value)
    ? value
    : undefined;

/**
 * The pairs of the stage's node types, and what a census prompt creating
 * `edgeType` asks about each.
 */
export function useCensusPairs(edgeType: string | undefined) {
  const { codebook } = useProtocolContext();
  const stageNodeTypes = useStageNodeTypes();
  return useMemo(
    () =>
      edgeType === undefined || stageNodeTypes.length === 0
        ? undefined
        : getCensusTypePairs(codebook, edgeType, stageNodeTypes),
    [codebook, edgeType, stageNodeTypes],
  );
}
