import {
  createConditionId,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import type { ConditionDraft } from '../../localization/conditionText.ts';
import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import {
  type ConditionalSectionMeta,
  type ConditionVersionMeta,
  MISSING_VERSION,
  OTHERWISE_VERSION,
} from '../../localization/messageDocument.ts';
import {
  answerChoices,
  type LogicKind,
  numberChoices,
} from './logicOptions.ts';

/**
 * The logic of conditional text, of a conditional section or of a dynamic
 * attribute as its settings edit it: what its cases depend on, the condition
 * versions of cases that depend on rules, the attribute that the others read,
 * and the answers that have a case of their own.
 */
export type LogicState = Readonly<{
  kind: LogicKind;
  conditionVersions: readonly ConditionVersionMeta[];
  value: string | undefined;
  answerKeys: readonly string[];
  /**
   * Whether the value is always known here, so that no case is for when it is
   * not: the node type and the node number of a node that is always there.
   */
  alwaysKnown?: true;
}>;

/**
 * Whether the cases `keys` of stored logic on `value` have none for when it is
 * not known, because it always is.
 */
export const alwaysKnownIn = (
  value: string,
  keys: readonly string[],
): Pick<LogicState, 'alwaysKnown'> =>
  parseDynamicValueName(value)?.kind === 'contextualAttribute' &&
  !keys.includes(MISSING_VERSION)
    ? { alwaysKnown: true }
    : {};

/** Whether the value `name` that is offered (`choices`) is always known. */
const alwaysKnownOf = (
  choices: readonly DynamicValueChoice[],
  name: string | undefined,
): Pick<LogicState, 'alwaysKnown'> =>
  choices.some(
    (choice) =>
      choice.name === name &&
      choice.kind === 'contextualAttribute' &&
      !choice.optional,
  )
    ? { alwaysKnown: true }
    : {};

/**
 * The logic that `meta` records, whose cases have the keys `keys`.
 * `conditionVersions` are those of the cases that depend on rules.
 */
export const logicStateOf = (
  meta: ConditionalSectionMeta,
  keys: readonly string[],
  conditionVersions: readonly ConditionVersionMeta[],
): LogicState => {
  switch (meta.kind) {
    case 'answers':
      return {
        kind: 'answers',
        conditionVersions: [],
        value: meta.value,
        answerKeys: keys.filter(
          (key) => key !== MISSING_VERSION && key !== OTHERWISE_VERSION,
        ),
        ...alwaysKnownIn(meta.value, keys),
      };
    case 'number':
      return {
        kind: 'number',
        conditionVersions: [],
        value: meta.value,
        answerKeys: [],
        ...alwaysKnownIn(meta.value, keys),
      };
    case 'conditions':
    default:
      return {
        kind: 'rules',
        conditionVersions,
        value: undefined,
        answerKeys: [],
      };
  }
};

/** The case keys of the answers to the attribute `value`. */
export const caseKeysOf = (
  choices: readonly DynamicValueChoice[],
  value: string | undefined,
): string[] =>
  choices
    .find((choice) => choice.name === value)
    ?.options.map((option) => option.caseKey) ?? [];

/**
 * A new case that depends on rules, shown when they are met, with a new
 * condition that has no rules yet.
 */
export const newConditionVersion = (): Readonly<{
  conditionVersion: ConditionVersionMeta;
  condition: ConditionDraft;
}> => ({
  conditionVersion: { conditionId: createConditionId(), when: 'met' },
  condition: { rules: [] },
});

/**
 * `state` with its cases depending on `kind`, and the conditions that the
 * change adds (`written`): its first case that depends on rules where it has
 * none, whose condition has no rules yet. The attribute is kept between two
 * kinds that can both read it.
 */
export const logicWithKind = (
  state: LogicState,
  kind: LogicKind,
  choices: readonly DynamicValueChoice[],
): Readonly<{
  state: LogicState;
  written: Readonly<Record<string, ConditionDraft>>;
}> => {
  if (kind === 'rules') {
    if (state.conditionVersions.length > 0) {
      return { state: { ...state, kind }, written: {} };
    }
    const { conditionVersion, condition } = newConditionVersion();
    return {
      state: { ...state, kind, conditionVersions: [conditionVersion] },
      written: { [conditionVersion.conditionId]: condition },
    };
  }
  const offered =
    kind === 'answers' ? answerChoices(choices) : numberChoices(choices);
  const value = offered.some((choice) => choice.name === state.value)
    ? state.value
    : offered[0]?.name;
  const answerKeys = kind === 'answers' ? caseKeysOf(choices, value) : [];
  const { alwaysKnown: _before, ...rest } = state;
  return {
    state: {
      ...rest,
      kind,
      value,
      answerKeys,
      ...alwaysKnownOf(choices, value),
    },
    written: {},
  };
};

/** Logic whose cases depend on `kind`, to put in, with its conditions. */
export const newLogicOfKind = (
  kind: LogicKind,
  choices: readonly DynamicValueChoice[],
) => {
  const empty: LogicState = {
    kind,
    conditionVersions: [],
    value: undefined,
    answerKeys: [],
  };
  return logicWithKind(empty, kind, choices);
};

/** A case as it was before a change, and whether it has content. */
type CaseBefore = Readonly<{ key: string; filled: boolean }>;

/**
 * Which case each new case takes its content from (`from`; a case that is not
 * in it keeps its own), and how many cases with content find no place.
 */
type CarriedCases = Readonly<{
  from: ReadonlyMap<string, string>;
  dropped: number;
}>;

/** The case for whatever has none of its own: the last but “Not known”. */
const lastCaseOf = (keys: readonly string[]): string | undefined =>
  keys.findLast((key) => key !== MISSING_VERSION);

/**
 * Where the content of the cases `before` goes when all of the cases are
 * replaced by `after` (keys, in order), because what they depend on changes:
 *
 * 1. A case that is still there keeps its content.
 * 2. The content of the last case (“Otherwise”, “Any other answer”, “Any
 *    other number”) goes to the last case, and that of “Not known” to
 *    “Not known”, which is recorded under one key everywhere.
 * 3. The content of the other cases goes, in order, to the cases that have
 *    none, in order.
 * 4. Content still without a place goes to the last case, if that has none;
 *    never to “Not known”, which would show it in a case that it was not
 *    written for.
 * 5. The rest is dropped.
 */
export const carriedCases = (
  before: readonly CaseBefore[],
  after: readonly string[],
): CarriedCases => {
  const from = new Map<string, string>();
  const filled = before.flatMap((each) => (each.filled ? [each.key] : []));
  const isFree = (key: string) => !filled.includes(key) && !from.has(key);
  let waiting = filled.filter((key) => !after.includes(key));
  const place = (source: string, target: string) => {
    from.set(target, source);
    waiting = waiting.filter((key) => key !== source);
  };

  const lastBefore = lastCaseOf(before.map(({ key }) => key));
  const last = lastCaseOf(after);
  if (
    lastBefore !== undefined &&
    last !== undefined &&
    waiting.includes(lastBefore) &&
    isFree(last)
  ) {
    place(lastBefore, last);
  }

  const free = after.filter(
    (key) => key !== last && key !== MISSING_VERSION && isFree(key),
  );
  const inOrder = waiting.filter((key) => key !== MISSING_VERSION);
  for (const [index, target] of free.entries()) {
    const source = inOrder[index];
    if (source !== undefined) place(source, target);
  }

  const [next] = waiting;
  if (next !== undefined && last !== undefined && isFree(last)) {
    place(next, last);
  }
  return { from, dropped: waiting.length };
};

/**
 * What becomes of the content of the cases `before` as settings change from
 * `from` to `to`, whose cases are `after`. Where what the cases depend on
 * changes (the kind, or the attribute), all of the cases are replaced and
 * their content is carried over (`carriedCases`). Any other change adds or
 * removes a case, and a case that is removed is deleted with its content.
 */
export const contentAfterChange = (
  from: LogicState,
  to: LogicState,
  before: readonly CaseBefore[],
  after: readonly string[],
): CarriedCases =>
  from.kind === to.kind && from.value === to.value
    ? {
        from: new Map(),
        dropped: before.filter(
          ({ key, filled }) => filled && !after.includes(key),
        ).length,
      }
    : carriedCases(before, after);

/**
 * `state` with its cases depending on the attribute `value`, with a case for
 * each of its answers.
 */
export const logicWithValue = (
  state: LogicState,
  value: string,
  choices: readonly DynamicValueChoice[],
): LogicState => {
  const { alwaysKnown: _before, ...rest } = state;
  return {
    ...rest,
    value,
    answerKeys: state.kind === 'answers' ? caseKeysOf(choices, value) : [],
    ...alwaysKnownOf(choices, value),
  };
};
