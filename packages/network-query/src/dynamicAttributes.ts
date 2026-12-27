import type {
  CodebookDynamicAttribute,
  DynamicAttributeValue,
  OptionValue,
  ValueCases,
} from '@codaco/protocol-validation';
import { isValueCases } from '@codaco/protocol-validation/label-reading';
import { isUnanswered } from '@codaco/shared-consts';

import { calendarDayOf } from './dates.ts';
import { type DynamicValueReading, isLocked, MISSING } from './sources.ts';

/**
 * The value that is used: the one value, or that of the first case that
 * applies, else `otherwise`. The case that applies decides, whatever its value
 * turns out to be: later cases are not tried.
 */
const chosenValue = <V extends DynamicAttributeValue | OptionValue>(
  value: V | ValueCases<V>,
  met: (conditionId: string) => boolean,
): V | undefined => {
  if (!isValueCases(value)) return value;
  const applies = value.cases.find(
    ({ conditionId, when }) => met(conditionId) === (when === 'met'),
  );
  return applies === undefined ? value.otherwise : applies.value;
};

const readingOf = (
  value: DynamicAttributeValue,
  read: (name: string) => DynamicValueReading,
): DynamicValueReading => {
  if ('number' in value) return { missing: false, value: value.number };
  if ('date' in value) return { missing: false, value: value.date };
  return read(value.value);
};

/** Whether a value that is read is one that a dynamic attribute of `type` can have. */
const isOfType = (
  type: 'text' | 'number' | 'datetime',
  value: unknown,
): boolean => {
  switch (type) {
    case 'text':
      return typeof value === 'string' && !isUnanswered(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'datetime':
      return calendarDayOf(value) !== undefined;
    default: {
      const unhandled: never = type;
      throw new Error('Unhandled dynamic attribute type', { cause: unhandled });
    }
  }
};

/**
 * The value of the dynamic attribute `definition`, in the form in which an
 * answer of its type is stored, so that rules compare it, text shows it and
 * exports write it as they do an ordinary attribute:
 * - Text, Number and Date: the value that is used (`chosenValue`), or missing
 *   where that is missing or is not of the type. A Text whose value is an
 *   encrypted answer is encrypted too;
 * - Boolean: whether its condition is met, which always has a value;
 * - Categorical: the value of the option that is used, in a list, as a
 *   categorical answer is.
 *
 * `read` gives the value that a name stands for among the definitions of its
 * owner, and `met` whether a condition of its owner is met.
 */
export const dynamicAttributeValue = (
  definition: CodebookDynamicAttribute,
  read: (name: string) => DynamicValueReading,
  met: (conditionId: string) => boolean,
): DynamicValueReading => {
  switch (definition.type) {
    case 'boolean':
      return {
        missing: false,
        value: met(definition.conditionId),
        variable: definition,
      };
    case 'categorical': {
      const chosen = chosenValue(definition.value, met);
      const option = definition.options.find(({ id }) => id === chosen?.option);
      return option === undefined
        ? MISSING
        : { missing: false, value: [option.value], variable: definition };
    }
    case 'text':
    case 'number':
    case 'datetime': {
      const chosen = chosenValue<DynamicAttributeValue>(definition.value, met);
      if (chosen === undefined) return MISSING;
      const reading = readingOf(chosen, read);
      if (reading.missing) return MISSING;
      const { value, encrypted } = reading;
      const has = isLocked(reading)
        ? // Only text is encrypted.
          definition.type === 'text'
        : isOfType(definition.type, value);
      if (!has) return MISSING;
      return {
        missing: false,
        value,
        variable: definition,
        ...(encrypted !== undefined && { encrypted }),
      };
    }
    default: {
      const unhandled: never = definition;
      throw new Error('Unhandled dynamic attribute type', { cause: unhandled });
    }
  }
};
