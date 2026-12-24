import { createSelector } from '@reduxjs/toolkit';

import {
  type DynamicAttributeUse,
  dynamicAttributeUses,
} from '@codaco/protocol-builder/codebook/dynamicAttributeUses';
import type { Codebook } from '@codaco/protocol-validation';

import { getProtocol } from '../protocol';

const NO_USES: ReadonlyMap<string, readonly DynamicAttributeUse[]> = new Map();

/**
 * What uses each dynamic attribute of the codebook, by its id; one that is not
 * listed is not used. The same places refuse its deletion in the editor of its
 * owner.
 */
export const getDynamicAttributeUses = createSelector(
  [getProtocol],
  (protocol) => (protocol ? dynamicAttributeUses(protocol) : NO_USES),
);

/** The id and the name of every dynamic attribute of the codebook. */
export const dynamicAttributeNames = ({
  node,
  edge,
  ego,
  interview,
}: Codebook): readonly Readonly<{ id: string; name: string }>[] =>
  [
    ego,
    ...Object.values(node ?? {}),
    ...Object.values(edge ?? {}),
    interview,
  ].flatMap((owner) =>
    Object.entries(owner?.dynamicAttributes ?? {}).map(([id, { name }]) => ({
      id,
      name,
    })),
  );
