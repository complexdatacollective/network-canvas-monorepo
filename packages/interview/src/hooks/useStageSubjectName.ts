'use client';

import { getNodeTypeDefinition } from '../selectors/session';
import { useStageSelector } from './useStageSelector';

/**
 * The name of the node type the current stage is about, as the codebook
 * names it (such as "Person"): the contextual value `nodeType`, which the
 * words a stage shows about its nodes may show as `subject` (see
 * `NODE_TYPE_BINDING`). Empty for a stage about no node type.
 */
export function useStageSubjectName(): string {
  return useStageSelector(getNodeTypeDefinition)?.name ?? '';
}
