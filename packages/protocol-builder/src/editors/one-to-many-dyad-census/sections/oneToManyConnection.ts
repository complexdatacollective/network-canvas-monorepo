import {
  edgeTypeAllowsFocalPair,
  type FocalRole,
  getFocalNodeTypes,
} from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';

export type OneToManySide = 'focal' | 'listed';

/** The edge type and role that a One-to-Many Dyad Census prompt connects by. */
export type OneToManyConnection = Readonly<{
  codebook: EdgeRulesCodebook;
  edgeType: string;
  /** The node types that can be at either end: the codebook's. */
  nodeTypes: readonly string[];
  focalRole: FocalRole;
}>;

export type OneToManySelection = Readonly<{
  focal: readonly string[];
  listed: readonly string[];
}>;

const other = (side: OneToManySide): OneToManySide =>
  side === 'focal' ? 'listed' : 'focal';

const allows = (
  { codebook, edgeType, focalRole }: OneToManyConnection,
  focalType: string,
  listedType: string,
) =>
  edgeTypeAllowsFocalPair(codebook, edgeType, focalType, listedType, focalRole);

/** Whether `type`, at `side`, can be connected to one of `others`. */
const hasPartner = (
  connection: OneToManyConnection,
  side: OneToManySide,
  type: string,
  others: readonly string[],
) =>
  others.some((otherType) =>
    side === 'focal'
      ? allows(connection, type, otherType)
      : allows(connection, otherType, type),
  );

/**
 * The node types that can be at each end of the connection, when the other
 * end may be any of the connection's node types. In codebook order.
 */
export const oneToManyCandidates = (
  connection: OneToManyConnection,
): OneToManySelection => {
  const { codebook, edgeType, nodeTypes, focalRole } = connection;
  const focal = getFocalNodeTypes(codebook, edgeType, nodeTypes, focalRole);
  return {
    focal,
    listed: nodeTypes.filter((type) =>
      hasPartner(connection, 'listed', type, focal),
    ),
  };
};

/**
 * Why `type` cannot be ticked at `side`: `'end'` when the edge type does not
 * allow it at that end with any of the connection's node types at the other end,
 * and `'partner'` when it allows none of the types ticked at the other end.
 * Undefined when it can be ticked. With nothing ticked at the other end, only
 * the end is judged.
 */
export const oneToManyUnavailability = (
  connection: OneToManyConnection,
  side: OneToManySide,
  type: string,
  selection: OneToManySelection,
): 'end' | 'partner' | undefined => {
  if (!oneToManyCandidates(connection)[side].includes(type)) return 'end';
  const others = selection[other(side)];
  return others.length === 0 || hasPartner(connection, side, type, others)
    ? undefined
    : 'partner';
};

const unique = (types: readonly string[]) => [...new Set(types)];

/**
 * A selection fitted to the connection after its edge type or role changed:
 * the types that still work are kept, and no type is added. While both sides
 * have types, each type kept on one side can be connected to a type on the
 * other. A side left with none drops nothing on the other side, so that
 * ticking a type there finds the other side as it was.
 */
export const fitOneToManySelection = (
  connection: OneToManyConnection,
  selection: OneToManySelection,
): OneToManySelection => {
  const candidates = oneToManyCandidates(connection);
  const keptFocal = unique(selection.focal).filter((type) =>
    candidates.focal.includes(type),
  );
  const keptListed = unique(selection.listed).filter((type) =>
    candidates.listed.includes(type),
  );
  const listed =
    keptFocal.length === 0
      ? keptListed
      : keptListed.filter((type) =>
          hasPartner(connection, 'listed', type, keptFocal),
        );
  const focal =
    listed.length === 0
      ? keptFocal
      : keptFocal.filter((type) =>
          hasPartner(connection, 'focal', type, listed),
        );
  return { focal, listed };
};

/**
 * The selection after the researcher changed the types at `changed`: each
 * type at the other side that can no longer be connected to a type at
 * `changed` is dropped. An emptied side drops nothing, so that ticking a type
 * there again finds the other side as it was.
 */
export const cascadeOneToManySelection = (
  connection: OneToManyConnection,
  changed: OneToManySide,
  selection: OneToManySelection,
): OneToManySelection => {
  const changedTypes = selection[changed];
  if (changedTypes.length === 0) return selection;
  const otherSide = other(changed);
  const kept = selection[otherSide].filter((type) =>
    hasPartner(connection, otherSide, type, changedTypes),
  );
  return { ...selection, [otherSide]: kept };
};

/**
 * The types of a selection that the connection leaves with nothing at the
 * other end, on each side.
 */
export const oneToManyTypesWithoutPartner = (
  connection: OneToManyConnection,
  selection: OneToManySelection,
): OneToManySelection => ({
  focal: selection.focal.filter(
    (type) => !hasPartner(connection, 'focal', type, selection.listed),
  ),
  listed: selection.listed.filter(
    (type) => !hasPartner(connection, 'listed', type, selection.focal),
  ),
});
