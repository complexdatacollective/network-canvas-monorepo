import {
  type Codebook,
  collectDynamicAttributeReferences,
  type DefinitionRef,
  definitionReads,
  labelRef,
} from '@codaco/protocol-validation';

import type { CodebookSubject } from '../protocol-context.ts';

/**
 * One place that reads a dynamic attribute directly:
 * - `stage`, a stage: its text, a condition, a function, its skip logic, or a
 *   filter of its own, of a side panel or of a preset;
 * - `interfaceText`, the interface text of the protocol, which belongs to no
 *   stage;
 * - `label`, the Label of the node type `type`, whose name is `name`;
 * - `dynamicAttribute`, another dynamic attribute, of any owner.
 *
 * What a condition or a function of a codebook owner reads is read by the
 * dynamic attributes and the Label that use it.
 */
export type DynamicAttributeUse =
  | Readonly<{ kind: 'stage'; id: string; label: string }>
  | Readonly<{ kind: 'interfaceText' }>
  | Readonly<{ kind: 'label'; type: string; name: string }>
  | Readonly<{
      kind: 'dynamicAttribute';
      owner: CodebookSubject;
      id: string;
      name: string;
    }>;

/** The part of a protocol that can read a dynamic attribute. */
type UsesProtocol = Readonly<{
  codebook: Readonly<Codebook>;
  stages: readonly Readonly<{ id: string; label: string }>[];
  interfaceText?: unknown;
}>;

/** The dynamic attributes of `owner`, as places of their own. */
const owned = (
  owner: CodebookSubject,
  dynamicAttributes: Readonly<Record<string, { name: string }>> | undefined,
) =>
  Object.entries(dynamicAttributes ?? {}).map(([id, { name }]) => ({
    ref: { owner, kind: 'dynamicAttribute', id } as const,
    use: { kind: 'dynamicAttribute', owner, id, name } as const,
  }));

/** The definitions of the codebook that are places of their own. */
const definitionPlaces = (
  codebook: Readonly<Codebook>,
): Readonly<{ ref: DefinitionRef; use: DynamicAttributeUse }>[] => {
  return [
    ...Object.entries(codebook.node ?? {}).flatMap(([type, definition]) => [
      {
        ref: labelRef(type),
        use: { kind: 'label', type, name: definition.name } as const,
      },
      ...owned({ entity: 'node', type }, definition.dynamicAttributes),
    ]),
    ...Object.entries(codebook.edge ?? {}).flatMap(([type, definition]) =>
      owned({ entity: 'edge', type }, definition.dynamicAttributes),
    ),
    ...owned({ entity: 'ego' }, codebook.ego?.dynamicAttributes),
    ...owned({ entity: 'interview' }, codebook.interview?.dynamicAttributes),
  ];
};

/**
 * The ids of the dynamic attributes that a definition reads directly, or
 * through the conditions and functions of its owner, but not through another
 * dynamic attribute.
 */
const dynamicAttributesReadBy = (
  codebook: Readonly<Codebook>,
  definition: DefinitionRef,
): ReadonlySet<string> => {
  const read = new Set<string>();
  const functions = new Set<string>();
  const pending = [...definitionReads(codebook, definition)];
  for (let next = pending.shift(); next !== undefined; next = pending.shift()) {
    if (next.kind !== 'definition') continue;
    const { ref } = next;
    if (ref.kind === 'dynamicAttribute') read.add(ref.id);
    if (ref.kind === 'function' && !functions.has(ref.id)) {
      functions.add(ref.id);
      pending.push(...definitionReads(codebook, ref));
    }
  }
  return read;
};

/**
 * Every dynamic attribute that something reads, by id, with the places that
 * read it (`DynamicAttributeUse`): stages first, in their order, then the
 * interface text, then the codebook. A rule that only tests whether it has an
 * answer reads it too. A dynamic attribute that is not listed can be deleted.
 *
 * An editor gives the codebook with its draft in place, so that a use that was
 * just removed does not count.
 */
export const dynamicAttributeUses = (
  protocol: UsesProtocol,
): ReadonlyMap<string, readonly DynamicAttributeUse[]> => {
  const { codebook, stages } = protocol;
  const uses = new Map<string, Map<string, DynamicAttributeUse>>();
  const add = (id: string, place: string, use: DynamicAttributeUse) => {
    const places = uses.get(id) ?? new Map<string, DynamicAttributeUse>();
    places.set(place, use);
    uses.set(id, places);
  };
  const references = collectDynamicAttributeReferences(protocol);
  for (const { dynamicAttributeId, path } of references) {
    const [part, index] = path;
    const stage =
      part === 'stages' && typeof index === 'number'
        ? stages[index]
        : undefined;
    if (stage !== undefined) {
      const { id, label } = stage;
      add(dynamicAttributeId, `stage ${id}`, { kind: 'stage', id, label });
    }
  }
  for (const { dynamicAttributeId, path } of references) {
    if (path[0] === 'interfaceText') {
      add(dynamicAttributeId, 'interfaceText', { kind: 'interfaceText' });
    }
  }
  for (const { ref, use } of definitionPlaces(codebook)) {
    for (const id of dynamicAttributesReadBy(codebook, ref)) {
      // One that reads itself, which the schema refuses, can be deleted.
      if (use.kind === 'dynamicAttribute' && use.id === id) continue;
      add(id, JSON.stringify(ref), use);
    }
  }
  return new Map([...uses].map(([id, places]) => [id, [...places.values()]]));
};
