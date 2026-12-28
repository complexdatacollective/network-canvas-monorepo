import { Funnel } from 'lucide-react';
import { type CSSProperties, useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  type Codebook,
  type ColorReference,
  EdgeColorSequence,
} from '@codaco/protocol-validation';
import {
  getEndpointRules,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';

import { protocolColor } from '../protocolColor.ts';
import { codebookLabel, DEFAULT_EDGE_COLOR } from '../rules/ruleCodebook.ts';
import { useEntityTypes } from '../state/hooks.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { edgeGlyph, type EdgeArrows } from './edgeGlyph.ts';

/**
 * What screen readers read after the name of an edge type in the picker. The
 * pill shows the same facts as a drawing: a line or an arrow between two
 * endpoints, and a funnel when the type has allowed connections.
 */
const edgeTypeMessages = defineMessages({
  directedAnyPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeDirectedAnyPair',
    defaultMessage: 'Directed. Connects any two node types.',
    description:
      'Read by screen readers after the name of an edge type in an edge type picker in Architect, when the edge type is directed and has no allowed connections. Directed means that each edge goes from a source node to a target node. Read by the researcher designing the stage.',
  },
  undirectedAnyPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeUndirectedAnyPair',
    defaultMessage: 'Undirected. Connects any two node types.',
    description:
      'Read by screen readers after the name of an edge type in an edge type picker in Architect, when the edge type is undirected and has no allowed connections. Undirected means that its edges have no direction. Read by the researcher designing the stage.',
  },
  directedPairs: {
    id: 'protocolBuilder.entitySelect.edgeTypeDirectedPairs',
    defaultMessage: 'Directed. Allowed connections: {pairs}.',
    description:
      'Read by screen readers after the name of a directed edge type in an edge type picker in Architect. pairs is the list of the pairs of node types that the edge type may connect, each written as “Person to Organisation”. Allowed connections is the name of a section in the edge type editor, and must match its translation. Read by the researcher designing the stage.',
  },
  undirectedPairs: {
    id: 'protocolBuilder.entitySelect.edgeTypeUndirectedPairs',
    defaultMessage: 'Undirected. Allowed connections: {pairs}.',
    description:
      'Read by screen readers after the name of an undirected edge type in an edge type picker in Architect. pairs is the list of the pairs of node types that the edge type may connect, each written as “between Person and Organisation”. Allowed connections is the name of a section in the edge type editor, and must match its translation. Read by the researcher designing the stage.',
  },
  directedPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeDirectedPair',
    defaultMessage: '{source} to {target}',
    description:
      'One allowed connection of a directed edge type, read by screen readers in an edge type picker in Architect. source and target are node type names typed by the researcher, for example “Person to Organisation”: edges of this type go from a node of the first type to a node of the second.',
  },
  undirectedPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeUndirectedPair',
    defaultMessage: 'between {first} and {second}',
    description:
      'One allowed connection of an undirected edge type, read by screen readers in an edge type picker in Architect. first and second are node type names typed by the researcher, for example “between Person and Organisation”.',
  },
});

/**
 * The colour an edge type is drawn in, from what the type is stored with: the
 * default for a reference that the edge palette does not have.
 */
export const asEdgeColor = (color: string | undefined): ColorReference =>
  EdgeColorSequence.find((candidate) => candidate === color) ??
  DEFAULT_EDGE_COLOR;

/**
 * The colour of the edge type `type` in `codebook`, as CSS, or undefined for a
 * type that the codebook does not have.
 */
export const edgeTypeColor = (
  codebook: Readonly<Codebook> | undefined,
  type: string,
): string | undefined => {
  const definition = codebook?.edge?.[type];
  return definition === undefined
    ? undefined
    : protocolColor(asEdgeColor(definition.color));
};

/** Custom properties the edge glyphs tint themselves through. */
type EdgeColorStyle = CSSProperties & { '--edge-color'?: string };

/** Tints the edges inside an element with a CSS colour. */
export const edgeTint = (color: string | undefined): EdgeColorStyle => ({
  '--edge-color': color,
});

export const edgeColorStyle = (color: ColorReference): EdgeColorStyle =>
  edgeTint(protocolColor(color));

/**
 * An edge drawn as a line in the colour of the nearest `--edge-color`, with an
 * arrowhead at each end that the edge points to. With `endpoints`, a dot is
 * drawn at each end of the line; without them, the line reaches the edges of
 * the drawing, to join two things drawn on either side of it. Arrows point
 * along the reading order, so they turn round in a right-to-left layout.
 */
export function EdgeGlyph({
  arrows,
  endpoints,
  className,
}: Readonly<{ arrows: EdgeArrows; endpoints: boolean; className: string }>) {
  const drawing = edgeGlyph(arrows, endpoints);
  return (
    <svg
      aria-hidden
      viewBox={drawing.viewBox}
      className={cx(drawing.className, className)}
    >
      {drawing.elements.map(({ tag: Tag, className: drawn, attributes }) => (
        <Tag
          key={JSON.stringify(attributes)}
          className={drawn}
          {...attributes}
        />
      ))}
    </svg>
  );
}

/**
 * What an edge type's pill shows about the type, besides its name and colour.
 */
export type EdgeTraits = Readonly<{
  hasDirection: boolean;
  /** Whether allowed connections limit the node types that it connects. */
  allowedConnections: boolean;
}>;

/**
 * An edge type drawn as a pill: its edge, its name, and a funnel when allowed
 * connections limit the node types that it connects. `sm` fits the pill into
 * a line of text.
 */
export function EdgeChip({
  label,
  color,
  selected = false,
  traits,
  size = 'md',
}: Readonly<{
  label: string;
  color: ColorReference;
  selected?: boolean;
  traits: EdgeTraits;
  size?: 'sm' | 'md';
}>) {
  const small = size === 'sm';
  return (
    <span
      className={cx(
        'bg-surface-2 text-surface-2-contrast relative flex flex-row items-center rounded-full',
        small
          ? 'min-h-8 min-w-0 py-0.5 ps-2.5 text-sm leading-tight'
          : 'border-4 py-2.5 ps-5',
        small && (traits.allowedConnections ? 'pe-1.5' : 'pe-3'),
        !small && (traits.allowedConnections ? 'pe-4' : 'pe-5'),
        !small && (selected ? 'border-(--edge-color)' : 'border-transparent'),
      )}
      style={edgeColorStyle(color)}
    >
      <EdgeGlyph
        arrows={traits.hasDirection ? 'end' : 'none'}
        endpoints
        className={small ? 'me-2 h-4 w-9' : 'me-3 h-5 w-11'}
      />
      {/* The researcher's name for the type reads in its own direction. */}
      <span
        dir="auto"
        className={cx('text-match-parent', small && 'min-w-0 break-words')}
      >
        {label}
      </span>
      {traits.allowedConnections && (
        <span
          aria-hidden
          className={cx(
            'flex shrink-0 items-center justify-center rounded-full bg-(--edge-color)',
            small ? 'ms-2 size-4' : 'ms-3 size-5',
          )}
        >
          <Funnel
            className={cx(
              'text-surface-2 [[data-theme=dark]_&:not([data-theme=light]_*)]:text-surface-2-contrast',
              small ? 'size-2.5' : 'size-3',
            )}
            fill="currentColor"
            strokeWidth={3}
          />
        </span>
      )}
    </span>
  );
}

/** An edge type's traits, and the sentence that states them for screen readers. */
type DescribedEdgeTraits = EdgeTraits & Readonly<{ description: string }>;

/** A type the codebook no longer has, drawn with a plain line and no funnel. */
export const UNKNOWN_EDGE_TRAITS: EdgeTraits = {
  hasDirection: false,
  allowedConnections: false,
};

/**
 * An edge type's direction and allowed connections in `codebook`, as the pill
 * draws them and as screen readers read them.
 */
export const describedEdgeTraits = (
  codebook: Readonly<Codebook>,
  typeId: string,
  intl: IntlShape,
): DescribedEdgeTraits => {
  const hasDirection = isDirectedEdgeType(codebook, typeId);
  const rules = getEndpointRules(codebook, typeId);
  const nodeTypeName = (type: string) =>
    codebookLabel(
      codebook.node !== undefined && Object.hasOwn(codebook.node, type)
        ? codebook.node[type]?.name
        : undefined,
      type,
    );
  if (rules === undefined) {
    return {
      hasDirection,
      allowedConnections: false,
      description: intl.formatMessage(
        hasDirection
          ? edgeTypeMessages.directedAnyPair
          : edgeTypeMessages.undirectedAnyPair,
      ),
    };
  }
  const pairs = intl.formatList(
    rules.map(({ sourceType, targetType }) =>
      hasDirection
        ? intl.formatMessage(edgeTypeMessages.directedPair, {
            source: nodeTypeName(sourceType),
            target: nodeTypeName(targetType),
          })
        : intl.formatMessage(edgeTypeMessages.undirectedPair, {
            first: nodeTypeName(sourceType),
            second: nodeTypeName(targetType),
          }),
    ),
    { type: 'unit' },
  );
  return {
    hasDirection,
    allowedConnections: true,
    description: intl.formatMessage(
      hasDirection
        ? edgeTypeMessages.directedPairs
        : edgeTypeMessages.undirectedPairs,
      { pairs },
    ),
  };
};

/** `describedEdgeTraits` of the open protocol's edge types. */
export function useEdgeTraits(): (typeId: string) => DescribedEdgeTraits {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  return useCallback(
    (typeId: string) => describedEdgeTraits(codebook, typeId, intl),
    [codebook, intl],
  );
}

/** The colour that the codebook gives an edge type. */
export function useEdgeTypeColor(typeId: string): ColorReference {
  const summaries = useEntityTypes('edge');
  return asEdgeColor(summaries.find(({ id }) => id === typeId)?.color);
}

/**
 * One edge type drawn as its pill, for a place that shows a type without
 * offering it as a choice. Nothing for a type that the codebook does not have.
 */
export function EdgeTypeChip({
  typeId,
  size = 'md',
}: Readonly<{ typeId: string; size?: 'sm' | 'md' }>) {
  const summaries = useEntityTypes('edge');
  const traitsOf = useEdgeTraits();
  const summary = summaries.find(({ id }) => id === typeId);
  if (summary === undefined) return null;
  return (
    <EdgeChip
      label={codebookLabel(summary.name, summary.id)}
      color={asEdgeColor(summary.color)}
      traits={traitsOf(typeId)}
      size={size}
    />
  );
}
