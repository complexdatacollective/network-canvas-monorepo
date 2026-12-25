import {
  attributesReadBy,
  type Codebook,
  type Condition,
  definitionOwnersOf,
  dynamicAttributesReading,
  type FilterRule,
  functionNamesInRules,
  functionNamesInSortRules,
  isPresenceOperator,
  isStoredFunctionSortRule,
  ownerDefinitionOf,
  type Stage,
  stageRulesOf,
  stageSortRulesOf,
  stageTextPlace,
  type TextReadPlace,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { CodebookSubject } from '../../protocol-context.ts';

type Rule = FilterRule | Condition['rules'][number];

/**
 * What keeps one attribute from being encrypted. The protocol schema refuses
 * each of them once it is, wherever it is in the protocol:
 * - `stageRules`, the stages with rules that use its answers, and how many each
 *   has: rules that compare them, in its skip logic, its filter, the filter of a
 *   side panel or a preset, or a condition; and sort rules by a dynamic
 *   attribute or a function that reads them;
 * - `ownerRules`, the same of the owners in the codebook, whose conditions the
 *   Label and the dynamic attributes read;
 * - `dynamicAttributes`, the names of the dynamic attributes that read its
 *   answers and whose type is not Text.
 *
 * Its answers may be read directly, or through dynamic attributes and
 * functions. Something that only tests whether there is an answer still works
 * once it is encrypted, so it does not count. A sort rule by the attribute
 * itself is allowed when it is encrypted, so it does not count either.
 */
export type EncryptionBlockers = Readonly<{
  stageRules: readonly Readonly<{ stage: Readonly<Stage>; count: number }>[];
  ownerRules: readonly Readonly<{ owner: CodebookSubject; count: number }>[];
  dynamicAttributes: readonly string[];
}>;

const conditionRules = (
  conditions: Readonly<Record<string, Condition>> | undefined,
): Rule[] => Object.values(conditions ?? {}).flatMap(({ rules }) => rules);

export const encryptionBlockersOf = (
  stages: readonly Readonly<Stage>[],
  codebook: Readonly<Codebook>,
  variableId: string,
): EncryptionBlockers => {
  /** Whether the value `name`, written at `place`, reads the answers. */
  const reads = (name: string, place: TextReadPlace): boolean =>
    attributesReadBy([{ name, place }], codebook).some(
      (read) =>
        read.variableId === variableId &&
        read.variable !== undefined &&
        !read.presenceOnly,
    );
  const reading = dynamicAttributesReading(
    codebook,
    (read) =>
      read.kind === 'attribute' && read.id === variableId && !read.presenceOnly,
  );
  // The ids of attributes and of dynamic attributes are unique together, so
  // the entity that a rule is about need not be compared.
  const compared: ReadonlySet<string> = new Set([
    variableId,
    ...reading.map(({ id }) => id),
  ]);
  const comparing = (rules: readonly Rule[], place: TextReadPlace): number =>
    rules.filter((rule) => {
      if (
        !('operator' in rule.options) ||
        isPresenceOperator(rule.options.operator)
      ) {
        return false;
      }
      if (rule.type === 'function') {
        return functionNamesInRules([rule]).some((name) => reads(name, place));
      }
      return (
        'attribute' in rule.options &&
        rule.options.attribute !== undefined &&
        compared.has(rule.options.attribute)
      );
    }).length;
  const calculated: ReadonlySet<string> = new Set(reading.map(({ id }) => id));
  const sorting = (rules: readonly unknown[], place: TextReadPlace): number =>
    rules.filter((rule) =>
      isStoredFunctionSortRule(rule)
        ? functionNamesInSortRules([rule]).some((name) => reads(name, place))
        : isRecord(rule) &&
          typeof rule.property === 'string' &&
          calculated.has(rule.property),
    ).length;
  const stageRules = [];
  for (const stage of stages) {
    const { conditions, functions } = stage;
    const inText = stageTextPlace(stage);
    // A rule of skip logic or of a filter is about whichever type it names, so
    // a function that it compares may be read on a node of any type.
    const inRules: TextReadPlace = { kind: 'stage', functions };
    const filterRules = stageRulesOf(stage).flatMap(({ rules }) => rules);
    const count =
      comparing(conditionRules(conditions), inText) +
      comparing(filterRules, inRules) +
      sorting(
        stageSortRulesOf(stage).flatMap(({ rules }) => rules),
        inRules,
      );
    if (count > 0) stageRules.push({ stage, count });
  }

  const owners = definitionOwnersOf(codebook).map((owner) => {
    const place: TextReadPlace = { kind: 'codebook', ...owner };
    const definition = ownerDefinitionOf(codebook, owner);
    return {
      owner,
      count: comparing(conditionRules(definition?.conditions), place),
    };
  });
  return {
    stageRules,
    ownerRules: owners.flatMap(({ owner, count }) =>
      count === 0 ? [] : [{ owner, count }],
    ),
    dynamicAttributes: reading.flatMap(({ owner, id, name }) =>
      ownerDefinitionOf(codebook, owner)?.dynamicAttributes?.[id]?.type ===
      'text'
        ? []
        : [name],
    ),
  };
};
