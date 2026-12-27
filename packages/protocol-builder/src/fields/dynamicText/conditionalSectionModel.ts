import {
  type LocaleTag,
  type PluralCategory,
  pluralCategoriesOf,
} from '@codaco/protocol-validation';

import {
  answerCases,
  conditionCases,
  type ConditionalSectionMeta,
  type SectionCase,
  conditionalSectionMetaOf,
  conditionVersionMetaOf,
  numberCases,
} from '../../localization/messageDocument.ts';
import { alwaysKnownIn, type LogicState, logicStateOf } from './logicModel.ts';

/** The settings of the conditional section with `meta` and `cases`. */
export const conditionalSectionStateOf = (
  meta: unknown,
  cases: readonly Readonly<{ key: string; meta: unknown }>[],
): LogicState =>
  logicStateOf(
    conditionalSectionMetaOf(meta) ?? { kind: 'conditions' },
    cases.map(({ key }) => key),
    cases.flatMap(
      (sectionCase) => conditionVersionMetaOf(sectionCase.meta) ?? [],
    ),
  );

/**
 * The plural categories of `locale`, as the cases of a section that depends on
 * a number use them.
 */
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

/** The meta and cases that `state` is, in the language `locale`. */
export const conditionalSectionOf = (
  state: LogicState,
  locale: LocaleTag,
): Readonly<{ meta: ConditionalSectionMeta; cases: SectionCase[] }> => {
  const meta = logicMetaOf(state);
  switch (state.kind) {
    case 'answers':
      return {
        meta,
        cases: answerCases(
          state.value ?? '',
          state.answerKeys,
          state.alwaysKnown,
        ),
      };
    case 'number':
      return {
        meta,
        cases: numberCases(
          state.value ?? '',
          categoriesOf(locale),
          state.alwaysKnown,
        ),
      };
    case 'rules':
    default:
      return { meta, cases: conditionCases(state.conditionVersions) };
  }
};

/**
 * The plural forms of `locale` for which the `cases` of a section that
 * depends on a number have no case, as a section written in another language
 * and pasted here lacks some: Arabic has cases for zero, two, few and many,
 * which English does not.
 */
export const missingNumberCategories = (
  cases: readonly Readonly<{ key: string }>[],
  locale: LocaleTag,
): PluralCategory[] =>
  categoriesOf(locale).filter(
    (category) => !cases.some(({ key }) => key === category),
  );

/**
 * The `cases` of a section that depends on a number, with a case for each
 * plural form of `locale`, in that language's order. A case that the section
 * has for a form that the language does not use is kept, before “Any other
 * number”, so that its content is not lost.
 */
export const numberCasesIn = (
  value: string,
  cases: readonly Readonly<{ key: string; meta: unknown }>[],
  locale: LocaleTag,
): SectionCase[] => {
  const wanted = numberCases(
    value,
    categoriesOf(locale),
    alwaysKnownIn(
      value,
      cases.map(({ key }) => key),
    ).alwaysKnown,
  );
  // The cases of a section that depends on a number have no meta of their own.
  const extra: SectionCase[] = cases
    .filter(({ key }) => !wanted.some((sectionCase) => sectionCase.key === key))
    .map(({ key }) => ({ key, meta: null }));
  const other = wanted.findIndex(({ key }) => key === 'other');
  return other === -1
    ? [...wanted, ...extra]
    : [...wanted.slice(0, other), ...extra, ...wanted.slice(other)];
};
