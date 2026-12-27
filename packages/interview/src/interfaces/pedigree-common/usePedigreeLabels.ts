'use client';

import { useMemo } from 'react';

import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { useNodeLabelsIn } from '../Anonymisation/useNodeLabel';
import { withoutSoftHyphens } from '../FamilyPedigree/generatedLabels';
import type { Family, PedigreeConfig } from '../FamilyPedigree/model';
import { relationshipWrites } from '../FamilyPedigree/relationshipToParticipant';
import { nodesAsSaved, withBreaksOf } from './asSaved';

/**
 * What a pedigree shows for each person: their node type's Label, as on every
 * other stage, read from the network as going on from the Family Pedigree would
 * save it (`nodesAsSaved`). Someone without a name therefore has the words that
 * stand in for it in their name attribute, and the Label shows them before
 * anything is written.
 *
 * `family` and `config` are null where the stage has no family to draw.
 */
export function usePedigreeLabels({
  family,
  nodes,
  edges,
  config,
  unnamed,
  fillsRelationships,
}: Readonly<{
  /** The family as it is drawn. */
  family: Family | null;
  /**
   * The nodes and edges of the whole network as it is drawn, so that Node
   * number and counts are the same here as on every other stage.
   */
  nodes: readonly NcNode[];
  edges: readonly NcEdge[];
  config: Pick<
    PedigreeConfig,
    'personType' | 'nameAttribute' | 'relationshipToParticipantAttribute'
  > | null;
  /** The words for everyone whose name cannot be read (`wordsForUnnamed`). */
  unnamed: ReadonlyMap<string, string>;
  /**
   * Whether each person's relationship to the participant is filled in too, as
   * the Family Pedigree saves it on leaving. A later stage reads it as stored.
   */
  fillsRelationships: boolean;
}>): Readonly<{
  /** What each symbol shows, with break points; it may be blank. */
  labels: ReadonlyMap<string, string>;
  /**
   * What sentences and accessible names start from: the Label or, where it is
   * blank, the person's name or the words that stand in for it.
   */
  spoken: ReadonlyMap<string, string>;
}> {
  const network = useMemo(() => {
    if (family === null || config === null) return { nodes, edges };
    const attribute = config.relationshipToParticipantAttribute;
    return {
      nodes: nodesAsSaved(nodes, {
        nameAttribute: config.nameAttribute,
        unnamed,
        ...(fillsRelationships &&
          attribute !== undefined && {
            relationship: {
              attribute,
              writes: relationshipWrites(nodes, family, config, attribute),
            },
          }),
      }),
      edges,
    };
  }, [family, nodes, edges, config, unnamed, fillsRelationships]);

  const people = useMemo(
    () =>
      network.nodes.filter(
        (node) => family?.byId.has(node[entityPrimaryKeyProperty]) === true,
      ),
    [network, family],
  );
  const read = useNodeLabelsIn(people, network);

  return useMemo(() => {
    const labels = new Map<string, string>();
    const spoken = new Map<string, string>();
    for (const person of family?.people ?? []) {
      const label = read.get(person.id) ?? '';
      const words = unnamed.get(person.id);
      labels.set(person.id, withBreaksOf(label, words));
      spoken.set(
        person.id,
        label === ''
          ? (person.name ?? withoutSoftHyphens(words ?? ''))
          : withoutSoftHyphens(label),
      );
    }
    return { labels, spoken };
  }, [family, read, unnamed]);
}
