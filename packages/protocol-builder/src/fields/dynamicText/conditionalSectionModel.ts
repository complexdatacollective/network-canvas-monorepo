import {
  type LocaleTag,
  type PluralCategory,
  pluralCategoriesOf,
} from '@codaco/protocol-validation';

import {
  answerBranches,
  conditionBranches,
  type ConditionalSectionMeta,
  type LogicBranch,
  conditionalSectionMetaOf,
  conditionVersionMetaOf,
  numberBranches,
} from '../../localization/messageDocument.ts';
import { type LogicState, logicStateOf } from './logicModel.ts';

/** The settings of the conditional section with `meta` and `branches`. */
export const conditionalSectionStateOf = (
  meta: unknown,
  branches: readonly Readonly<{ key: string; meta: unknown }>[],
): LogicState =>
  logicStateOf(
    conditionalSectionMetaOf(meta) ?? { kind: 'conditions' },
    branches.map(({ key }) => key),
    branches.flatMap((branch) => conditionVersionMetaOf(branch.meta) ?? []),
  );

/** The plural categories of `locale`, as a number block's branches use them. */
const categoriesOf = (locale: LocaleTag): PluralCategory[] => [
  ...pluralCategoriesOf(locale),
];

/** The logic that `state` is, as a conditional section's `meta` records it. */
const logicMetaOf = (state: LogicState): ConditionalSectionMeta => {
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
  state: LogicState,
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
