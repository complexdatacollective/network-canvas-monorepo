'use client';

import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import type {
  Functions,
  NodeTypeSortRule,
  ValuesCodebook,
  Variable,
} from '@codaco/protocol-validation';
import type { NcNode } from '@codaco/shared-consts';

import {
  outcomesIn,
  useDecryptedScope,
  useDecryptionScope,
} from '../interfaces/Anonymisation/useDecryptionScope';
import { useContentLocale } from '../localization/ProtocolLocalizationProvider';
import { makeGetCodebookVariablesForNodeType } from '../selectors/protocol';
import { getStageRuleReads } from '../selectors/session';
import {
  type ProcessedSortRule,
  processProtocolSortRule,
} from '../utils/createSorter';
import {
  comparedEncryptedValues,
  nodeDynamicAttributes,
  readsForSorting,
  sortNodes,
  useKeptOrder,
} from './useSortedNodeList';
import { useStageSelector } from './useStageSelector';

/**
 * A protocol rule in the form the sorter reads. A rule's `type` is a node
 * type, while the sorter reads `type` as the kind of comparison it makes, so
 * the node type becomes the rule's `nodeType` and the attribute is resolved
 * against that type's own attributes and dynamic attributes. A rule by a
 * function or a contextual attribute names no node type, and compares every node.
 */
const processNodeTypeSortRule = (
  rule: NodeTypeSortRule,
  variablesForType: (type: string) => Record<string, Variable>,
  codebook: ValuesCodebook | undefined,
  functions: Functions | undefined,
): ProcessedSortRule => {
  if ('type' in rule) {
    const { type, property } = rule;
    const process = processProtocolSortRule(variablesForType(type), {
      dynamicAttributes: nodeDynamicAttributes(codebook, type),
    });
    return {
      ...('order' in rule
        ? process({ property, order: rule.order })
        : process({ property, direction: rule.direction })),
      nodeType: type,
    };
  }
  if ('function' in rule) {
    return processProtocolSortRule(undefined, { functions })(rule);
  }
  if ('contextual' in rule && rule.contextual !== 'nodeType') {
    return processProtocolSortRule(undefined)(rule);
  }
  return { property: 'type', type: 'order', hierarchy: rule.order };
};

/**
 * The nodes of a stage showing several node types, sorted by `rules` in list
 * order, each rule breaking the ties the earlier ones leave.
 *
 * A rule about an attribute or a dynamic attribute separates only the nodes of
 * its node type, and puts them before the nodes of every other type. A rule by
 * a function or a contextual attribute separates the nodes of every type. Nodes the rules do not
 * separate are grouped by type in the order of the stage's `subjectTypes`,
 * and otherwise keep the order they came in.
 */
export default function useNodeTypeSortedList<T extends NcNode>(
  nodes: T[],
  rules: readonly NodeTypeSortRule[] | undefined,
  subjectTypes: readonly string[],
): T[] {
  return useNodeTypeSorting(nodes, rules, subjectTypes).sorted;
}

/**
 * The nodes a stage steps through one at a time on its `pass`, sorted as
 * `useNodeTypeSortedList` sorts them and kept in that order for the pass, as
 * `useStepOrder` keeps it. `undefined` while the order is still settling.
 */
export function useNodeTypeStepOrder<T extends NcNode>(
  nodes: T[],
  rules: readonly NodeTypeSortRule[] | undefined,
  subjectTypes: readonly string[],
  pass: number,
): T[] | undefined {
  const { sorted, settling } = useNodeTypeSorting(nodes, rules, subjectTypes);
  return useKeptOrder(nodes, sorted, settling, pass);
}

/**
 * The sorted nodes, and whether the order is about to change on its own
 * because the encrypted values a rule compares are still decrypting.
 */
function useNodeTypeSorting<T extends NcNode>(
  nodes: T[],
  rules: readonly NodeTypeSortRule[] | undefined,
  subjectTypes: readonly string[],
): { sorted: T[]; settling: boolean } {
  const variablesForType = useSelector(makeGetCodebookVariablesForNodeType);
  const locale = useContentLocale();
  const stageReads = useStageSelector(getStageRuleReads);
  const { functions, interview } = stageReads;
  const { codebook } = interview;

  const processed = useMemo(
    (): ProcessedSortRule[] => [
      ...(rules ?? []).map((rule) =>
        processNodeTypeSortRule(rule, variablesForType, codebook, functions),
      ),
      { property: 'type', type: 'order', hierarchy: [...subjectTypes] },
    ],
    [rules, subjectTypes, variablesForType, codebook, functions],
  );

  const reads = readsForSorting(processed, stageReads);

  const values = useMemo(
    () => comparedEncryptedValues(nodes, processed, variablesForType),
    [nodes, processed, variablesForType],
  );
  const keyInForce = useDecryptionScope() !== undefined;
  const scope = useDecryptedScope(values);
  const outcomeOf = useMemo(() => outcomesIn(scope), [scope]);

  const sorted = useMemo(
    () =>
      sortNodes(nodes, processed, variablesForType, outcomeOf, locale, reads),
    [nodes, processed, variablesForType, outcomeOf, locale, reads],
  );
  return { sorted, settling: keyInForce && scope === undefined };
}
