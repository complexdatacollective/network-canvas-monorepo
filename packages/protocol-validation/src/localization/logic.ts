import type { PluralCategory } from './pluralCounts.ts';

/**
 * Logic: what chooses which one of several versions is shown. A conditional section
 * and conditional text are the same kinds of logic; they differ only in what a
 * version is, which is `T`: a document for a conditional section (`ContentLogic`),
 * part of a line for conditional text (`ConditionalText`).
 *
 * The one choice between versions is `chooseVersion`; what logic reads is
 * `logicReads`; its versions, in the order they are written, are
 * `logicVersions`.
 */
export type Logic<T> =
  /**
   * The version of the first condition whose result matches its `when`;
   * `otherwise` when none does.
   */
  | Readonly<{
      kind: 'conditions';
      versions: readonly ConditionVersion<T>[];
      otherwise: T;
    }>
  /**
   * A version for each answer of a categorical, ordinal or Boolean
   * attribute, or each case of a contextual value, by case key
   * (`optionCaseKey`, `true`, `false`, a case's name); `missing` for no
   * answer; `other` for any other answer. Logic on a contextual value, which
   * Network Canvas always supplies, has no `missing` version; logic on
   * anything else always has one.
   */
  | Readonly<{
      kind: 'answers';
      value: string;
      missing?: T;
      versions: readonly AnswerVersion<T>[];
      other: T;
    }>
  /**
   * The versions for a number (`NumberVersions`); `missing` for none,
   * absent for a contextual number, which is never missing.
   */
  | Readonly<{
      kind: 'number';
      value: string;
      missing?: T;
      counted: NumberVersions<T>;
    }>;

/** A version chosen by a condition: met, or (`notMet`) not met. */
export type ConditionVersion<T> = Readonly<{
  conditionId: string;
  when: 'met' | 'notMet';
  content: T;
}>;

/** A version chosen by one answer, named by its case key. */
type AnswerVersion<T> = Readonly<{ caseKey: string; content: T }>;

/** A version chosen by a number's plural category in the text's language. */
type NumberVersion<T> = Readonly<{
  category: PluralCategory;
  content: T;
}>;

/**
 * The versions of a number: a version for each plural category of the
 * text's language, and `other` for any other number.
 */
type NumberVersions<T> = Readonly<{
  versions: readonly NumberVersion<T>[];
  other: T;
}>;

/** What a version is shown for. */
export type LogicVersionRole =
  | 'condition'
  | 'otherwise'
  | 'missing'
  | 'answer'
  | 'other'
  | 'number';

export type LogicVersion<T> = Readonly<{
  role: LogicVersionRole;
  /**
   * A condition version's condition id, an answer version's case key, or a
   * number version's plural category.
   */
  key?: string;
  content: T;
}>;

/** The `missing` version, where logic has one. */
const missingVersion = <T>(content: T | undefined): LogicVersion<T>[] =>
  content === undefined ? [] : [{ role: 'missing', content }];

/**
 * Every version of `logic`, in the order they are written: a condition's
 * versions before `otherwise`; `missing` (where there is one), each answer,
 * then `other`; `missing` (where there is one), then the number's versions,
 * `other` last.
 */
export const logicVersions = <T>(
  logic: Logic<T>,
): readonly LogicVersion<T>[] => {
  switch (logic.kind) {
    case 'conditions':
      return [
        ...logic.versions.map(({ conditionId, content }): LogicVersion<T> => ({
          role: 'condition',
          key: conditionId,
          content,
        })),
        { role: 'otherwise', content: logic.otherwise },
      ];
    case 'answers':
      return [
        ...missingVersion(logic.missing),
        ...logic.versions.map(({ caseKey, content }): LogicVersion<T> => ({
          role: 'answer',
          key: caseKey,
          content,
        })),
        { role: 'other', content: logic.other },
      ];
    case 'number':
    default:
      return [
        ...missingVersion(logic.missing),
        ...logic.counted.versions.map(
          ({ category, content }): LogicVersion<T> => ({
            role: 'number',
            key: category,
            content,
          }),
        ),
        { role: 'other', content: logic.counted.other },
      ];
  }
};

/** A value that logic chooses by, with the case keys it gives a version for. */
type LogicValueRead = Readonly<{
  name: string;
  caseKeys: readonly string[];
}>;

/**
 * What logic reads: the conditions its versions test, each once, in order;
 * and the values it chooses by besides those: the attribute whose answers
 * (with the case keys it gives a version, each once) or number it reads.
 */
type LogicReads = Readonly<{
  conditionIds: readonly string[];
  values: readonly LogicValueRead[];
}>;

/** What `logic` reads (see `LogicReads`). */
export const logicReads = (logic: Logic<unknown>): LogicReads => {
  switch (logic.kind) {
    case 'conditions':
      return {
        conditionIds: [
          ...new Set(logic.versions.map(({ conditionId }) => conditionId)),
        ],
        values: [],
      };
    case 'answers':
      return {
        conditionIds: [],
        values: [
          {
            name: logic.value,
            caseKeys: [
              ...new Set(logic.versions.map(({ caseKey }) => caseKey)),
            ],
          },
        ],
      };
    case 'number':
    default:
      return {
        conditionIds: [],
        values: [{ name: logic.value, caseKeys: [] }],
      };
  }
};
