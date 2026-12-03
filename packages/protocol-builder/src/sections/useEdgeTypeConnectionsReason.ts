import { useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../codebook/edgeTypeDraft.ts';
import { codebookLabel } from '../rules/ruleCodebook.ts';
import { useProtocolContext } from '../state/protocolContext.ts';

const messages = defineMessages({
  oneNodeType: {
    id: 'protocolBuilder.edgeTypeConnections.unavailableOneNodeType',
    defaultMessage:
      'Its allowed connections do not include an edge between two nodes of type {nodeType}.',
    description:
      'Why an edge type cannot be chosen in an edge type picker in Architect, on a stage that shows one node type. Shown in a tooltip over the faded edge type, and read by screen readers. nodeType is the name of that node type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  severalNodeTypes: {
    id: 'protocolBuilder.edgeTypeConnections.unavailableSeveralNodeTypes',
    defaultMessage:
      'Its allowed connections do not include an edge between any two of the node types on this stage, which are {nodeTypes}.',
    description:
      'Why an edge type cannot be chosen in an edge type picker in Architect, on a stage that shows several node types. Shown in a tooltip over the faded edge type, and read by screen readers. nodeTypes is the list of their names. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
});

/**
 * Why an edge type cannot be chosen for edges between nodes of `nodeTypes`:
 * its allowed connections permit no pair of them. `undefined` while some pair
 * is permitted, and for every type while `nodeTypes` is empty, because a stage
 * that shows no node types yet has nothing to judge a type against.
 *
 * For an edge type picker's `unavailableReason`.
 */
export function useEdgeTypeConnectionsReason(
  nodeTypes: readonly string[],
): (edgeType: string, codebook: EdgeRulesCodebook) => string | undefined {
  const intl = useAppIntl();
  const { codebook: protocolCodebook } = useProtocolContext();

  return useCallback(
    (edgeType: string, codebook: EdgeRulesCodebook) => {
      if (
        nodeTypes.length === 0 ||
        edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes)
      ) {
        return undefined;
      }
      const nodeTypeName = (type: string) =>
        codebookLabel(
          protocolCodebook.node !== undefined &&
            Object.hasOwn(protocolCodebook.node, type)
            ? protocolCodebook.node[type]?.name
            : undefined,
          type,
        );
      const [onlyType] = nodeTypes;
      return nodeTypes.length === 1 && onlyType !== undefined
        ? intl.formatMessage(messages.oneNodeType, {
            nodeType: nodeTypeName(onlyType),
          })
        : intl.formatMessage(messages.severalNodeTypes, {
            nodeTypes: intl.formatList(nodeTypes.map(nodeTypeName)),
          });
    },
    [intl, nodeTypes, protocolCodebook],
  );
}
