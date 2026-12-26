import {
  createMessageError,
  defineMessages,
  type IntlShape,
} from '@codaco/app-i18n/messages';
import type { InlineValueLeaving } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type FunctionParameterDefinition,
  functionParameterProblem,
  type FunctionUse,
} from '@codaco/protocol-validation';

import {
  definitionOf,
  type FunctionParameterDraft,
  type FunctionPillData,
  isEmptyDraft,
  numberIn,
  parameterValuesOf,
  pillDataFor,
  pillUses,
  reachedUses,
  typedEntityOf,
  typedLiterals,
} from './functionDraft.ts';

/** Why a parameter's value is refused, as the editor names it. */
export type ParameterProblemCode =
  | 'searchRequired'
  | 'searchHasSpaces'
  | 'searchTooLong'
  | 'patternRequired'
  | 'patternInvalid'
  | 'patternTooLong'
  | 'countInvalid'
  | 'numberRequired'
  | 'numberZero'
  | 'dateRequired'
  | 'dateInvalid'
  | 'valueRequired'
  | 'nodeTypeRequired';

export type ParameterProblem = Readonly<{
  code: ParameterProblemCode;
  limits?: FunctionParameterDefinition['limits'];
}>;

/**
 * Why a parameter's draft value is refused, or undefined when it is not. An
 * optional parameter can be left empty.
 */
export const parameterProblemOf = (
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
): ParameterProblem | undefined => {
  const { limits } = parameter;
  if (parameter.optional === true && isEmptyDraft(value)) return undefined;
  if (typedEntityOf(parameter) !== undefined) {
    return typeof value === 'string' && value !== ''
      ? undefined
      : { code: 'nodeTypeRequired' };
  }
  if (value === undefined || typeof value === 'string') {
    const first = typedLiterals(parameter)[0];
    if (first === 'number') {
      return limits?.whole === true
        ? { code: 'countInvalid', limits }
        : { code: 'numberRequired' };
    }
    if (first === 'date') return { code: 'dateRequired' };
    if (first === 'text') return { code: 'searchRequired' };
    if (first === 'pattern') return { code: 'patternRequired' };
    return { code: 'valueRequired' };
  }
  if ('numberText' in value) {
    const typed = numberIn(value.numberText);
    return typed === undefined
      ? { code: 'numberRequired' }
      : parameterProblemOf(parameter, { number: typed });
  }
  const problem = functionParameterProblem(parameter, value);
  if (problem === undefined) return undefined;
  if ('pattern' in value) {
    if (problem.code === 'required') return { code: 'patternRequired' };
    if (problem.code === 'tooLong') return { code: 'patternTooLong', limits };
    return { code: 'patternInvalid' };
  }
  if ('number' in value) {
    if (problem.code === 'zero') return { code: 'numberZero' };
    return limits?.whole === true
      ? { code: 'countInvalid', limits }
      : { code: 'numberRequired' };
  }
  if ('date' in value) {
    return {
      code: problem.code === 'required' ? 'dateRequired' : 'dateInvalid',
    };
  }
  if ('value' in value) return { code: 'valueRequired' };
  if (problem.code === 'spaces') return { code: 'searchHasSpaces' };
  if (problem.code === 'tooLong') return { code: 'searchTooLong', limits };
  return { code: 'searchRequired' };
};

const parameterProblemMessages = defineMessages({
  searchRequired: {
    id: 'protocolBuilder.functions.searchRequired',
    defaultMessage: 'Enter the text to look for.',
    description:
      'Shown under the text that the function Find attribute looks for, while it is empty.',
  },
  searchHasSpaces: {
    id: 'protocolBuilder.functions.searchHasSpaces',
    defaultMessage: 'The text cannot start or end with a space.',
    description:
      'Shown under the text that the function Find attribute looks for, when the text starts or ends with a space.',
  },
  searchTooLong: {
    id: 'protocolBuilder.functions.searchTooLong',
    defaultMessage:
      'The text can be at most {maxLength, plural, one {# character} other {# characters}} long.',
    description:
      'Shown under the text that the function Find attribute looks for, when the text is longer than the protocol allows. maxLength is the largest number of characters allowed, such as 100.',
  },
  patternRequired: {
    id: 'protocolBuilder.functions.patternRequired',
    defaultMessage: 'Enter a regular expression.',
    description:
      'Shown under the regular expression that the function Find attribute looks for, while it is empty. A regular expression is a pattern of text written in a standard notation.',
  },
  patternInvalid: {
    id: 'protocolBuilder.functions.patternInvalid',
    defaultMessage: 'This regular expression is not valid.',
    description:
      'Shown under the regular expression that the function Find attribute looks for, when it is not written correctly.',
  },
  patternTooLong: {
    id: 'protocolBuilder.functions.patternTooLong',
    defaultMessage:
      'The regular expression can be at most {maxLength, plural, one {# character} other {# characters}} long.',
    description:
      'Shown under the regular expression that the function Find attribute looks for, when it is longer than the protocol allows. maxLength is the largest number of characters allowed, such as 100.',
  },
  countInvalid: {
    id: 'protocolBuilder.functions.countInvalid',
    defaultMessage: 'Enter a whole number from {min} to {max}.',
    description:
      'Shown under the field for the number of letters that the function First letters keeps, when what is entered is not a whole number in the range that the protocol allows. min and max are the smallest and largest numbers allowed, such as 1 and 100.',
  },
  numberRequired: {
    id: 'protocolBuilder.functions.numberRequired',
    defaultMessage: 'Enter a number or choose a value.',
    description:
      'Shown under a number that a function such as Add, Subtract or Divide calculates with, while it is empty or is not a number yet. The researcher can type a number, or choose a value that is a number: an attribute, a dynamic attribute or another function.',
  },
  numberZero: {
    id: 'protocolBuilder.functions.numberZero',
    defaultMessage: 'A number cannot be divided by 0.',
    description:
      'Shown under the number that the function Divide divides by, when it is 0.',
  },
  dateRequired: {
    id: 'protocolBuilder.functions.dateRequired',
    defaultMessage: 'Enter a date or choose a value.',
    description:
      'Shown under the date from which the function Years since counts, while it is empty. The researcher can type a date, or choose a value that is a date: an attribute, a dynamic attribute or another function.',
  },
  dateInvalid: {
    id: 'protocolBuilder.functions.dateInvalid',
    defaultMessage:
      'Enter a date that exists, as year-month-day, such as 1990-12-31.',
    description:
      'Shown under the date from which the function Years since counts, when what is typed is not a date of the calendar written with four digits for the year, two for the month and two for the day. Keep the example date as it is.',
  },
  valueRequired: {
    id: 'protocolBuilder.functions.valueRequired',
    defaultMessage: 'Choose a value.',
    description:
      'Shown under the text parameter of the functions First letters and Initials while no value is chosen. The value can be an attribute, a dynamic attribute or another function.',
  },
  nodeTypeRequired: {
    id: 'protocolBuilder.functions.nodeTypeRequired',
    defaultMessage: 'Choose a node type.',
    description:
      'Shown under the node type parameter of the function Number of nodes while no node type is chosen.',
  },
});

const problemValues = (limits: ParameterProblem['limits']) => ({
  maxLength: limits?.maxLength ?? 0,
  min: limits?.min ?? 0,
  max: limits?.max ?? 0,
});

/** A parameter's problem, in the language of the interface. */
export const parameterProblemText = (
  intl: IntlShape,
  { code, limits }: ParameterProblem,
): string =>
  intl.formatMessage(parameterProblemMessages[code], problemValues(limits));

/** A parameter's problem, encoded for a form field to show. */
export const parameterProblemError = ({
  code,
  limits,
}: ParameterProblem): string =>
  createMessageError(parameterProblemMessages[code], problemValues(limits));

/** Why a pill would be removed or put back, as a screen reader says it. */
const PROBLEM_REASONS: Readonly<Record<ParameterProblemCode, string>> = {
  searchRequired: 'it needs some text to look for',
  searchHasSpaces: 'the text that it looks for starts or ends with a space',
  searchTooLong: 'the text that it looks for is too long',
  patternRequired: 'it needs a regular expression',
  patternInvalid: 'the regular expression is not valid',
  patternTooLong: 'the regular expression is too long',
  countInvalid: 'the number of letters must be a whole number from 1 to 100',
  numberRequired: 'it needs a number or a value',
  numberZero: 'a number cannot be divided by 0',
  dateRequired: 'it needs a date or a value',
  dateInvalid: 'its date is not a calendar date',
  valueRequired: 'it needs a value',
  nodeTypeRequired: 'it needs a node type',
};

/** The first problem of the uses that the pill `rootId` reaches. */
const firstProblemOf = (
  rootId: string,
  data: FunctionPillData,
): ParameterProblem | undefined => {
  for (const id of reachedUses(rootId, data)) {
    const use = data.uses[id];
    if (use === undefined) continue;
    for (const parameter of definitionOf(use.function).parameters) {
      for (const value of parameterValuesOf(use, parameter)) {
        const problem = parameterProblemOf(parameter, value);
        if (problem !== undefined) return problem;
      }
    }
  }
  return undefined;
};

/**
 * The first problem of the uses that the pill `rootId` reaches, encoded for a
 * form field to show (`createMessageError`), or undefined when there is none.
 */
export const pillProblemError = (
  rootId: string,
  data: FunctionPillData,
): string | undefined => {
  const problem = firstProblemOf(rootId, data);
  return problem === undefined ? undefined : parameterProblemError(problem);
};

/**
 * What happens to the pill `rootId` as it is left: it stays when its uses
 * are valid; otherwise it is taken back when the owner has no valid use for
 * it (it has just been put in), or put back to the owner's use. The
 * announcement is plain English, as everything that only a screen reader
 * reads is.
 */
export const pillLeaving = (
  rootId: string,
  data: FunctionPillData,
  stored: Readonly<Record<string, FunctionUse>>,
): InlineValueLeaving => {
  if (pillUses(rootId, data) !== undefined) return { outcome: 'keep' };
  const use = data.uses[rootId];
  const name =
    use === undefined ? 'The function' : definitionOf(use.function).name;
  const problem = firstProblemOf(rootId, data);
  const reason =
    problem === undefined
      ? 'its parameters are not complete'
      : PROBLEM_REASONS[problem.code];
  const before = pillDataFor(rootId, stored);
  if (before === undefined || pillUses(rootId, before) === undefined) {
    return {
      outcome: 'takeBack',
      announcement: `${name} was removed, because ${reason}.`,
    };
  }
  return {
    outcome: 'revert',
    data: before,
    announcement: `${name} was put back to its last parameters, because ${reason}.`,
  };
};
