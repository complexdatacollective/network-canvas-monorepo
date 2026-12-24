import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  readOwnProperty,
  writeOwnProperty,
} from '@codaco/shared-consts';

import { withoutSoftHyphens } from '../FamilyPedigree/generatedLabels';
import type { relationshipWrites } from '../FamilyPedigree/relationshipToParticipant';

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
    const name = words === undefined ? undefined : withoutSoftHyphens(words);
    const writesName =
      name !== undefined && readOwnProperty(stored, nameAttribute) !== name;
    const write = writes.get(id);
    if (!writesName && write === undefined) return node;

    const attributes = { ...stored };
    if (writesName) writeOwnProperty(attributes, nameAttribute, name);
    if (relationship !== undefined && write !== undefined) {
      if (write.relationship === undefined) {
        delete attributes[relationship.attribute];
      } else {
        writeOwnProperty(attributes, relationship.attribute, [
          write.relationship,
        ]);
      }
    }
    return { ...node, [entityAttributesProperty]: attributes };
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
