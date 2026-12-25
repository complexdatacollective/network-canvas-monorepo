import {
  createConditionId,
  type LocaleTag,
  type PluralCategory,
  pluralCategoriesOf,
} from '@codaco/protocol-validation';

import type { ConditionDraft } from '../../localization/conditionText.ts';
import type { DynamicValueChoice } from '../../localization/dynamicValueCatalog.ts';
import {
  answerBranches,
  conditionBranches,
  type ConditionalSectionMeta,
  type LogicBranch,
  conditionalSectionMetaOf,
  conditionVersionMetaOf,
  MISSING_VERSION,
  OTHERWISE_VERSION,
  numberBranches,
  type ConditionVersionMeta,
} from '../../localization/messageDocument.ts';
import {
  answerChoices,
  type LogicKind,
  numberChoices,
} from './logicOptions.ts';

/**
 * Conditional text or a conditional section as its settings edit it: what its
 * cases depend on, the condition versions of cases that depend on rules, the
 * attribute that the others read, and the answers that have a case of their
 * own.
 */
export type ConditionalSectionState = Readonly<{
  kind: LogicKind;
  conditionVersions: readonly ConditionVersionMeta[];
  value: string | undefined;
  answerKeys: readonly string[];
}>;

/** The settings of the block with `meta` and `branches`. */
export const conditionalSectionStateOf = (
  meta: unknown,
  branches: readonly Readonly<{ key: string; meta: unknown }>[],
): ConditionalSectionState => {
  const blockMeta: ConditionalSectionMeta = conditionalSectionMetaOf(meta) ?? {
    kind: 'conditions',
  };
  switch (blockMeta.kind) {
    case 'answers':
      return {
        kind: 'answers',
        conditionVersions: [],
        value: blockMeta.value,
        answerKeys: branches
          .map(({ key }) => key)
          .filter(
            (key) => key !== MISSING_VERSION && key !== OTHERWISE_VERSION,
          ),
      };
    case 'number':
      return {
        kind: 'number',
        conditionVersions: [],
        value: blockMeta.value,
        answerKeys: [],
      };
    case 'conditions':
    default: {
      const conditionVersions = branches.flatMap((branch) => {
        const conditionVersion = conditionVersionMetaOf(branch.meta);
        return conditionVersion === undefined ? [] : [conditionVersion];
      });
      return {
        kind: 'rules',
        conditionVersions,
        value: undefined,
        answerKeys: [],
      };
    }
  }
};

/** The plural categories of `locale`, as a number block's branches use them. */
const categoriesOf = (locale: LocaleTag): PluralCategory[] => [
  ...pluralCategoriesOf(locale),
];

/** The logic that `state` is, as a conditional section's `meta` records it. */
const logicMetaOf = (
  state: ConditionalSectionState,
): ConditionalSectionMeta => {
  switch (state.kind) {
    case 'answers':
    case 'number':
      return { kind: state.kind, value: state.value ?? '' };
    case 'rules':
    default:
      return { kind: 'conditions' };
  }
};

/** The meta and branches that `state` is, in the language `locale`. */
export const conditionalSectionOf = (
  state: ConditionalSectionState,
  locale: LocaleTag,
): Readonly<{ meta: ConditionalSectionMeta; branches: LogicBranch[] }> => {
  const meta = logicMetaOf(state);
  switch (state.kind) {
    case 'answers':
      return {
        meta,
        branches: answerBranches(state.value ?? '', state.answerKeys),
      };
    case 'number':
      return {
        meta,
        branches: numberBranches(state.value ?? '', categoriesOf(locale)),
      };
    case 'rules':
    default:
      return { meta, branches: conditionBranches(state.conditionVersions) };
  }
};

/**
 * The plural forms of `locale` that a number block's `branches` have no
 * version for, as a block written in another language and pasted here
 * lacks: Arabic has versions for zero, two, few and many, which English does
 * not.
 */
export const missingNumberCategories = (
  branches: readonly Readonly<{ key: string }>[],
  locale: LocaleTag,
): PluralCategory[] =>
  categoriesOf(locale).filter(
    (category) => !branches.some(({ key }) => key === category),
  );

/**
 * A number block's `branches` with a version for each plural form of
 * `locale`, in that language's order. A version that the block has for a
 * form that the language does not use is kept, before “Any other number”,
 * so that its content is not lost.
 */
export const numberBranchesIn = (
  value: string,
  branches: readonly Readonly<{ key: string; meta: unknown }>[],
  locale: LocaleTag,
): LogicBranch[] => {
  const wanted = numberBranches(value, categoriesOf(locale));
  // A number block's branches carry no meta of their own.
  const extra: LogicBranch[] = branches
    .filter(({ key }) => !wanted.some((branch) => branch.key === key))
    .map(({ key }) => ({ key, meta: null }));
  const other = wanted.findIndex(({ key }) => key === 'other');
  return other === -1
    ? [...wanted, ...extra]
    : [...wanted.slice(0, other), ...extra, ...wanted.slice(other)];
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
export const conditionalSectionWithKind = <
  State extends ConditionalSectionState,
>(
  state: State,
  kind: LogicKind,
  choices: readonly DynamicValueChoice[],
): Readonly<{
  state: State;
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
  return { state: { ...state, kind, value, answerKeys }, written: {} };
};

/** Logic whose cases depend on `kind`, to put in, with its conditions. */
export const newLogicOfKind = (
  kind: LogicKind,
  choices: readonly DynamicValueChoice[],
) => {
  const empty: ConditionalSectionState = {
    kind,
    conditionVersions: [],
    value: undefined,
    answerKeys: [],
  };
  return conditionalSectionWithKind(empty, kind, choices);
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
  from: ConditionalSectionState,
  to: ConditionalSectionState,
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
export const conditionalSectionWithValue = <
  State extends ConditionalSectionState,
>(
  state: State,
  value: string,
  choices: readonly DynamicValueChoice[],
): State => ({
  ...state,
  value,
  answerKeys: state.kind === 'answers' ? caseKeysOf(choices, value) : [],
});
