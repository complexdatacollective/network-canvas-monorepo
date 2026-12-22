import Node, { isNodeColorSequence } from '@codaco/fresco-ui/Node';
import {
  type Codebook,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import { shapeAssetIds } from '../codebook/customShapes.ts';
import NodeShapeSvgs from '../codebook/NodeShapeSvgs.tsx';
import { withoutLabelPlate } from '../codebook/withoutLabelPlate.ts';

/** What a node type's glyph is drawn from. */
export type NodeTypeAppearance = Readonly<
  Pick<
    NonNullable<Codebook['node']>[string],
    'color' | 'shape' | 'customShapes'
  >
>;

/**
 * A small node in a node type's own shape and colour, with no label, for a
 * place that writes the type's name beside it. It may be drawn outside a
 * `ProtocolBuilder` (the translation table, the codebook), where a custom
 * shape falls back to a circle.
 */
export default function NodeTypeGlyph({
  definition,
}: Readonly<{ definition: NodeTypeAppearance | undefined }>) {
  const color = definition?.color;
  return (
    <span aria-hidden className="flex shrink-0">
      <NodeShapeSvgs assets={shapeAssetIds(definition?.customShapes)}>
        {(shapeSvgs) => {
          const shape = resolveNodeShapeReference(
            definition?.shape.default,
            definition?.customShapes,
            shapeSvgs,
          );
          return (
            <Node
              label=""
              color={isNodeColorSequence(color) ? color : 'node-color-seq-1'}
              shape={
                typeof shape === 'object'
                  ? { svg: withoutLabelPlate(shape.svg) }
                  : shape
              }
              size="xxs"
              presentational
            />
          );
        }}
      </NodeShapeSvgs>
    </span>
  );
}
