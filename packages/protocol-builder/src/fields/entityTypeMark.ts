import { cx } from '@codaco/fresco-ui/utils/cva';
import type { Codebook } from '@codaco/protocol-validation';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';

import type { RuleEntityTarget } from '../rules/ruleCodebook.ts';
import { nodeTypeColor } from './attributeGroups.ts';
import type { SlotSpec } from './dynamicText/functionPill.ts';
import { edgeGlyph } from './edgeGlyph.ts';
import { edgeTypeColor } from './EdgeTypeChip.tsx';

/** The mark of a node type in a line of text, by the type's shape. */
const NODE_MARK_SHAPES: Readonly<Record<string, string>> = {
  circle: 'rounded-full',
  square: 'rounded-[25%]',
  diamond: 'scale-[0.85] rotate-45 rounded-[25%]',
};

type MarkedType = Readonly<{
  codebook: Readonly<Codebook> | undefined;
  entity: RuleEntityTarget;
  type: string;
}>;

type EntityTypeMark = Readonly<{
  className: string;
  color: string;
  /** The edge that it contains. */
  edge?: Readonly<{ arrows: 'none' | 'end'; className: string }>;
}>;

/**
 * The small mark of a node type or an edge type that a function names, inside
 * the function's pill: a node type's shape in its colour, or an edge type's
 * edge as it is drawn everywhere (`EdgeGlyph`). A custom shape, too detailed
 * for the size of a letter, is marked with a circle. Undefined for a type that
 * the codebook does not have, which is shown by its name alone.
 */
export const entityTypeMark = ({
  codebook,
  entity,
  type,
}: MarkedType): EntityTypeMark | undefined => {
  const color =
    entity === 'node'
      ? nodeTypeColor(codebook, type)
      : edgeTypeColor(codebook, type);
  if (color === undefined) return undefined;
  if (entity === 'edge') {
    return {
      className: 'me-[0.35em] inline-flex align-middle',
      color,
      edge: {
        arrows: isDirectedEdgeType(codebook ?? {}, type) ? 'end' : 'none',
        className: 'h-[0.9em] w-[1.98em]',
      },
    };
  }
  const shape = codebook?.node?.[type]?.shape.default ?? 'circle';
  return {
    className: cx(
      'me-[0.35em] inline-block size-[0.75em]',
      NODE_MARK_SHAPES[shape] ?? NODE_MARK_SHAPES.circle,
    ),
    color,
  };
};

/**
 * The same mark for the document of a text editor, whose pills are drawn from
 * DOM specifications. A tag with a namespace before it is an SVG element, and
 * so are the elements in it.
 */
export const entityTypeMarkSpec = (props: MarkedType): SlotSpec | undefined => {
  const mark = entityTypeMark(props);
  if (mark === undefined) return undefined;
  const { className, color, edge } = mark;
  const attributes = {
    'aria-hidden': 'true',
    'class': className,
    'style': `${edge === undefined ? 'background-color' : '--edge-color'}: ${color}`,
  };
  if (edge === undefined) return ['span', attributes];
  const drawing = edgeGlyph(edge.arrows, true);
  return [
    'span',
    attributes,
    [
      'http://www.w3.org/2000/svg svg',
      {
        viewBox: drawing.viewBox,
        class: cx(drawing.className, edge.className),
      },
      ...drawing.elements.map(
        ({ tag, className: drawn, attributes: placed }) => [
          tag,
          { class: drawn, ...placed },
        ],
      ),
    ],
  ];
};
