import { useMemo } from 'react';

import { getCensusTypePairs } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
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
 * The pairs of the prompt's node types, and what a census prompt creating
 * `edgeType` asks about each.
 */
export function useCensusPairs(
  edgeType: string | undefined,
  nodeTypes: readonly string[],
) {
  const { codebook } = useProtocolContext();
  // Keyed by content, because a form value is a new array on each change.
  const typesKey = nodeTypes.join('\n');
  return useMemo(() => {
    const types = typesKey === '' ? [] : typesKey.split('\n');
    return edgeType === undefined || types.length === 0
      ? undefined
      : getCensusTypePairs(codebook, edgeType, types);
  }, [codebook, edgeType, typesKey]);
}
