import { createSelector } from '@reduxjs/toolkit';

import {
  dynamicAttributesOf,
  placesShowing,
} from '@codaco/protocol-builder/codebook/dynamicAttributeUses';

import { getProtocol } from '../protocol';

type DynamicAttributeUse = Readonly<{
  id: string;
  name: string;
  places: ReturnType<typeof placesShowing>;
  /** Whether anything shows it. */
  inUse: boolean;
}>;

/**
 * Every dynamic attribute of the codebook except the node types' Labels, by
 * id, with the places that show it. The same places refuse its deletion in
 * the editor of its type.
 */
export const getDynamicAttributeUses = createSelector(
  [getProtocol],
  (protocol): ReadonlyMap<string, DynamicAttributeUse> => {
    if (!protocol) return new Map();
    const { codebook, stages } = protocol;
    const owners = [
      ...(codebook.ego ? [['ego', codebook.ego] as const] : []),
      ...Object.values(codebook.node ?? {}).map(
        (definition) => ['node', definition] as const,
      ),
      ...Object.values(codebook.edge ?? {}).map(
        (definition) => ['edge', definition] as const,
      ),
    ];
    return new Map(
      owners.flatMap(([entity, definition]) =>
        dynamicAttributesOf(definition).map(({ id, name }) => {
          const places = placesShowing(definition, entity, stages, id);
          return [
            id,
            {
              id,
              name,
              places,
              inUse:
                places.label ||
                places.stages.length > 0 ||
                places.dynamicAttributes.length > 0,
            },
          ] as const;
        }),
      ),
    );
  },
);
