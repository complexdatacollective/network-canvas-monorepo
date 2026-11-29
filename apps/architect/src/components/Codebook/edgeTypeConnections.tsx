import type { ReactNode } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import type { Codebook } from '@codaco/protocol-validation';
import {
  getEndpointRules,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';

const messages = defineMessages({
  directedType: {
    id: 'architect.codebook.edgeType.directedType',
    defaultMessage: 'Directed',
    description:
      'Shown in Architect for an edge type whose edges go from one node to another, on the Codebook page and in the printable codebook. Read by the researcher.',
  },
  undirectedType: {
    id: 'architect.codebook.edgeType.undirectedType',
    defaultMessage: 'Undirected',
    description:
      'Shown in Architect for an edge type whose edges have no direction, on the Codebook page and in the printable codebook. Read by the researcher.',
  },
  direction: {
    id: 'architect.codebook.edgeType.direction',
    defaultMessage: 'Direction',
    description:
      'Label before "Directed" or "Undirected" for an edge type on the Codebook page and in the printable codebook of Architect. Read by the researcher.',
  },
  allowedConnections: {
    id: 'architect.codebook.edgeType.allowedConnections',
    defaultMessage: 'Allowed connections',
    description:
      'Label before the list of pairs of node types that edges of an edge type may connect, on the Codebook page and in the printable codebook of Architect. Read by the researcher.',
  },
  anyConnection: {
    id: 'architect.codebook.edgeType.anyConnection',
    defaultMessage: 'Any two node types',
    description:
      'Shown in Architect under "Allowed connections" for an edge type that has no allowed connections listed, so edges of that type may connect nodes of any types. Read by the researcher.',
  },
  directedRule: {
    id: 'architect.codebook.edgeType.directedRule',
    defaultMessage: '{source} to {target}',
    description:
      'One allowed connection of a directed edge type, on the Codebook page and in the printable codebook of Architect. source and target are node type names typed by the researcher, for example "Person to Organisation": edges of this type go from a node of the first type to a node of the second. Read by the researcher.',
  },
  undirectedRule: {
    id: 'architect.codebook.edgeType.undirectedRule',
    defaultMessage: 'between {first} and {second}',
    description:
      'One allowed connection of an undirected edge type, on the Codebook page and in the printable codebook of Architect. first and second are node type names typed by the researcher, for example "between Person and Organisation". Read by the researcher.',
  },
});

const typeName = (codebook: Codebook, typeId: string): ReactNode => (
  <span dir="auto" className="text-match-parent">
    {codebook.node?.[typeId]?.name ?? typeId}
  </span>
);

/**
 * How an edge type's direction and allowed connections read, for the Codebook
 * page and the printable codebook to lay out each in its own way.
 */
export const edgeTypeConnections = (
  codebook: Codebook,
  edgeTypeId: string,
  intl: IntlShape,
): Readonly<{
  directionLabel: string;
  direction: string;
  connectionsLabel: string;
  connections: { key: string; words: ReactNode }[];
}> => {
  const directed = isDirectedEdgeType(codebook, edgeTypeId);
  const rules = getEndpointRules(codebook, edgeTypeId) ?? [];
  return {
    directionLabel: intl.formatMessage(messages.direction),
    direction: intl.formatMessage(
      directed ? messages.directedType : messages.undirectedType,
    ),
    connectionsLabel: intl.formatMessage(messages.allowedConnections),
    connections:
      rules.length === 0
        ? [{ key: 'any', words: intl.formatMessage(messages.anyConnection) }]
        : rules.map(({ sourceType, targetType }) => ({
            key: `${sourceType}\u0000${targetType}`,
            words: directed
              ? intl.formatMessage(messages.directedRule, {
                  source: typeName(codebook, sourceType),
                  target: typeName(codebook, targetType),
                })
              : intl.formatMessage(messages.undirectedRule, {
                  first: typeName(codebook, sourceType),
                  second: typeName(codebook, targetType),
                }),
          })),
  };
};
