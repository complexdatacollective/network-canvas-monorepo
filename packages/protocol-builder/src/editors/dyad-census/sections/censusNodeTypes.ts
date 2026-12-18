import { useCallback, useMemo } from 'react';

import { edgeTypeAllowsEndpoints } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { stageAnswerAt } from '../../../form/stageFormHooks.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';

/** Where a Dyad Census or Tie-Strength Census prompt lists its node types. */
export const NODE_TYPES_FIELD = 'nodeTypes';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The codebook's node type ids, which a census prompt chooses from. */
export function useCodebookNodeTypes(): readonly string[] {
  const { codebook } = useProtocolContext();
  return useMemo(() => Object.keys(codebook.node ?? {}), [codebook]);
}

/** The node type ids that a stored or draft value lists, or none. */
export const nodeTypesOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter(
        (entry): entry is string => typeof entry === 'string' && entry !== '',
      )
    : [];

/** Whether an edge of `edgeType` can join a node of `a` and a node of `b`, in either direction. */
const connects = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  a: string,
  b: string,
) =>
  edgeTypeAllowsEndpoints(codebook, edgeType, a, b) ||
  edgeTypeAllowsEndpoints(codebook, edgeType, b, a);

/**
 * Why a node type cannot be ticked for a Dyad Census or Tie-Strength Census
 * prompt creating `edgeType`: `'any'` when the edge type cannot connect it to
 * any node type in the codebook, and `'chosen'` when it cannot connect it to
 * itself or to any of the `chosen` node types. `undefined` when it can be
 * ticked. With nothing chosen, only `'any'` is judged.
 */
export const censusNodeTypeUnavailability = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  type: string,
  chosen: readonly string[],
  codebookTypes: readonly string[],
): 'any' | 'chosen' | undefined => {
  if (!codebookTypes.some((other) => connects(codebook, edgeType, type, other)))
    return 'any';
  if (chosen.length === 0) return undefined;
  return [type, ...chosen].some((other) =>
    connects(codebook, edgeType, type, other),
  )
    ? undefined
    : 'chosen';
};

/**
 * The node types that a census prompt being added starts with, at each of
 * `keys`: those of the previous prompt, which are usually the types that the
 * next question is about too. The first prompt starts with the codebook's
 * node type when the codebook has exactly one, and otherwise with none. A
 * type that is no longer in the codebook is left out.
 */
export function useNewPromptNodeTypes(
  keys: readonly string[],
): () => Record<string, string[]> {
  const { storeApi, committedFields } = useStageEditorForm();
  const { codebook } = useProtocolContext();
  return useCallback(() => {
    const prompts = stageAnswerAt(
      storeApi.getState(),
      committedFields,
      'prompts',
    );
    const previous = Array.isArray(prompts) ? prompts.at(-1) : undefined;
    const codebookTypes = Object.keys(codebook.node ?? {});
    const fallback = codebookTypes.length === 1 ? codebookTypes : [];
    return Object.fromEntries(
      keys.flatMap((key) => {
        const kept = nodeTypesOf(
          isRecord(previous) ? previous[key] : undefined,
        ).filter((type) => codebookTypes.includes(type));
        const types = kept.length > 0 ? kept : fallback;
        return types.length > 0 ? [[key, [...types]]] : [];
      }),
    );
  }, [codebook, committedFields, keys, storeApi]);
}
