import type { PedigreeRelationshipToParticipant } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  readOwnProperty,
  type VariableValue,
  writeOwnProperty,
} from '@codaco/shared-consts';

import { withoutSoftHyphens } from '../FamilyPedigree/generatedLabels';
import type { relationshipWrites } from '../FamilyPedigree/relationshipToParticipant';

type SavedRelationship = Readonly<{
  attribute: string;
  value: PedigreeRelationshipToParticipant | undefined;
}>;

/**
 * One person's `attributes` with the answers that leaving the Family Pedigree
 * would save: `words`, without soft hyphens, as their name, and `relationship`
 * as their relationship to the participant, which is cleared where its `value`
 * is undefined. Without `words` the name is kept, and without `relationship`
 * the stored relationship is.
 */
export function attributesAsSaved<Value>(
  attributes: Readonly<Record<string, Value>>,
  {
    nameAttribute,
    words,
    relationship,
  }: Readonly<{
    nameAttribute: string;
    words: string | undefined;
    relationship: SavedRelationship | undefined;
  }>,
): Record<string, Value | VariableValue> {
  const saved: Record<string, Value | VariableValue> = { ...attributes };
  if (words !== undefined) {
    writeOwnProperty(saved, nameAttribute, withoutSoftHyphens(words));
  }
  if (relationship?.value !== undefined) {
    writeOwnProperty(saved, relationship.attribute, [relationship.value]);
  } else if (relationship !== undefined) {
    delete saved[relationship.attribute];
  }
  return saved;
}

/**
 * `nodes` with the answers that leaving the Family Pedigree would save: as the
 * name of everyone in `unnamed`, the words that stand in for it, and, where the
 * stage records each person's relationship to the participant, its code. Someone
 * whose name cannot be read has the words here too, although leaving saves none
 * for them, so that they are shown by words rather than by a lock.
 *
 * Nothing here is written to the interview. A node that nothing changes is the
 * same object.
 */
export function nodesAsSaved(
  nodes: readonly NcNode[],
  {
    nameAttribute,
    unnamed,
    relationship,
  }: Readonly<{
    nameAttribute: string;
    /** From `wordsForUnnamed`; soft hyphens are removed here. */
    unnamed: ReadonlyMap<string, string>;
    relationship?: Readonly<{
      attribute: string;
      writes: ReturnType<typeof relationshipWrites>;
    }>;
  }>,
): NcNode[] {
  const writes = new Map(
    relationship?.writes.map((write) => [write.personId, write]),
  );
  return nodes.map((node) => {
    const id = node[entityPrimaryKeyProperty];
    const stored = node[entityAttributesProperty];
    const words = unnamed.get(id);
    const writesName =
      words !== undefined &&
      readOwnProperty(stored, nameAttribute) !== withoutSoftHyphens(words);
    const write = writes.get(id);
    if (!writesName && write === undefined) return node;

    return {
      ...node,
      [entityAttributesProperty]: attributesAsSaved(stored, {
        nameAttribute,
        words,
        // Someone without a write already has the right relationship.
        relationship:
          relationship === undefined || write === undefined
            ? undefined
            : { attribute: relationship.attribute, value: write.relationship },
      }),
    };
  });
}

/**
 * `label` with the soft hyphens of `words` wherever it contains them, so that
 * a long kinship word in it can break inside a symbol.
 */
export function withBreaksOf(label: string, words: string | undefined): string {
  if (words === undefined) return label;
  const plain = withoutSoftHyphens(words);
  if (plain === '' || plain === words) return label;
  // A replacer function, because words can contain `$`.
  return label.replaceAll(plain, () => words);
}
