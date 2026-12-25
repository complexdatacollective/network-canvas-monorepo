import { isEqual } from 'es-toolkit';

import {
  type CodebookDynamicAttribute,
  createConditionId,
  type DateValue,
  isDynamicAttributeType,
  type DynamicAttributeType,
  type DynamicAttributeValue,
  type FunctionParameterDefinition,
  isValueCases,
  type NamedValue,
  type NumberValue,
  type OptionValue as StoredOption,
  type ValueCases,
} from '@codaco/protocol-validation';
import { isRecord, normalizeCodebookName } from '@codaco/shared-consts';

import type { TextDefinitions } from '../../fields/dynamicText/editorEnvironment.ts';
import { functionsOf } from '../../fields/dynamicText/functionCatalog.ts';
import {
  functionIdOf,
  functionPillDataOf,
  functionValueName,
  nestedIdOf,
  pillDataFor,
  pillUses,
  storedParameterValue,
  type ValueDraft,
} from '../../fields/dynamicText/functionDraft.ts';
import { pastedPill } from '../../fields/dynamicText/functionPill.ts';
import { parameterProblemOf } from '../../fields/dynamicText/functionProblems.ts';
import { newConditionVersion } from '../../fields/dynamicText/logicModel.ts';
import {
  isOptionList,
  type OptionValue,
} from '../../form/arrayFields/Options.tsx';
import { conditionIn } from '../../localization/conditionText.ts';
import {
  type ConditionVersionMeta,
  conditionVersionKey,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';
import type { DynamicAttributeResult } from '../../localization/useCodebookDynamicAttributes.ts';
import { recordOf } from '../codebookOwners.ts';

/**
 * The form of a dynamic attribute (`DynamicAttributeEditor`): the values of its
 * fields, read from the attribute as it is stored, and written back to it.
 * Each value of the form is complete in itself: a value has the functions that
 * give it, and cases have the conditions and functions of their rules. The
 * owner's own conditions and functions are only changed by saving.
 */

/** The types whose value is chosen from a list, and can depend on rules. */
export type ValueType = Extract<
  DynamicAttributeType,
  'text' | 'number' | 'datetime'
>;

/** The choice, for “Otherwise”, that the attribute has no value. */
export type NoValue = Readonly<{ none: true }>;

/** What one case gives: a value, or an option of a Categorical by its id. */
export type ValueOutcome = ValueDraft | NoValue;
export type OptionOutcome = Readonly<{ option: string }> | NoValue;

/** Cases that rules choose between, with what each gives, by its key. */
export type CasesDraft<Outcome> = TextDefinitions &
  Readonly<{
    conditionVersions: readonly ConditionVersionMeta[];
    outcomes: Readonly<Record<string, Outcome>>;
  }>;

/** The rules of a Boolean: the condition that is met when it is true. */
export type BooleanDraft = TextDefinitions & Readonly<{ conditionId: string }>;

/** The names of the form's fields. Each type has fields of its own. */
export const VALUE_FIELDS = {
  text: ['textByRules', 'textValue', 'textCases'],
  number: ['numberByRules', 'numberValue', 'numberCases'],
  boolean: ['rules'],
  datetime: ['datetimeByRules', 'datetimeValue', 'datetimeCases'],
  categorical: ['options', 'optionCases'],
} as const satisfies Record<DynamicAttributeType, readonly string[]>;

export const FORM_FIELDS = [
  'name',
  'type',
  'description',
  ...Object.values(VALUE_FIELDS).flat(),
] as const;

export type FormField = (typeof FORM_FIELDS)[number];
export type AttributeForm = Readonly<Partial<Record<FormField, unknown>>>;

/**
 * The value of an attribute of each type, as the parameter of a function that
 * takes the same values, so that one control chooses both.
 */
export const VALUE_PARAMETERS: Readonly<
  Record<ValueType, FunctionParameterDefinition>
> = {
  text: {
    key: 'value',
    label: 'Value',
    literals: [],
    values: 'text',
    effect: 'subject',
  },
  number: {
    key: 'value',
    label: 'Value',
    literals: ['number'],
    values: 'number',
    effect: 'subject',
  },
  datetime: {
    key: 'value',
    label: 'Value',
    literals: ['date'],
    values: 'datetime',
    effect: 'subject',
  },
};

/** A value that has not been chosen. */
export const UNCHOSEN: ValueDraft = Object.freeze({
  uses: {},
  value: { value: '' },
});

/** Whether anything has been chosen for a value. */
export const isChosen = ({ value }: ValueDraft): boolean =>
  !isEqual(value, UNCHOSEN.value);

export const isNoValue = (outcome: unknown): outcome is NoValue =>
  isRecord(outcome) && outcome.none === true;

// The fields are written by the controls of the editor alone, so each value is
// what its control wrote.
export const asValueDraft = (value: unknown): ValueDraft | undefined =>
  functionPillDataOf(value) !== undefined && isRecord(value)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
      (value as ValueDraft)
    : undefined;

const isCases = (value: unknown): boolean =>
  isRecord(value) &&
  Array.isArray(value.conditionVersions) &&
  isRecord(value.outcomes);

export const asValueCases = (
  value: unknown,
): CasesDraft<ValueOutcome> | undefined =>
  isCases(value)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
      (value as CasesDraft<ValueOutcome>)
    : undefined;

export const asOptionCases = (
  value: unknown,
): CasesDraft<OptionOutcome> | undefined =>
  isCases(value)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
      (value as CasesDraft<OptionOutcome>)
    : undefined;

export const asBooleanDraft = (value: unknown): BooleanDraft | undefined =>
  isRecord(value) && typeof value.conditionId === 'string'
    ? {
        conditionId: value.conditionId,
        conditions: recordOf(value.conditions),
        functions: recordOf(value.functions),
      }
    : undefined;

/** The keys of the cases, in order, “Otherwise” last. */
export const caseKeysIn = ({
  conditionVersions,
}: Pick<CasesDraft<unknown>, 'conditionVersions'>): readonly string[] => [
  ...conditionVersions.map(({ conditionId }) =>
    conditionVersionKey(conditionId),
  ),
  OTHERWISE_VERSION,
];

/** Whether the condition `conditionId` has at least one rule. */
export const hasRules = (
  { conditions }: TextDefinitions,
  conditionId: string,
): boolean => conditionIn(conditions, conditionId).rules.length > 0;

/** Whether each case has at least one rule. */
export const everyCaseHasRules = (cases: CasesDraft<unknown>): boolean =>
  cases.conditionVersions.every(({ conditionId }) =>
    hasRules(cases, conditionId),
  );

export const booleanHasRules = (rules: BooleanDraft): boolean =>
  hasRules(rules, rules.conditionId);

/** One case with no rules yet, and “Otherwise”, which gives `otherwise`. */
export const startingCases = <Outcome>(
  definitions: TextDefinitions,
  otherwise?: Outcome,
): CasesDraft<Outcome> => ({
  conditions: definitions.conditions,
  functions: definitions.functions,
  conditionVersions: [newConditionVersion().conditionVersion],
  outcomes: otherwise === undefined ? {} : { [OTHERWISE_VERSION]: otherwise },
});

export const startingRules = (definitions: TextDefinitions): BooleanDraft => ({
  conditions: definitions.conditions,
  functions: definitions.functions,
  conditionId: createConditionId(),
});

const valueDraftOf = (
  value: DynamicAttributeValue,
  { functions }: TextDefinitions,
): ValueDraft => {
  const id = 'value' in value ? functionIdOf(value.value) : undefined;
  return {
    uses:
      id === undefined
        ? {}
        : (pillDataFor(id, functionsOf(functions))?.uses ?? {}),
    value,
  };
};

const casesDraftOf = <Stored, Outcome>(
  { cases, otherwise }: ValueCases<Stored>,
  { conditions, functions }: TextDefinitions,
  outcomeOf: (stored: Stored) => Outcome,
): CasesDraft<Outcome | NoValue> => ({
  conditions,
  functions,
  conditionVersions: cases.map(({ conditionId, when }) => ({
    conditionId,
    when,
  })),
  outcomes: {
    ...Object.fromEntries(
      cases.map(({ conditionId, value }) => [
        conditionVersionKey(conditionId),
        outcomeOf(value),
      ]),
    ),
    [OTHERWISE_VERSION]:
      otherwise === undefined ? { none: true } : outcomeOf(otherwise),
  },
});

/** The form's fields, as the stored `attribute` of an owner fills them. */
export const formFromAttribute = (
  attribute: CodebookDynamicAttribute | undefined,
  definitions: TextDefinitions,
): AttributeForm => {
  if (attribute === undefined) return { name: '', description: '' };
  const { name, type, description = '' } = attribute;
  const shared = { name, type, description };
  switch (type) {
    case 'boolean':
      return {
        ...shared,
        rules: { ...definitions, conditionId: attribute.conditionId },
      };
    case 'categorical':
      return {
        ...shared,
        options: attribute.options,
        optionCases: casesDraftOf(
          attribute.value,
          definitions,
          (option) => option,
        ),
      };
    case 'text':
    case 'number':
    case 'datetime':
    default: {
      const value: DynamicAttributeValue | ValueCases<DynamicAttributeValue> =
        attribute.value;
      return isValueCases<DynamicAttributeValue>(value)
        ? {
            ...shared,
            [`${type}ByRules`]: true,
            [`${type}Cases`]: casesDraftOf(value, definitions, (each) =>
              valueDraftOf(each, definitions),
            ),
          }
        : {
            ...shared,
            [`${type}ByRules`]: false,
            [`${type}Value`]: valueDraftOf(value, definitions),
          };
    }
  }
};

type StoredValue = NamedValue & NumberValue & DateValue;

/**
 * A value as it is stored, with its functions added to `functions`. A function
 * that was changed takes a new id, as another definition of the owner may read
 * the one that is stored; what no definition reads any more is left out as the
 * owner is saved. Undefined while the value is not complete.
 */
const storedValueOf = (
  type: ValueType,
  draft: ValueDraft,
  functions: Record<string, unknown>,
): StoredValue | undefined => {
  if (parameterProblemOf(VALUE_PARAMETERS[type], draft.value) !== undefined) {
    return undefined;
  }
  const rootId = nestedIdOf(draft.value);
  if (rootId === undefined) {
    const value = storedParameterValue(draft.value);
    return isRecord(value)
      ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a name, a number or a date, as the type takes: `parameterProblemOf` refuses any other
        (value as StoredValue)
      : undefined;
  }
  const uses = pillUses(rootId, draft);
  if (uses === undefined) return undefined;
  const isChanged = Object.entries(uses).some(
    ([id, use]) => Object.hasOwn(functions, id) && !isEqual(functions[id], use),
  );
  const name = functionValueName(rootId);
  const { id: value, data } = isChanged
    ? pastedPill(name, { uses: draft.uses }, {})
    : { id: name, data: draft };
  const root = functionIdOf(value);
  const written = functionPillDataOf(data);
  if (root === undefined || written === undefined) return undefined;
  Object.assign(functions, pillUses(root, written));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a name, which every type takes
  return { value } as StoredValue;
};

/** Cases as they are stored, or undefined while one of them is not complete. */
const storedCasesOf = <Outcome, Stored>(
  cases: CasesDraft<Outcome | NoValue> | undefined,
  storedOf: (outcome: Outcome) => Stored | undefined,
): ValueCases<Stored> | undefined => {
  if (
    cases === undefined ||
    cases.conditionVersions.length === 0 ||
    !everyCaseHasRules(cases)
  ) {
    return undefined;
  }
  const stored: ValueCases<Stored>['cases'] = [];
  for (const { conditionId, when } of cases.conditionVersions) {
    const outcome = cases.outcomes[conditionVersionKey(conditionId)];
    if (outcome === undefined || isNoValue(outcome)) return undefined;
    const value = storedOf(outcome);
    if (value === undefined) return undefined;
    stored.push({ conditionId, when, value });
  }
  const otherwise = cases.outcomes[OTHERWISE_VERSION];
  // “Otherwise” that is not chosen is not the same as “No value”.
  if (otherwise === undefined) return undefined;
  if (isNoValue(otherwise)) return { cases: stored };
  const value = storedOf(otherwise);
  return value === undefined ? undefined : { cases: stored, otherwise: value };
};

/** The option that a case gives, if it is one of `options`. */
export const chosenOption = (
  outcome: OptionOutcome | undefined,
  options: readonly OptionValue[],
): string | undefined =>
  outcome !== undefined &&
  !isNoValue(outcome) &&
  options.some(({ id }) => id === outcome.option)
    ? outcome.option
    : undefined;

/** Whether the value of a type depends on rules. */
export const dependsOnRules = (form: AttributeForm, type: ValueType): boolean =>
  form[`${type}ByRules`] === true;

/** Whether a value or a case gives something that can be stored. */
export const isCompleteValue = (type: ValueType, draft: ValueDraft): boolean =>
  storedValueOf(type, draft, {}) !== undefined;

const resultOf = (
  attribute: CodebookDynamicAttribute,
  { conditions, functions }: TextDefinitions,
): DynamicAttributeResult => ({ attribute, conditions, functions });

/**
 * The attribute that the form's fields make, with the conditions and functions
 * that its owner then has: those of `definitions`, with what the form changed
 * and added. Undefined while a part of its value is missing. The attribute is
 * as it is stored: its name normalized, and its description without surrounding
 * space, left out when it is empty.
 */
export const attributeFromForm = (
  form: AttributeForm,
  definitions: TextDefinitions,
): DynamicAttributeResult | undefined => {
  const { type } = form;
  if (!isDynamicAttributeType(type)) return undefined;
  const description =
    typeof form.description === 'string' ? form.description.trim() : '';
  const shared = {
    name: typeof form.name === 'string' ? normalizeCodebookName(form.name) : '',
    ...(description !== '' && { description }),
  };
  switch (type) {
    case 'boolean': {
      const rules = asBooleanDraft(form.rules);
      return rules === undefined || !booleanHasRules(rules)
        ? undefined
        : resultOf({ ...shared, type, conditionId: rules.conditionId }, rules);
    }
    case 'categorical': {
      const options = isOptionList(form.options) ? form.options : [];
      const cases = asOptionCases(form.optionCases);
      const value = storedCasesOf<Readonly<{ option: string }>, StoredOption>(
        cases,
        (outcome) => {
          const option = chosenOption(outcome, options);
          return option === undefined ? undefined : { option };
        },
      );
      return cases === undefined || value === undefined
        ? undefined
        : resultOf({ ...shared, type, options, value }, cases);
    }
    case 'text':
    case 'number':
    case 'datetime':
    default: {
      const cases = dependsOnRules(form, type)
        ? asValueCases(form[`${type}Cases`])
        : undefined;
      const functions: Record<string, unknown> = {
        ...definitions.functions,
        ...cases?.functions,
      };
      const storedOf = (draft: ValueDraft) =>
        storedValueOf(type, draft, functions);
      const value = dependsOnRules(form, type)
        ? storedCasesOf(cases, storedOf)
        : storedOf(asValueDraft(form[`${type}Value`]) ?? UNCHOSEN);
      return value === undefined
        ? undefined
        : resultOf(
            { ...shared, type, value },
            {
              conditions: cases?.conditions ?? definitions.conditions,
              functions,
            },
          );
    }
  }
};

/** Whether a case has a rule or a value. */
const casesAreSet = (cases: CasesDraft<unknown> | undefined): boolean =>
  cases !== undefined &&
  (Object.keys(cases.outcomes).length > 0 ||
    cases.conditionVersions.some(({ conditionId }) =>
      hasRules(cases, conditionId),
    ));

/** Whether anything has been set for the type of the form. */
export const hasValue = (form: AttributeForm): boolean => {
  const { type } = form;
  switch (type) {
    case 'boolean': {
      const rules = asBooleanDraft(form.rules);
      return rules !== undefined && booleanHasRules(rules);
    }
    case 'categorical':
      return (
        (isOptionList(form.options) && form.options.length > 0) ||
        casesAreSet(asOptionCases(form.optionCases))
      );
    case 'text':
    case 'number':
    case 'datetime':
      return dependsOnRules(form, type)
        ? casesAreSet(asValueCases(form[`${type}Cases`]))
        : isChosen(asValueDraft(form[`${type}Value`]) ?? UNCHOSEN);
    default:
      return false;
  }
};
