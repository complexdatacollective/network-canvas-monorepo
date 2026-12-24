import { Minus, MoveRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { Badge } from '@codaco/fresco-ui/Badge';
import type { Codebook } from '@codaco/protocol-validation';
import {
  getEndpointRules,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import { cx } from '~/utils/cva';
import { resolveProtocolColor } from '~/utils/resolveProtocolColor';

const messages = defineMessages({
  directedType: {
    id: 'architect.codebook.edgeType.directedType',
    defaultMessage: 'Directed',
    description:
      'Shown in Architect for an edge type whose edges go from one node to another, on the Codebook page and in the printable codebook, after an arrow. Read by the researcher.',
  },
  undirectedType: {
    id: 'architect.codebook.edgeType.undirectedType',
    defaultMessage: 'Undirected',
    description:
      'Shown in Architect for an edge type whose edges have no direction, on the Codebook page and in the printable codebook, after a plain line. Read by the researcher.',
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
      'One allowed connection of a directed edge type, on the Codebook page and in the printable codebook of Architect. The page shows the two node type names joined by an arrow; screen readers read this sentence instead. source and target are node type names typed by the researcher, for example "Person to Organisation": edges of this type go from a node of the first type to a node of the second. Read by the researcher.',
  },
  undirectedRule: {
    id: 'architect.codebook.edgeType.undirectedRule',
    defaultMessage: 'between {first} and {second}',
    description:
      'One allowed connection of an undirected edge type, on the Codebook page and in the printable codebook of Architect. The page shows the two node type names joined by a plain line; screen readers read this sentence instead. first and second are node type names typed by the researcher, for example "between Person and Organisation". Read by the researcher.',
  },
});

/**
 * An arrow for a directed edge type, turned round in right-to-left layouts;
 * a plain line for an undirected one, whose edges go neither way.
 */
const DirectionGlyph = ({
  isDirected,
  className,
}: {
  isDirected: boolean;
  className?: string;
}) =>
  isDirected ? (
    <MoveRight
      aria-hidden
      className={cx('size-4 shrink-0 rtl:-scale-x-100', className)}
    />
  ) : (
    <Minus aria-hidden className={cx('size-4 shrink-0', className)} />
  );

const NodeTypeBadge = ({
  codebook,
  typeId,
}: {
  codebook: Codebook;
  typeId: string;
}) => {
  const nodeType = codebook.node?.[typeId];
  return (
    <Badge
      dir="auto"
      className="text-match-parent max-w-full min-w-0 wrap-anywhere [--badge-color:var(--surface-3)]"
      icon={
        nodeType && (
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: resolveProtocolColor(nodeType.color) }}
          />
        )
      }
    >
      {nodeType?.name ?? typeId}
    </Badge>
  );
};

/**
 * An edge type's direction and each of its allowed connections, in words: how
 * the Codebook page says them, and what a screen reader reads in the
 * printable codebook. One connection, "Any two node types", where the type
 * has no allowed connections listed.
 */
export const edgeTypeConnectionsInWords = (
  codebook: Codebook,
  edgeTypeId: string,
  intl: IntlShape,
): Readonly<{ direction: string; connections: readonly string[] }> => {
  const isDirected = isDirectedEdgeType(codebook, edgeTypeId);
  const rules = getEndpointRules(codebook, edgeTypeId) ?? [];
  const nameOf = (typeId: string) => codebook.node?.[typeId]?.name ?? typeId;
  return {
    direction: intl.formatMessage(
      isDirected ? messages.directedType : messages.undirectedType,
    ),
    connections:
      rules.length === 0
        ? [intl.formatMessage(messages.anyConnection)]
        : rules.map(({ sourceType, targetType }) =>
            isDirected
              ? intl.formatMessage(messages.directedRule, {
                  source: nameOf(sourceType),
                  target: nameOf(targetType),
                })
              : intl.formatMessage(messages.undirectedRule, {
                  first: nameOf(sourceType),
                  second: nameOf(targetType),
                }),
          ),
  };
};

/**
 * An edge type's direction and allowed connections, as the printable codebook
 * draws them. The consumer places the labels and values in its own layout.
 */
export const edgeTypeConnections = (
  codebook: Codebook,
  edgeTypeId: string,
  intl: IntlShape,
): Readonly<{
  directionLabel: string;
  direction: ReactNode;
  connectionsLabel: string;
  connections: ReactNode;
}> => {
  const isDirected = isDirectedEdgeType(codebook, edgeTypeId);
  const rules = getEndpointRules(codebook, edgeTypeId) ?? [];
  const inWords = edgeTypeConnectionsInWords(codebook, edgeTypeId, intl);
  return {
    directionLabel: intl.formatMessage(messages.direction),
    direction: (
      // Inline rather than flex, so that the row lines up on the word's
      // baseline instead of the bottom of the icon.
      <span>
        <DirectionGlyph
          isDirected={isDirected}
          className="me-1.5 inline-block align-[-0.2em]"
        />
        {inWords.direction}
      </span>
    ),
    connectionsLabel: intl.formatMessage(messages.allowedConnections),
    connections:
      rules.length === 0 ? (
        inWords.connections[0]
      ) : (
        // `p-0!` because the printable codebook's tables pad every list in a
        // cell, which would set this one apart from the text beside it.
        <ul className="flex flex-col gap-1 p-0!">
          {rules.map(({ sourceType, targetType }, index) => (
            <li key={`${sourceType}\u0000${targetType}`}>
              <span className="sr-only">{inWords.connections[index]}</span>
              <span
                aria-hidden
                className="flex min-w-0 flex-wrap items-center gap-1.5"
              >
                <NodeTypeBadge codebook={codebook} typeId={sourceType} />
                <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                  <DirectionGlyph isDirected={isDirected} />
                  <NodeTypeBadge codebook={codebook} typeId={targetType} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      ),
  };
};
