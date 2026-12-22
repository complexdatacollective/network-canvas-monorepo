import Node, { isNodeColorSequence } from '@codaco/fresco-ui/Node';
import {
  type Codebook,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import { shapeAssetIds } from '../codebook/customShapes.ts';
import NodeShapeSvgs from '../codebook/NodeShapeSvgs.tsx';
import { codebookLabel } from '../rules/ruleCodebook.ts';
import { withoutLabelPlate } from './EntityTypePickerField.tsx';

/**
 * A node type in a list, drawn as the type picker draws a node of it, in its
 * own shape and colour, beside its name. It may be drawn outside a
 * `ProtocolBuilder` (the translation table, the codebook), where a custom
 * shape falls back to a circle.
 */
export default function NodeTypeName({
  codebook,
  typeId,
}: Readonly<{ codebook: Readonly<Codebook> | undefined; typeId: string }>) {
  const definition = codebook?.node?.[typeId];
  const color = definition?.color;
  return (
    <span className="flex min-w-0 items-center gap-3" data-node-type={typeId}>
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
      <span dir="auto" className="text-match-parent min-w-0 wrap-break-word">
        {codebookLabel(definition?.name, typeId)}
      </span>
    </span>
  );
}
