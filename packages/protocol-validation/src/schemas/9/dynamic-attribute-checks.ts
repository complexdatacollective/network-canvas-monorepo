import type { ValuesCodebook } from './codebook/values-codebook.ts';
import {
  definitionCycleOf,
  type DefinitionOwner,
  ownerDefinitionOf,
  ownerPath,
  valueNamesIn,
} from './definition-graph.ts';
import {
  type CodebookDynamicAttribute,
  type DynamicAttributeValue,
  isValueCases,
  type OptionValue,
  type ValueCases,
} from './dynamic-attributes.ts';
import { VALUE_TYPE_NAMES } from './dynamic-values.ts';
import { findOwnerFunctionProblems } from './function-validation.ts';
import { valueTypeFits } from './functions.ts';
import { ownerValueOf } from './owner-values.ts';
import { validateConditions } from './rule-validation.ts';
import { usedDefinitionsOf } from './used-definitions.ts';

type Path = readonly (string | number)[];

/**
 * What is wrong with a dynamic attribute:
 * - `valueMissing`, a value is not chosen yet;
 * - `valueUnknown`, a value that no longer exists;
 * - `valueOutOfScope`, a value that the owner's definitions cannot read;
 * - `valueType`, a value of another type;
 * - `valueIsLabel`, a Label;
 * - `cycle`, the dynamic attribute reads itself;
 * - `optionUnknown`, an option that is not one of its own;
 * - `conditionUnknown`, a condition that its owner does not have;
 * - `ruleInvalid`, a problem with a rule of a condition that it uses;
 * - `functionInvalid`, a problem with a function that it uses;
 * - `encryptedControl`, a parameter of such a function that decides what the
 *   function reads, and that reads an encrypted answer.
 */
export type DynamicAttributeProblemCode =
  | 'valueMissing'
  | 'valueUnknown'
  | 'valueOutOfScope'
  | 'valueType'
  | 'valueIsLabel'
  | 'cycle'
  | 'optionUnknown'
  | 'conditionUnknown'
  | 'ruleInvalid'
  | 'functionInvalid'
  | 'encryptedControl';

/**
 * A problem with a dynamic attribute. `path` is from its owner:
 * `['dynamicAttributes', id, …]`, `['conditions', conditionId, …]` or
 * `['functions', functionId, …]`.
 */
export type DynamicAttributeProblem = Readonly<{
  path: Path;
  code: DynamicAttributeProblemCode;
  message: string;
}>;

const REASON_CODES = {
  unknown: 'valueUnknown',
  outOfScope: 'valueOutOfScope',
  label: 'valueIsLabel',
} as const satisfies Record<string, DynamicAttributeProblemCode>;

/** The value of a dynamic attribute of any type. */
type AnyValue = DynamicAttributeValue | OptionValue;

const casePath = (index: number): Path => ['value', 'cases', index];

/** Each value and condition of a definition, with where it is in it. */
const partsOf = (
  definition: CodebookDynamicAttribute,
): Readonly<{
  values: readonly Readonly<{
    value: AnyValue;
    path: Path;
  }>[];
  conditions: readonly Readonly<{ conditionId: string; path: Path }>[];
}> => {
  if (definition.type === 'boolean') {
    const { conditionId } = definition;
    return { values: [], conditions: [{ conditionId, path: ['conditionId'] }] };
  }
  const value: AnyValue | ValueCases<AnyValue> = definition.value;
  if (!isValueCases(value)) {
    return { values: [{ value, path: ['value'] }], conditions: [] };
  }
  return {
    values: [
      ...value.cases.map((each, index) => ({
        value: each.value,
        path: [...casePath(index), 'value'],
      })),
      ...(value.otherwise === undefined
        ? []
        : [{ value: value.otherwise, path: ['value', 'otherwise'] }]),
    ],
    conditions: value.cases.map(({ conditionId }, index) => ({
      conditionId,
      path: [...casePath(index), 'conditionId'],
    })),
  };
};

/**
 * The problems of a definition itself: each value that it names is chosen,
 * exists, is one that its owner's definitions can read (`ownerValueOf`) and is
 * of its type; each option is one of its own; and each condition is one of its
 * owner's. Its cycles, and the problems of the conditions and functions that it
 * uses, are not among them: the check of a whole codebook reports each of those
 * once, for all the definitions that share it.
 */
export const findDynamicAttributeValueProblems = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
  id: string,
): readonly DynamicAttributeProblem[] => {
  const ownerDefinition = ownerDefinitionOf(codebook, owner);
  const dynamicAttributes = ownerDefinition?.dynamicAttributes ?? {};
  const definition = Object.hasOwn(dynamicAttributes, id)
    ? dynamicAttributes[id]
    : undefined;
  if (definition === undefined) return [];
  const problem = (
    path: Path,
    code: DynamicAttributeProblemCode,
    message: string,
  ): DynamicAttributeProblem => ({
    path: ['dynamicAttributes', id, ...path],
    code,
    message,
  });
  const { values, conditions } = partsOf(definition);
  return [
    ...conditions.flatMap(({ conditionId, path }) =>
      Object.hasOwn(ownerDefinition?.conditions ?? {}, conditionId)
        ? []
        : [
            problem(
              path,
              'conditionUnknown',
              'This dynamic attribute uses rules that no longer exist.',
            ),
          ],
    ),
    ...values.flatMap(({ value, path }): DynamicAttributeProblem[] => {
      if ('option' in value) {
        const known =
          definition.type === 'categorical' &&
          definition.options.some((option) => option.id === value.option);
        return known
          ? []
          : [
              problem(
                [...path, 'option'],
                'optionUnknown',
                'The value of this dynamic attribute is not one of its own options.',
              ),
            ];
      }
      if (!('value' in value)) return [];
      const at = [...path, 'value'];
      if (value.value === '') {
        return [
          problem(
            at,
            'valueMissing',
            'Choose the value of this dynamic attribute.',
          ),
        ];
      }
      const read = ownerValueOf(codebook, owner, value.value);
      if ('problem' in read) {
        return [
          problem(
            at,
            REASON_CODES[read.reason],
            `This dynamic attribute ${read.problem}.`,
          ),
        ];
      }
      if (
        definition.type === 'boolean' ||
        definition.type === 'categorical' ||
        valueTypeFits(read.type, definition.type)
      ) {
        return [];
      }
      return [
        problem(
          at,
          'valueType',
          `The value of this dynamic attribute must be ${VALUE_TYPE_NAMES[definition.type]}.`,
        ),
      ];
    }),
  ];
};

/**
 * Every problem with the dynamic attribute `id` of `owner`, as the editor of
 * one shows them; the caller gives a codebook that has the draft in place:
 * those of the definition itself (`findDynamicAttributeValueProblems`), that it
 * reads itself, and those of the conditions and functions of its owner that it
 * uses, directly or through each other. The problems of another dynamic
 * attribute that it reads are not among them.
 */
export const findDynamicAttributeProblems = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
  id: string,
): readonly DynamicAttributeProblem[] => {
  const ownerDefinition = ownerDefinitionOf(codebook, owner);
  const dynamicAttributes = ownerDefinition?.dynamicAttributes ?? {};
  const definition = Object.hasOwn(dynamicAttributes, id)
    ? dynamicAttributes[id]
    : undefined;
  if (ownerDefinition === undefined || definition === undefined) return [];
  const used = usedDefinitionsOf(ownerDefinition, valueNamesIn(definition));
  const cycle = definitionCycleOf(codebook, {
    owner,
    kind: 'dynamicAttribute',
    id,
  });
  const ruleProblems: DynamicAttributeProblem[] = [];
  const conditions = Object.fromEntries(
    Object.entries(ownerDefinition.conditions ?? {}).filter(([conditionId]) =>
      used.conditions.has(conditionId),
    ),
  );
  validateConditions(conditions, {
    codebook,
    owner: { kind: 'codebook', owner },
    functions: ownerDefinition.functions,
    path: ['conditions'],
    addIssue: ({ path, message }) => {
      ruleProblems.push({ path, code: 'ruleInvalid', message });
    },
  });
  return [
    ...findDynamicAttributeValueProblems(codebook, owner, id),
    ...(cycle === undefined
      ? []
      : [
          {
            path: cycle.at.slice(ownerPath(owner).length),
            code: 'cycle' as const,
            message: cycle.message,
          },
        ]),
    ...ruleProblems,
    ...findOwnerFunctionProblems(codebook, owner).filter(
      ({ path: [, functionId] }) =>
        typeof functionId === 'string' && used.functions.has(functionId),
    ),
  ];
};
