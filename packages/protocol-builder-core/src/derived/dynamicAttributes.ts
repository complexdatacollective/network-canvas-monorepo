import {
  type Codebook,
  collectDynamicAttributeReferences,
  definitionOwnersOf,
  type DefinitionOwner,
  type DefinitionRead,
  definitionReads,
  type DefinitionRef,
  labelRef,
  ownerDefinitionOf,
  ownerPath,
  parseDynamicValueName,
  storedDefinition,
  valueNamesIn,
} from '@codaco/protocol-validation';

import { memoizeByProtocol } from './memoizeByProtocol.ts';

/**
 * One place that reads a dynamic attribute directly:
 * - `stage`, a stage: its text, a condition, a function, its skip logic, a
 *   filter of its own, of a side panel or of a preset, or a sort rule;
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
      owner: DefinitionOwner;
      id: string;
      name: string;
    }>;

/** A definition of the codebook that reads something: a Label or a dynamic attribute. */
export type DefinitionUse = Extract<
  DynamicAttributeUse,
  { kind: 'label' | 'dynamicAttribute' }
>;

/** The part of a protocol that can read a dynamic attribute. */
type UsesProtocol = Readonly<{
  codebook: Readonly<Codebook>;
  stages: readonly Readonly<{ id: string; label: string }>[];
  interfaceText?: unknown;
}>;

/** The definitions of the codebook that are places of their own. */
const definitionPlaces = (
  codebook: Readonly<Codebook>,
): Readonly<{ ref: DefinitionRef; use: DefinitionUse }>[] =>
  definitionOwnersOf(codebook).flatMap((owner) => {
    const definition = ownerDefinitionOf(codebook, owner);
    const dynamicAttributes = Object.entries(
      definition?.dynamicAttributes ?? {},
    ).map(([id, { name }]) => ({
      ref: { owner, kind: 'dynamicAttribute', id } as const,
      use: { kind: 'dynamicAttribute', owner, id, name } as const,
    }));
    if (owner.entity !== 'node') return dynamicAttributes;
    const { type } = owner;
    const use = { kind: 'label', type, name: definition?.name ?? '' } as const;
    return [{ ref: labelRef(type), use }, ...dynamicAttributes];
  });

/**
 * What a definition reads directly, or through the conditions and functions of
 * its owner, but not through another dynamic attribute.
 */
const ownReadsOf = (
  codebook: Readonly<Codebook>,
  definition: DefinitionRef,
): readonly DefinitionRead[] => {
  const functions = new Set<string>();
  const reads = [...definitionReads(codebook, definition)];
  // The list grows as it is read: each function adds what it reads.
  for (const read of reads) {
    if (read.kind !== 'definition') continue;
    const { ref } = read;
    if (ref.kind === 'function' && !functions.has(ref.id)) {
      functions.add(ref.id);
      reads.push(...definitionReads(codebook, ref));
    }
  }
  return reads;
};

/** The ids of the dynamic attributes among what a definition reads itself. */
const dynamicAttributesReadBy = (
  codebook: Readonly<Codebook>,
  definition: DefinitionRef,
): ReadonlySet<string> =>
  new Set(
    ownReadsOf(codebook, definition).flatMap((read) =>
      read.kind === 'definition' && read.ref.kind === 'dynamicAttribute'
        ? [read.ref.id]
        : [],
    ),
  );

type CodebookPath = readonly (string | number)[];

/**
 * Where a definition is written, and everything that it uses, from the
 * codebook. A condition is one of them even where its rules read no value,
 * such as a rule that only asks whether there is a node of a type.
 */
const pathsUsedBy = (
  codebook: Readonly<Codebook>,
  definition: DefinitionRef,
): readonly CodebookPath[] => {
  const [stored, path] = storedDefinition(codebook, definition);
  return [
    path,
    ...valueNamesIn(stored).flatMap((name) => {
      const parsed = parseDynamicValueName(name);
      return parsed?.kind === 'condition'
        ? [[...ownerPath(definition.owner), 'conditions', parsed.conditionId]]
        : [];
    }),
    ...ownReadsOf(codebook, definition).map((read) => read.path),
  ];
};

/**
 * The part of an owner that `path` (from the codebook) is in, as a key: its
 * Label, or one of its dynamic attributes, conditions or functions.
 */
const partKey = (path: CodebookPath): string => {
  const inOwner = path[0] === 'node' || path[0] === 'edge' ? 2 : 1;
  return JSON.stringify(
    path.slice(0, inOwner + (path[inOwner] === 'label' ? 1 : 2)),
  );
};

/** The definitions that use each part of the codebook's owners, by `partKey`. */
const usesByPart = new WeakMap<
  Readonly<Codebook>,
  ReadonlyMap<string, ReadonlySet<DefinitionUse>>
>();

const usesByPartOf = (codebook: Readonly<Codebook>) => {
  const known = usesByPart.get(codebook);
  if (known !== undefined) return known;
  const uses = new Map<string, Set<DefinitionUse>>();
  for (const { ref, use } of definitionPlaces(codebook)) {
    for (const path of pathsUsedBy(codebook, ref)) {
      const key = partKey(path);
      uses.set(key, (uses.get(key) ?? new Set()).add(use));
    }
  }
  usesByPart.set(codebook, uses);
  return uses;
};

/**
 * The Labels and dynamic attributes that something at `path` (from the
 * codebook) belongs to: the definition that it is written in, or every one
 * that uses the condition or the function that it is written in. None for a
 * path anywhere else in the codebook.
 */
export const definitionsUsing = (
  codebook: Readonly<Codebook>,
  path: CodebookPath,
): readonly DefinitionUse[] => [
  ...(usesByPartOf(codebook).get(partKey(path)) ?? []),
];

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

/** `dynamicAttributeUses` of a whole protocol, worked out once for each. */
export const dynamicAttributeUsesOf = memoizeByProtocol(dynamicAttributeUses);

/** The id and the name of every dynamic attribute of the codebook. */
export const dynamicAttributeNames = (
  codebook: Codebook,
): readonly Readonly<{ id: string; name: string }>[] =>
  definitionOwnersOf(codebook).flatMap((owner) =>
    Object.entries(
      ownerDefinitionOf(codebook, owner)?.dynamicAttributes ?? {},
    ).map(([id, { name }]) => ({ id, name })),
  );
