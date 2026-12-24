import {
  codebookTextOf,
  definitionKeysIn,
  dynamicAttributeValueNames,
  dynamicValueReferencesIn,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import type { DynamicAttributeDraft } from '../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../protocol-context.ts';

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/** The dynamic attribute `id` of an entity type, as it is stored. */
export const dynamicAttributeOf = (
  entityDefinition: EntityDefinition,
  id: string,
): DynamicAttributeDraft | undefined => {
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
  self: CodebookSubject['entity'],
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
