import {
  dynamicValueCaseOf,
  type DynamicValueVariable,
} from '../schemas/9/dynamic-values.ts';
import type { ContentNode, ContentNodes } from './contentDocument.ts';
import { pluralCategoryOf } from './dynamicValueMessages.ts';
import type { LocaleTag } from './localeTag.ts';
import { type Logic, logicVersions } from './logic.ts';

/**
 * A value as logic reads it: missing, or present with the value itself and,
 * for an attribute with options, the codebook variable whose options give
 * its case keys.
 */
export type LogicValue =
  | Readonly<{ missing: true }>
  | Readonly<{
      missing: false;
      value: unknown;
      variable?: Pick<DynamicValueVariable, 'options'>;
    }>;

/** What the interview, or a preview, knows when logic chooses a version. */
export type LogicInputs = Readonly<{
  /**
   * Whether a condition is met; undefined is read as not met. The caller
   * asks every rule, including those that compare a function's result and
   * those that ask whether a node is the participant.
   */
  conditionMet: (conditionId: string) => boolean | undefined;
  /** A value by its name: `<role>_<variable id>`. */
  valueOf: (name: string) => LogicValue;
  /** The language of the text, whose plural rules a number is read by. */
  locale: LocaleTag;
}>;

/** The number a value is, or undefined when it is not one. */
const numberOf = (value: LogicValue): number | undefined => {
  if (value.missing) return undefined;
  const number = typeof value.value === 'number' ? value.value : Number.NaN;
  return Number.isFinite(number) ? number : undefined;
};

/** The case key that a present value chooses among `keys`, if any. */
const caseOf = (
  value: LogicValue,
  keys: readonly string[],
): string | undefined =>
  value.missing
    ? undefined
    : dynamicValueCaseOf(value.value, value.variable, keys);

const versionMatches = (
  when: 'met' | 'notMet',
  conditionId: string,
  inputs: LogicInputs,
): boolean => {
  const met = inputs.conditionMet(conditionId) === true;
  return when === 'met' ? met : !met;
};

/**
 * The content of the version of `logic` that is shown:
 * - `conditions`: the first version whose condition result matches its
 *   `when`, else `otherwise`;
 * - `answers`: `missing` when the value is missing (`other` for logic with
 *   no `missing` version); else the version for the
 *   case the value chooses (`dynamicValueCaseOf`: for a categorical answer of
 *   several options, the first option in codebook order that has a
 *   version); else `other`;
 * - `number`: `missing` when the value is missing or not a number; else the
 *   version for the number's plural category in the text's language, else
 *   `other`.
 */
export const chooseVersion = <T>(logic: Logic<T>, inputs: LogicInputs): T => {
  switch (logic.kind) {
    case 'conditions':
      return (
        logic.versions.find(({ conditionId, when }) =>
          versionMatches(when, conditionId, inputs),
        )?.content ?? logic.otherwise
      );
    case 'answers': {
      const value = inputs.valueOf(logic.value);
      // Logic without a `missing` version reads `other`, as ICU does.
      if (value.missing) return logic.missing ?? logic.other;
      const key = caseOf(
        value,
        logic.versions.map(({ caseKey }) => caseKey),
      );
      return (
        logic.versions.find(({ caseKey }) => caseKey === key)?.content ??
        logic.other
      );
    }
    case 'number':
    default: {
      const count = numberOf(inputs.valueOf(logic.value));
      if (count === undefined) return logic.missing ?? logic.counted.other;
      const category = pluralCategoryOf(inputs.locale, count);
      return (
        logic.counted.versions.find((each) => each.category === category)
          ?.content ?? logic.counted.other
      );
    }
  }
};

/**
 * One block that a document shows (`shownContent`): a run of markdown or a
 * field, with `at`, its place in the document. `at` gives the block's index
 * and, for a block inside a conditional section, the conditional section's index, the index
 * of the version shown (in `logicVersions` order) and the block's index in
 * that version, and so on: so markdown in two versions of one conditional section
 * is never taken for the same run, and a key built from `at` stays the same
 * while the same version is shown.
 */
export type ShownContentBlock = Readonly<{ at: readonly number[] }> &
  Extract<ContentNode, Readonly<{ kind: 'markdown' | 'field' }>>;

/**
 * The blocks that a document shows, in order, where logic reads `inputs`,
 * as one flat list: each conditional section is replaced by the blocks of the
 * version that it chooses (`chooseVersion`), read in turn.
 */
export const shownContent = (
  nodes: ContentNodes,
  inputs: LogicInputs,
): ShownContentBlock[] => {
  const shown: ShownContentBlock[] = [];
  const visit = (level: ContentNodes, at: readonly number[]) => {
    level.forEach((node, index) => {
      const place = [...at, index];
      if (node.kind !== 'logic') {
        shown.push({ ...node, at: place });
        return;
      }
      const chosen = chooseVersion(node.logic, inputs);
      const version = logicVersions(node.logic).findIndex(
        ({ content }) => content === chosen,
      );
      visit(chosen, [...place, version]);
    });
  };
  visit(nodes, []);
  return shown;
};

/**
 * The fields a document shows, in order, where logic reads `inputs`: the
 * fields of the versions that its conditional sections choose (`shownContent`).
 */
export const shownFieldIds = (
  nodes: ContentNodes,
  inputs: LogicInputs,
): string[] =>
  shownContent(nodes, inputs).flatMap((block) =>
    block.kind === 'field' ? [block.fieldId] : [],
  );
