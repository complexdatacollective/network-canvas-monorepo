import {
  attributesReadBy,
  type Codebook,
  type Condition,
  dynamicAttributesReading,
  dynamicValueNameFor,
  type FilterRule,
  functionInputs,
  type Functions,
  type Stage,
  stageRoleTypes,
  stageRulesOf,
  type TextReadPlace,
  textReads,
} from '@codaco/protocol-validation';

import { codebookOwnerOf } from '../../codebook/codebookOwners.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { isPresenceOperator } from '../../rules/operators.ts';

type Rule = FilterRule | Condition['rules'][number];

/**
 * What keeps one attribute from being encrypted. The protocol schema refuses
 * each of them once it is, wherever it is in the protocol:
 * - `stageRules`, the stages with rules that compare its answers, and how many
 *   each has: in its skip logic, its filter, the filter of a side panel or a
 *   preset, or a condition;
 * - `ownerRules`, the same of the owners in the codebook, whose conditions the
 *   Label and the dynamic attributes read;
 * - `stageFunctions` and `ownerFunctions`, the stages and owners with a
 *   function whose parameter takes its answers to decide what the function
 *   reads (`control`);
 * - `dynamicAttributes`, the names of the dynamic attributes that read its
 *   answers and whose type is not Text.
 *
 * Its answers may be read directly, or through dynamic attributes and
 * functions. Something that only tests whether there is an answer still works
 * once it is encrypted, so it does not count.
 */
export type EncryptionBlockers = Readonly<{
  stageRules: readonly Readonly<{ stage: Readonly<Stage>; count: number }>[];
  ownerRules: readonly Readonly<{ owner: CodebookSubject; count: number }>[];
  stageFunctions: readonly Readonly<Stage>[];
  ownerFunctions: readonly CodebookSubject[];
  dynamicAttributes: readonly string[];
}>;

/** Every owner in the codebook, with where its definitions are read. */
const ownersOf = (
  codebook: Readonly<Codebook>,
): readonly Readonly<{ owner: CodebookSubject; place: TextReadPlace }>[] =>
  [
    ...(['node', 'edge'] as const).flatMap((entity) =>
      Object.keys(codebook[entity] ?? {}).map((type) => ({ entity, type })),
    ),
    { entity: 'ego' } as const,
    { entity: 'interview' } as const,
  ].map((owner) => ({ owner, place: { kind: 'codebook', ...owner } }));

const functionNamesIn = (rules: readonly Rule[]): string[] =>
  rules.flatMap((rule) =>
    rule.type === 'function'
      ? [dynamicValueNameFor({ kind: 'function', id: rule.options.function })]
      : [],
  );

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
        return functionNamesIn([rule]).some((name) => reads(name, place));
      }
      return (
        'attribute' in rule.options &&
        rule.options.attribute !== undefined &&
        compared.has(rule.options.attribute)
      );
    }).length;
  const decidesWhatIsRead = (
    functions: Functions | undefined,
    placeOf: (id: string) => TextReadPlace,
  ): boolean =>
    Object.entries(functions ?? {}).some(([id, use]) =>
      functionInputs(use).some(
        ({ effect, name }) => effect === 'control' && reads(name, placeOf(id)),
      ),
    );

  const stageRules = [];
  const stageFunctions = [];
  for (const stage of stages) {
    const { conditions, functions } = stage;
    const inText: TextReadPlace = {
      kind: 'stage',
      conditions,
      functions,
      typesOf: stageRoleTypes(stage),
    };
    // A rule of skip logic or of a filter is about whichever type it names, so
    // a function that it compares may be read on a node of any type.
    const inRules: TextReadPlace = { kind: 'stage', functions };
    const filterRules = stageRulesOf(stage).flatMap(({ rules }) => rules);
    const count =
      comparing(conditionRules(conditions), inText) +
      comparing(filterRules, inRules);
    if (count > 0) stageRules.push({ stage, count });
    const comparedByFilters = new Set(
      textReads(
        functionNamesIn(filterRules).map((name) => ({ name, place: inRules })),
        codebook,
      ).flatMap(({ parsed }) =>
        parsed.kind === 'function' ? [parsed.id] : [],
      ),
    );
    if (
      decidesWhatIsRead(functions, (id) =>
        comparedByFilters.has(id) ? inRules : inText,
      )
    ) {
      stageFunctions.push(stage);
    }
  }

  const owners = ownersOf(codebook).map(({ owner, place }) => {
    const definition = codebookOwnerOf(codebook, owner);
    return {
      owner,
      count: comparing(conditionRules(definition?.conditions), place),
      decides: decidesWhatIsRead(definition?.functions, () => place),
    };
  });
  return {
    stageRules,
    ownerRules: owners.flatMap(({ owner, count }) =>
      count === 0 ? [] : [{ owner, count }],
    ),
    stageFunctions,
    ownerFunctions: owners.flatMap(({ owner, decides }) =>
      decides ? [owner] : [],
    ),
    dynamicAttributes: reading.flatMap(({ owner, id, name }) =>
      codebookOwnerOf(codebook, owner)?.dynamicAttributes?.[id]?.type === 'text'
        ? []
        : [name],
    ),
  };
};
