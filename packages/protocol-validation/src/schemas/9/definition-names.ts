import { isRecord } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import { isDynamicAttributeType } from './dynamic-attributes.ts';
import { dynamicValueNameFor } from './dynamic-value-names.ts';
import { heldTranslations } from './localized-string.ts';

type Path = readonly (string | number)[];

/** A name that a definition writes, with where in the definition it is. */
type WrittenName = Readonly<{ name: string; path: Path }>;

const conditionName = (conditionId: unknown, path: Path): WrittenName[] =>
  typeof conditionId === 'string'
    ? [{ name: dynamicValueNameFor({ kind: 'condition', conditionId }), path }]
    : [];

/** The name in `{ value: <name> }`; a fixed value and an option have none. */
const namedValue = (value: unknown, path: Path): WrittenName[] =>
  isRecord(value) && typeof value.value === 'string' && value.value !== ''
    ? [{ name: value.value, path: [...path, 'value'] }]
    : [];

const isDynamicAttribute = (
  definition: Readonly<Record<string, unknown>>,
): boolean =>
  Object.hasOwn(definition, 'type') && isDynamicAttributeType(definition.type);

/**
 * The names that a definition writes, in the order in which it writes them. A
 * definition that is still being edited may lack any part of it.
 */
export const writtenNames = (definition: unknown): WrittenName[] => {
  if (!isRecord(definition)) return [];
  if (!isDynamicAttribute(definition)) {
    return Object.entries(heldTranslations(definition)).flatMap(
      ([locale, message]) =>
        dynamicValueNamesIn(message).map((name) => ({ name, path: [locale] })),
    );
  }
  if (definition.type === 'boolean') {
    return conditionName(definition.conditionId, ['conditionId']);
  }
  const { value } = definition;
  if (!isRecord(value)) return [];
  if (!('cases' in value)) return namedValue(value, ['value']);
  const cases: readonly unknown[] = Array.isArray(value.cases)
    ? value.cases
    : [];
  return [
    ...cases.flatMap((each, index) => {
      if (!isRecord(each)) return [];
      const path = ['value', 'cases', index];
      return [
        ...conditionName(each.conditionId, [...path, 'conditionId']),
        ...namedValue(each.value, [...path, 'value']),
      ];
    }),
    ...namedValue(value.otherwise, ['value', 'otherwise']),
  ];
};

/**
 * The names that one stored definition (a `CodebookDynamicAttribute` or a
 * `Label`) writes, each once: the names of values,
 * and `condition_<id>` for each condition that decides a case or a version.
 * Read leniently, as a definition that is still being edited has it.
 */
export const valueNamesIn = (definition: unknown): readonly string[] => [
  ...new Set(writtenNames(definition).map(({ name }) => name)),
];
