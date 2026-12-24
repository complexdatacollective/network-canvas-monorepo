import {
  codebookTextOf,
  definitionKeysIn,
  dynamicAttributeValueNames,
  dynamicValueReferencesIn,
  LABEL_DEFINITION_KEY,
  type LocalizedString,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import { memoizeByProtocol } from './memoizeByProtocol.ts';

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/** The dynamic attribute `id` of an entity type, as it is stored. */
export const dynamicAttributeOf = (
  entityDefinition: EntityDefinition,
  id: string,
):
  | Readonly<{ name: string; description?: string; text: LocalizedString }>
  | undefined => {
  // A node type's Label is stored as its `label`, and has no name of its
  // own to edit.
  if (id === LABEL_DEFINITION_KEY) {
    return { name: '', text: codebookTextOf(entityDefinition.label) };
  }
  const stored = recordOf(entityDefinition.dynamicAttributes)[id];
  if (!isRecord(stored)) return undefined;
  return {
    name: typeof stored.name === 'string' ? stored.name : '',
    ...(typeof stored.description === 'string' && {
      description: stored.description,
    }),
    text: isRecord(stored.text)
      ? Object.fromEntries(
          Object.entries(stored.text).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      : {},
  };
};

/** The dynamic attributes of the entity type, by name. */
export const dynamicAttributesOf = (draft: EntityDefinition) =>
  Object.keys(recordOf(draft.dynamicAttributes))
    .flatMap((id) => {
      const dynamicAttribute = dynamicAttributeOf(draft, id);
      return dynamicAttribute === undefined
        ? []
        : [{ id, ...dynamicAttribute }];
    })
    .toSorted((first, second) => first.name.localeCompare(second.name));

/** Whether `names` include the dynamic attribute `id`, by any role. */
const namesDynamicAttribute = (names: readonly string[], id: string) =>
  names.some((name) => {
    const parsed = parseDynamicValueName(name);
    return parsed?.kind === 'dynamicAttribute' && parsed.id === id;
  });

/**
 * The value names in every string of a stage: the names that its text
 * shows (`dynamicValueReferencesIn`), and a string that is itself a name,
 * such as the value that a stage's use of a function reads. Names are
 * parsed rather than searched for, because a name writes an id with
 * underscores for its hyphens.
 */
const valueNamesIn = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [
      value,
      ...(value.includes('{')
        ? dynamicValueReferencesIn(value).map(({ name }) => name)
        : []),
    ];
  }
  if (Array.isArray(value)) return value.flatMap(valueNamesIn);
  return isRecord(value) ? Object.values(value).flatMap(valueNamesIn) : [];
};

/**
 * Where text shows the dynamic attribute `id`: the stages whose text names
 * it (by any role: its id is unique in the protocol), the entity type's
 * Label, and its other dynamic attributes, as the type is being edited.
 * The uses of functions that read it, directly or through other functions,
 * are counted with the text that shows them (`definitionKeysIn`).
 */
export const placesShowing = (
  draft: EntityDefinition,
  self: 'node' | 'edge' | 'ego',
  stages: readonly Readonly<{ id: string; label: string }>[],
  id: string,
): Readonly<{
  stages: readonly Readonly<{ id: string; label: string }>[];
  label: boolean;
  dynamicAttributes: readonly string[];
}> => {
  const owner = { self, functions: draft.functions };
  const shows = (definition: unknown) =>
    definitionKeysIn(dynamicAttributeValueNames(definition), owner).includes(
      id,
    );
  return {
    stages: stages.filter((stage) =>
      namesDynamicAttribute(valueNamesIn(stage), id),
    ),
    label: Object.hasOwn(draft, LABEL_DEFINITION_KEY) && shows(draft.label),
    dynamicAttributes: dynamicAttributesOf(draft).flatMap((other) =>
      other.id !== id && shows(other.text) ? [other.name] : [],
    ),
  };
};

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
export const dynamicAttributeUsesOf = memoizeByProtocol(
  (protocol): ReadonlyMap<string, DynamicAttributeUse> => {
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
