'use client';

import UINode from '@codaco/fresco-ui/Node';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { useCustomShapeSvgs } from '../../hooks/useCustomShapeSvgs';
import { useStageSelector } from '../../hooks/useStageSelector';
import { resolveNodeShape } from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';

const MAX_SWATCHES = 3;

// Each swatch after the first is outlined in the drawer's current background,
// so it reads as cut out of the swatch beneath it. A drop shadow follows the
// swatch's own outline, whatever its shape, and eight offsets without blur
// make it a solid ring.
const SEPARATOR_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
  [1.5, 1.5],
  [-1.5, 1.5],
  [1.5, -1.5],
  [-1.5, -1.5],
];
const SEPARATOR_FILTER = SEPARATOR_OFFSETS.map(
  ([x, y]) => `drop-shadow(${x}px ${y}px 0 var(--drawer-bg))`,
).join(' ');

/**
 * A small overlapping stack of the first few people in the drawer, drawn in
 * their node type's colour and shape, for the collapsed drawer button.
 */
export default function DrawerSwatches({ nodes }: { nodes: NcNode[] }) {
  const codebook = useStageSelector(getCodebook);
  const shapeSvgs = useCustomShapeSvgs();

  return (
    <span aria-hidden className="flex items-center">
      {nodes.slice(0, MAX_SWATCHES).map((node, index) => {
        const definition = codebook?.node?.[node.type];
        return (
          <span
            key={node[entityPrimaryKeyProperty]}
            className="flex shrink-0 transition-[filter] not-first:-ms-1.5"
            style={index > 0 ? { filter: SEPARATOR_FILTER } : undefined}
          >
            <UINode
              presentational
              size="xxs"
              label=""
              className="size-7"
              color={definition?.color ?? 'node-color-seq-1'}
              shape={
                definition
                  ? resolveNodeShape(
                      definition,
                      node[entityAttributesProperty],
                      shapeSvgs,
                    )
                  : 'circle'
              }
            />
          </span>
        );
      })}
    </span>
  );
}
