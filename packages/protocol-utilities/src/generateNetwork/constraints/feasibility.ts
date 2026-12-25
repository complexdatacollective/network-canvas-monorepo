import {
  collectEntityTypeReferences,
  type Stage,
  type StructuralCodebook,
  type ValidationContradiction,
  type Variables,
} from '@codaco/protocol-validation';
import type { NcNode, VariableValue } from '@codaco/shared-consts';

import type { ResolvedGenerationConfig } from '../config.ts';
import { isContentStage } from '../contentStages.ts';
import { collectPromptFixedAssignments } from '../nodes.ts';
import { buildEntityConstraints } from './buildConstraints.ts';
import {
  type ComparatorEdge,
  resolveGenerationOrder,
} from './dependencyOrder.ts';
import { describeValue } from './describeValue.ts';
import {
  nodeCountFor,
  type NodeCounts,
  requiredAddedAt,
  requiredEntityCounts,
} from './entityCounts.ts';
import type { ConstraintConflict, ConstraintReasonCode } from './error.ts';
import { comparatorFoldEmptied } from './generateEntityAttributes.ts';
import {
  differentFromGroups,
  emptyGroupBounds,
  groupComparatorEdges,
  intersectGroupConstraints,
  propagateComparatorBounds,
} from './groupConstraints.ts';
import {
  askedVariables,
  checkedConstraints,
  type StageWrite,
} from './presence.ts';
import { solvableComponents, solveComponent } from './solver.ts';
import {
  edgeWriteLineages,
  egoWrites,
  type NodeLineage,
  nodeWriteLineages,
  variablesNoFormAsks,
} from './stageWrites.ts';
import {
  COMPARISON_RULES,
  type ConstrainedVariable,
  type EntityConstraints,
  type VariableConstraints,
} from './types.ts';
import { valueKey } from './uniqueRegistry.ts';
import { delegatedValidationContradictions } from './validationContradictions.ts';
import {
  booleanDomainValues,
  distinctOptionValues,
  MAX_TEXT_DRAW_LENGTH,
  textAnswerLeftBlank,
  valueSpaceSize,
} from './valueSpace.ts';

type EntityScope = {
  entity: 'ego' | 'node' | 'edge';
  entityType?: string;
  entityTypeName?: string;
  variables: Variables | undefined;
  /**
   * Variables of this type whose rules the interview never checks on every
   * route: no form asks them in a field that it always shows (`StageWrite`).
   */
  unvalidated: ReadonlySet<string>;
  /**
   * What the stages write on each set of entities of this type, in interview
   * order. Only the rules that the interview checks on every route with these
   * writes are analysed (`checkedConstraints`).
   */
  lineages: readonly (readonly StageWrite[])[];
  /** The index of the stage that creates the entities of each lineage. */
  lineageStages: readonly number[];
  /**
   * How many entities of this type a form must ask one of `variableIds` on
   * in every interview, in a field that it always shows: the entities whose
   * answers a `unique` rule of one of them is checked on, and which each need
   * a value of their own. Each stage is counted at the fewest entities that it
   * must create (`requiredEntityCounts`). Roster rows are read across
   * `rowIds`, the whole equality group (`variableIds` unless the caller says
   * otherwise): rows repeating one of the group's values spend it once between
   * them (`nodeCountFor`).
   */
  requiredCountFor: (
    variableIds: readonly string[],
    rowIds?: readonly string[],
  ) => number;
  /**
   * Each prompt's `additionalAttributes`, as the nodes that it creates are
   * given them, with what the stages write on those nodes.
   */
  fixedAssignments: readonly FixedAssignment[];
  /**
   * The fewest people that the stage at `stageIndex` must add without a row
   * (`requiredAddedAt`), and how many prompts it has. Absent for a scope that
   * no prompt creates.
   */
  creationAt?: (stageIndex: number) => Readonly<{
    count: number;
    prompts: number;
  }>;
};

/**
 * One prompt's `additionalAttributes`, the index of its stage, and what the
 * stages write on the nodes that it creates.
 */
type FixedAssignment = Readonly<{
  values: Readonly<Record<string, VariableValue>>;
  stageIndex: number;
  promptIndex: number | undefined;
  lineage: readonly StageWrite[];
}>;

const NO_UNVALIDATED_VARIABLES: ReadonlySet<string> = new Set();
const NO_FIXED_ASSIGNMENTS: readonly FixedAssignment[] = [];

/** The rules that the interview checks on every route, and those it may check. */
const ALWAYS_ASKED = { whenShown: false } as const;
const ASKED_WHEN_SHOWN = { whenShown: true } as const;

// The reference-bearing constraints that can merge two variables into one
// group: `sameAs` directly, and a comparator as one link of a non-strict cycle.
const MERGING_RULES = ['sameAs', ...COMPARISON_RULES] as const;

// Reference-bearing constraint keys, checked against a cycle's members to
// report only the rules actually involved in it.
const REFERENCE_RULES = [...MERGING_RULES, 'differentFrom'] as const;

function namesOf(entity: EntityConstraints, ids: string[]): string[] {
  return ids.map((id) => entity.get(id)?.entry.name ?? id);
}

/**
 * The variables of `variables` that no step of `lineages` asks in a field
 * that a form always shows. Their rules are not checked on every route: a
 * field inside a conditional section may never be shown, and a value that is
 * given without a form is never checked (`StageWrite`).
 */
function variablesNotAlwaysAsked(
  variables: Variables | undefined,
  lineages: readonly (readonly StageWrite[])[],
  today: string,
): Set<string> {
  const entity = buildEntityConstraints(variables, today);
  const asked = askedVariables(entity, lineages, ALWAYS_ASKED);
  return new Set([...entity.keys()].filter((id) => !asked.has(id)));
}

/**
 * Whether a collected reference belongs to a stage `generateNetwork` runs no
 * handler for — the one kind of naming that is no evidence of a value at all.
 *
 * A content stage names its types through the same schema tags a creating stage
 * does, but the dispatch does nothing for it: `CONTENT_STAGE_TYPES` is that
 * dispatch's own list, so a stage type this passes over is one the generator
 * provably neither creates an entity of nor writes an attribute onto. Anything
 * this cannot place on such a stage is read as a writer's — a path rooted
 * outside the stage list, an index naming no stage, and above all a stage type
 * neither the dispatch nor this list knows — because reading a writer as a
 * content stage would drop a scope whose values really are drawn, which is the
 * failure that emits an invalid value rather than merely refusing a good
 * protocol.
 *
 * The stage is read off the hit's own value path, whose root is the `stages`
 * array the caller passes in, exactly as `isBinPromptAssignment` reads it.
 */
function referencedByContentStage(
  path: readonly (string | number)[],
  stages: Stage[],
): boolean {
  const [root, stageIndex] = path;
  if (root !== 'stages' || typeof stageIndex !== 'number') return false;
  const stage = stages[stageIndex];
  return stage !== undefined && isContentStage(stage);
}

/**
 * Whether a collected reference belongs to a stage that writes only onto
 * entities some other stage created — the second kind of naming that is no
 * evidence of an entity.
 *
 * `handleAlterForm` and `handleAlterEdgeForm` create nothing: each reads the
 * existing population through `getStageFilteredNodes`/`getStageFilteredEdges`
 * and fills the variables its form renders on what it finds. Over a type
 * nothing creates, that population is empty, both loops run zero times, and no
 * value is drawn.
 *
 * The interview does the same, which is what makes this a statement about
 * validation rather than only about the draw. Both interfaces short-circuit on
 * an empty item list — `AlterForm.tsx` and `AlterEdgeForm.tsx` each compute
 * `mode === 'form' && items.length === 0`, call `moveForward()` from an effect
 * and `return null` — so no `SlidesForm` mounts, no `Field` renders, and
 * nothing is submitted. A rule is a form-field mechanism, so a rule declared on
 * such a type is never applied, and analysing it refuses a protocol over a
 * variable the run never reaches.
 *
 * Asked of the stage rather than of the reference site, as
 * {@link referencedByContentStage} is, and for the same reason: the answer is a
 * property of the handler, not of the tag. It is deliberately narrower than
 * "every stage that creates nothing" — a display-only reference site on a
 * writing stage still counts, and so does a bin's subject or a census prompt's
 * node types, because
 * distinguishing those would collapse the two readers `carriesNothing` weighs
 * against each other. What makes these two safe to drop is that a creating
 * stage names its own type through the same tags, so a type whose every naming
 * comes from a form is one no stage in the protocol creates at all — leaving
 * the counter with nothing it could have failed to model.
 */
function referencedByPopulationForm(
  path: readonly (string | number)[],
  stages: Stage[],
): boolean {
  const [root, stageIndex] = path;
  if (root !== 'stages' || typeof stageIndex !== 'number') return false;
  const stage = stages[stageIndex];
  return stage?.type === 'AlterForm' || stage?.type === 'AlterEdgeForm';
}

/**
 * The node and edge types that a protocol's stages name in a way that could
 * put a value on an entity: as a subject, as a prompt's created edge, or as a
 * filter rule's target.
 *
 * Read from the schema's own reference tags rather than from a hand-listed set
 * of stage keys: a stage type added to the schema later names its types through the same tags, so it
 * counts as a use — and keeps its scope analysed — without anything here being
 * updated.
 *
 * The tags describe the protocol, though, and not what the generator does with
 * it, so a stage that only DISPLAYS a type names it just as loudly as one that
 * creates it. What the tags cannot see, two predicates ask of the handlers.
 * {@link referencedByContentStage} drops a type only a Narrative puts on a
 * canvas, which has no entity to hold a value because `generateNetwork` runs
 * nothing for that stage. {@link referencedByPopulationForm} drops a type only
 * an alter form names, which has none either: the form writes onto a population
 * it did not create, and over a type nothing creates that population is empty.
 * Both are asked of the stage rather than of the reference site, because the
 * handler is where the answer actually lives — a Sociogram prompt's
 * `edges.display` names an edge type its stage will not create either, and that
 * finer reading belongs to the counter, which already draws it from
 * `edges.create` alone.
 */
function collectReferencedScopes(stages: Stage[]): {
  node: ReadonlySet<string>;
  edge: ReadonlySet<string>;
} {
  const node = new Set<string>();
  const edge = new Set<string>();

  for (const hit of collectEntityTypeReferences({ stages })) {
    if (referencedByContentStage(hit.path, stages)) continue;
    if (referencedByPopulationForm(hit.path, stages)) continue;
    (hit.entity === 'edge' ? edge : node).add(hit.typeId);
  }

  return { node, edge };
}

/**
 * Groups joined by comparators, as the sets that have to be satisfiable
 * together. Reporting per component rather than per variable describes a chain
 * once, instead of naming each link of it as its own conflict.
 */
function comparatorComponents(edges: readonly ComparatorEdge[]): string[][] {
  const adjacency = new Map<string, Set<string>>();

  const link = (from: string, to: string): void => {
    const neighbours = adjacency.get(from) ?? new Set<string>();
    neighbours.add(to);
    adjacency.set(from, neighbours);
  };

  for (const edge of edges) {
    link(edge.lower, edge.upper);
    link(edge.upper, edge.lower);
  }

  const seen = new Set<string>();
  const components: string[][] = [];

  for (const start of adjacency.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);

    const component: string[] = [];
    const pending = [start];
    while (pending.length > 0) {
      const group = pending.pop();
      if (group === undefined) break;
      component.push(group);
      for (const next of adjacency.get(group) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        pending.push(next);
      }
    }

    components.push(component);
  }

  return components;
}

type DelegatedConflict = {
  reasonCode: ConstraintReasonCode;
  variableIds: string[];
  rules: string[];
  reason: string;
};

/**
 * Preserves generation's researcher-facing diagnostics while the validation
 * package owns the decision that a contradiction exists.
 */
function adaptDelegatedContradiction(
  contradiction: ValidationContradiction,
  entity: EntityConstraints,
  groups: ReadonlyMap<string, ConstrainedVariable>,
  groupOf: ReadonlyMap<string, string>,
  membersOf: ReadonlyMap<string, string[]>,
): DelegatedConflict {
  const participants = new Set(contradiction.variableIds);
  const variableIds = [...entity.keys()].filter((id) => participants.has(id));
  const strippedRules = [
    ...new Set(contradiction.strips.map(({ rule }) => rule)),
  ];

  if (contradiction.class === 'invertedBounds') {
    const variable = entity.get(variableIds[0] ?? '');
    const [minimum, maximum] = contradiction.strips;
    if (maximum === undefined) {
      if (
        minimum?.rule === 'maxSelected' &&
        variable?.constraints.required &&
        variable.constraints.maxSelected === 0
      ) {
        return {
          variableIds,
          rules: ['required', 'maxSelected'],
          reasonCode: 'requiredEmptySelection',
          reason:
            'maxSelected 0 permits only an empty selection, which required rejects',
        };
      }
      if (
        minimum?.rule === 'maxLength' &&
        variable?.constraints.required &&
        variable.constraints.maxLength === 0
      ) {
        return {
          variableIds,
          rules: ['required', 'maxLength'],
          reasonCode: 'requiredEmptyText',
          reason:
            'maxLength 0 permits only an empty string, which required rejects',
        };
      }
      return {
        variableIds,
        rules: strippedRules,
        reasonCode: contradiction.class,
        reason: contradiction.message,
      };
    }
    const valueOf = (rule: string): number | undefined => {
      if (rule === 'minLength' || rule === 'maxLength') {
        return variable?.constraints[rule];
      }
      if (rule === 'minValue' || rule === 'maxValue') {
        return variable?.constraints[rule];
      }
      if (rule === 'minSelected' || rule === 'maxSelected') {
        return variable?.constraints[rule];
      }
      return undefined;
    };
    const minimumValue = valueOf(minimum.rule);
    const maximumValue = valueOf(maximum.rule);
    if (minimumValue !== undefined && maximumValue !== undefined) {
      return {
        variableIds,
        rules: strippedRules,
        reasonCode: 'invertedBounds',
        reason: `${minimum.rule} ${minimumValue} exceeds ${maximum.rule} ${maximumValue}`,
      };
    }
  }

  if (contradiction.class === 'minSelectedExceedsOptions') {
    const variable = entity.get(variableIds[0] ?? '');
    const minimum = variable?.constraints.minSelected;
    const optionCount =
      variable === undefined
        ? undefined
        : distinctOptionValues(variable.entry).length;
    if (minimum !== undefined && optionCount !== undefined) {
      return {
        variableIds,
        rules: strippedRules,
        reasonCode: 'minSelectedExceedsOptions',
        reason: `minSelected ${minimum} exceeds the ${optionCount} available options`,
      };
    }
  }

  if (contradiction.class === 'conflictingReferencePair') {
    return {
      variableIds,
      rules: ['sameAs', 'differentFrom'],
      reasonCode: 'conflictingReferencePair',
      reason: 'these attributes are required to be both equal and different',
    };
  }

  if (contradiction.class === 'strictComparatorCycle') {
    return {
      variableIds,
      rules: REFERENCE_RULES.filter((rule) =>
        variableIds.some(
          (id) => entity.get(id)?.constraints[rule] !== undefined,
        ),
      ),
      reasonCode: 'strictComparatorCycle',
      reason:
        'these attributes reference each other in a cycle that no assignment can satisfy',
    };
  }

  const representatives = new Set(
    variableIds.map((id) => groupOf.get(id) ?? id),
  );
  if (variableIds.length > 1 && representatives.size === 1) {
    const [representative] = representatives;
    const memberIds = membersOf.get(representative ?? '') ?? variableIds;
    if (memberIds.length > 1) {
      const intersected = groups.get(representative ?? '');
      const members = memberIds.flatMap((id) => {
        const member = entity.get(id);
        return member === undefined ? [] : [member];
      });

      if (intersected !== undefined) {
        const crossings = emptyGroupBounds(members, intersected.constraints);
        if (crossings.length > 0) {
          const held = MERGING_RULES.filter((rule) =>
            memberIds.some((id) => {
              const target = entity.get(id)?.constraints[rule];
              return target !== undefined && memberIds.includes(target);
            }),
          );
          return {
            variableIds,
            rules: [
              ...held,
              ...crossings.flatMap((crossing) => crossing.rules),
            ],
            reasonCode: 'sharedBounds',
            reason:
              'these attributes are held to a single value, but their bounds do not ' +
              `overlap: ${crossings.map((crossing) => crossing.detail).join('; ')}`,
          };
        }
      }

      const offerings = variableIds.map((id) => {
        const member = entity.get(id);
        return {
          name: member?.entry.name ?? id,
          values:
            member === undefined ? [] : distinctOptionValues(member.entry),
        };
      });
      if (
        offerings.length > 1 &&
        offerings.every(({ values }) => values.length > 0)
      ) {
        const shared = offerings.reduce<Set<string | number | boolean>>(
          (intersection, { values }) =>
            new Set(values.filter((value) => intersection.has(value))),
          new Set(offerings[0]?.values ?? []),
        );
        if (shared.size === 0) {
          return {
            variableIds,
            rules: ['sameAs'],
            reasonCode: 'disjointOptions',
            reason: `the options offered by ${offerings
              .map(
                ({ name, values }) =>
                  `"${name}" (${values.map(String).join(', ')})`,
              )
              .join(' and by ')} have no value in common`,
          };
        }
      }
    }
  }

  if (contradiction.class === 'disjointBounds') {
    return {
      variableIds,
      rules: REFERENCE_RULES.filter((rule) =>
        variableIds.some(
          (id) => entity.get(id)?.constraints[rule] !== undefined,
        ),
      ),
      reasonCode: 'disjointBounds',
      reason:
        'the comparisons between these attributes do not fit inside the bounds they declare',
    };
  }

  const solvedRules = solvedComponentRules(entity, variableIds);
  return {
    variableIds,
    rules: [...new Set([...solvedRules, ...strippedRules])],
    reasonCode: contradiction.class,
    reason:
      contradiction.class === 'sameAsGroupConflict'
        ? contradiction.message
        : 'no combination of values these rules allow can satisfy all of them at once',
  };
}

/**
 * The contradictions in the rules that one variable declares on its own, which
 * the shared analyser does not check (`delegatedValidationContradictions`).
 */
function ownRuleConflicts(
  id: string,
  constraints: VariableConstraints,
): DelegatedConflict[] {
  const found: DelegatedConflict[] = [];

  // The schema bounds neither length rule, so an imported protocol can ask
  // for a value no run can build: a floor of a billion characters reaches
  // `padEnd` and throws, and floors well short of that allocate hundreds of
  // megabytes into the tab running the preview.
  //
  // Refused here rather than clamped at the draw. Clamping would emit a value
  // shorter than its own `minLength` — data the interview's own validator
  // rejects — and the draw, which finds no value that meets the rule, would
  // leave the answer blank on every entity, so the protocol is turned away
  // before a seed is consulted instead. A `maxLength` above the cap needs no
  // refusal: `textDrawLength` draws shorter, which satisfies it, and the value
  // space is counted at that same length.
  if (
    constraints.minLength !== undefined &&
    constraints.minLength > MAX_TEXT_DRAW_LENGTH
  ) {
    found.push({
      variableIds: [id],
      rules: ['minLength'],
      reason: `minLength ${constraints.minLength} exceeds the ${MAX_TEXT_DRAW_LENGTH} characters a generated value can hold`,
      reasonCode: 'textGenerationLimit',
    });
  }

  // Schema R1 prevents this in validated protocols; hand-built codebooks still need the guard.
  // A ceiling below zero contradicts more than `maxLength: 0` does: no
  // string's length can be at or under it, so the runtime's maxLength
  // validator rejects every string it is handed — `""` included, with "Too
  // long. Enter fewer than -1 characters." Only a blank answer passes it, so
  // it contradicts the answer that every route gives (`AskedFields`), which
  // is a required one. A negative `minLength` is the mirror image and
  // deliberately left alone: no string is shorter than a negative floor, so
  // that rule is vacuous, not broken.
  if (constraints.maxLength !== undefined && constraints.maxLength < 0) {
    found.push({
      variableIds: [id],
      rules: ['maxLength'],
      reason: `maxLength ${constraints.maxLength} permits no string at all`,
      reasonCode: 'negativeTextMaximum',
    });
  }

  // Schema R1 prevents this in validated protocols; hand-built codebooks still need the guard.
  // The selection sibling, on the same reasoning: a negative `maxSelected`
  // rejects every array including the empty one, while a negative
  // `minSelected` is vacuous. Value bounds are not checked this way —
  // `minValue` and `maxValue` bound a number, which has no floor at zero.
  if (constraints.maxSelected !== undefined && constraints.maxSelected < 0) {
    found.push({
      variableIds: [id],
      rules: ['maxSelected'],
      reason: `maxSelected ${constraints.maxSelected} permits no selection at all`,
      reasonCode: 'negativeSelectionMaximum',
    });
  }

  const window = constraints.dateWindow;
  if (
    window?.min !== undefined &&
    window.max !== undefined &&
    window.min > window.max
  ) {
    found.push({
      variableIds: [id],
      rules: ['parameters'],
      reason: `the date range ${window.min} to ${window.max} is empty`,
      reasonCode: 'emptyDateRange',
    });
  }

  // A variable naming the same target for both `sameAs` and `differentFrom`
  // forces that pair into one equality group whose `differentFrom` then
  // points at itself; `resolveGenerationOrder`'s cycle detection already
  // reports that self-loop, so no separate check is needed here.

  return found;
}

/**
 * The contradictions in the rules that an entity type declares, which no
 * value meets whatever the other answers are and however many entities there
 * are: the shared analyser's (`delegatedValidationContradictions`) and each
 * variable's own (`ownRuleConflicts`), as `analyseEntity` reports them.
 *
 * Read by `SyntheticInterview`, which has no feasibility pass: its entities
 * are the ones the caller asks for, so it refuses only an answer that the draw
 * leaves blank because the rules of the answer contradict one another.
 * `variables` are the type's codebook variables, with the rendering of any
 * NetworkComposer field folded in, and `entity` the rules built from them.
 */
export function declaredRuleConflicts(
  subject: Pick<EntityScope, 'entity' | 'entityType' | 'entityTypeName'>,
  variables: Record<string, unknown>,
  entity: EntityConstraints,
): ConstraintConflict[] {
  const { membersOf, groupOf } = resolveGenerationOrder(entity);
  const groups = intersectGroupConstraints(entity, membersOf);
  const found = [
    ...delegatedValidationContradictions(
      variables,
      NO_UNVALIDATED_VARIABLES,
    ).map((contradiction) =>
      adaptDelegatedContradiction(
        contradiction,
        entity,
        groups,
        groupOf,
        membersOf,
      ),
    ),
    ...[...entity].flatMap(([id, { constraints }]) =>
      ownRuleConflicts(id, constraints),
    ),
  ];

  return found.map(({ variableIds, rules, reason, reasonCode }) => ({
    entity: subject.entity,
    ...(subject.entityType !== undefined
      ? { entityType: subject.entityType }
      : {}),
    ...(subject.entityTypeName !== undefined
      ? { entityTypeName: subject.entityTypeName }
      : {}),
    variableIds,
    variableNames: namesOf(entity, variableIds),
    rules,
    reason,
    reasonCode,
  }));
}

/** The values of a Boolean or ordinal variable, or undefined for any other. */
function enumerableValuesOf(
  variable: ConstrainedVariable | undefined,
): (string | number | boolean)[] | undefined {
  if (variable === undefined) return undefined;
  const { entry } = variable;
  if (entry.type === 'boolean') return booleanDomainValues(entry);
  if (entry.type === 'ordinal') return distinctOptionValues(entry);
  return undefined;
}

type Report = (
  variableIds: string[],
  rules: string[],
  reason: string,
  reasonCode: ConstraintReasonCode,
) => void;

/**
 * The values that a `unique` variable's answers can take, as feasibility
 * reads them, and the entities that must hold one.
 */
export type UniqueSpace = Readonly<{
  /** The variable that declares `unique`. */
  id: string;
  /**
   * The variables that a checked rule holds equal to it on every lineage
   * that asks it, itself among them (`membersOnEveryAsker`).
   */
  members: readonly string[];
  /** How many entities must hold a value of their own (`requiredCountFor`). */
  holders: number;
  /** How many of its values prompts give before any form asks it. */
  taken: number;
  /**
   * How many values are left for the answers, or `unbounded` once there are
   * at least as many as `holders` and `taken` need. A text answer that the
   * generator leaves blank claims no value, so its space is read as unbounded
   * (`textAnswerLeftBlank`).
   */
  size: number | 'unbounded';
  /** How many values the generator can draw for it in all, or `unbounded`. */
  values: number | 'unbounded';
  /** The prompts whose values fix the answer (`PromptPin`). */
  pins: readonly PromptPin[];
}>;

/**
 * A prompt whose values fix a `unique` answer of every person that it adds.
 * The prompt gives a variable that a checked rule holds equal to the answer
 * (`sameAs`), and the form that adds the people does not ask that variable.
 * So each of them can only give that value, and only one of them can hold
 * it.
 */
export type PromptPin = Readonly<{
  stageIndex: number;
  promptIndex: number;
  /** The variables that the prompt gives, which are held equal to the answer. */
  given: readonly string[];
  /**
   * The value, as `valueKey` reads it, or null where the prompt gives those
   * variables different values and no answer can match both.
   */
  value: string | null;
}>;

/**
 * Reads the `unique` value space of each variable of `entity`
 * (`UniqueSpace`).
 *
 * `unique` is a variable's own rule, so it is checked on the entities that a
 * form asks it on, and each of them needs a value of its own: the variable
 * is `required`, or no rule here would apply (`AskedFields`). A value that an
 * entity is given without a form is never checked against it, but it is
 * present, so a value given before every form that asks the variable is one
 * that none of those answers can take (`givenValues`). A roster row is
 * counted for the values it carries, so three rows all carrying `a` build
 * one node between them.
 *
 * Measured against the rules of the variables that are present with it,
 * because a variable held equal to a narrower one reaches only the narrower
 * value space, however wide its own is. Only the members that a checked rule
 * joins to it on every lineage that asks it are read: the entities of a
 * lineage that does not join them are not held to the narrower space
 * (`membersOnEveryAsker`).
 */
function uniqueSpaceReader(
  scope: EntityScope,
  config: ResolvedGenerationConfig,
  declared: EntityConstraints,
  entity: EntityConstraints,
  membersOf: ReadonlyMap<string, readonly string[]>,
  groupOf: ReadonlyMap<string, string>,
): (id: string) => UniqueSpace {
  /** Whether a lineage asks `id` in a field that every route answers. */
  const asksOn = (lineage: readonly StageWrite[], id: string): boolean =>
    askedVariables(declared, [lineage], ALWAYS_ASKED).has(id);

  /**
   * The members of `id`'s group that a checked rule joins to it on every
   * lineage that asks it (`checkedConstraints` over that lineage alone).
   */
  const membersOnEveryAsker = (id: string): string[] => {
    const all = membersOf.get(groupOf.get(id) ?? id) ?? [id];
    if (all.length === 1) return [...all];
    let common = new Set(all);
    for (const lineage of scope.lineages) {
      if (!asksOn(lineage, id)) continue;
      const own = resolveGenerationOrder(
        checkedConstraints(declared, [lineage], ALWAYS_ASKED),
      );
      const joined = new Set(own.membersOf.get(own.groupOf.get(id) ?? id));
      common = new Set([...common].filter((member) => joined.has(member)));
    }
    return all.filter((member) => member === id || common.has(member));
  };

  /**
   * How many distinct values of `id` prompts give before any form asks it, on
   * people that no form ever asks it: the values that no answer to a form that
   * asks it can take. Counted only where each is certain to be a value that
   * the answers could otherwise take: one of the Boolean or ordinal values of
   * every member of the group.
   */
  const givenValues = (
    id: string,
    groupVariable: ConstrainedVariable,
    members: readonly string[],
  ): number => {
    const firstAsker = Math.min(
      ...scope.lineages.flatMap((lineage, index) =>
        asksOn(lineage, id) ? [scope.lineageStages[index] ?? -1] : [],
      ),
    );
    const domain = enumerableValues(groupVariable, members);
    if (domain === undefined) return 0;
    const given = new Set<string>();
    for (const { values, stageIndex, lineage } of scope.fixedAssignments) {
      const value = values[id];
      if (value === undefined || value === null) continue;
      if (stageIndex >= firstAsker) continue;
      if (askedVariables(declared, [lineage], ASKED_WHEN_SHOWN).has(id)) {
        continue;
      }
      if (domain.some((candidate) => candidate === value)) {
        given.add(JSON.stringify(value));
      }
    }
    return given.size;
  };

  /**
   * The values of a Boolean or ordinal variable that every member of its group
   * offers, or undefined for any other variable.
   */
  const enumerableValues = (
    groupVariable: ConstrainedVariable,
    members: readonly string[],
  ): (string | number | boolean)[] | undefined => {
    let domain = enumerableValuesOf(groupVariable);
    for (const member of members) {
      const offered = enumerableValuesOf(entity.get(member));
      if (domain === undefined || offered === undefined) return undefined;
      domain = domain.filter((value) => offered.includes(value));
    }
    return domain;
  };

  /**
   * The prompts whose values fix the answer to `id` of every person that they
   * add (`PromptPin`). Read from the form that adds the people alone, because
   * that form checks the answer against the people who exist then, whatever a
   * later form asks.
   */
  const pinsOf = (id: string): PromptPin[] => {
    const pins: PromptPin[] = [];
    for (const assignment of scope.fixedAssignments) {
      const { values, stageIndex, promptIndex, lineage } = assignment;
      const adding = lineage[0];
      if (adding === undefined || promptIndex === undefined) continue;
      const form = [[adding]];
      const own = buildEntityConstraints(
        scope.variables,
        config.today,
        variablesNotAlwaysAsked(scope.variables, form, config.today),
      );
      const checked = checkedConstraints(own, form, ALWAYS_ASKED);
      if (checked.get(id)?.constraints.unique !== true) continue;
      if (!askedVariables(own, form, ALWAYS_ASKED).has(id)) continue;

      const asked = askedVariables(own, form, ASKED_WHEN_SHOWN);
      const order = resolveGenerationOrder(checked);
      const group = order.membersOf.get(order.groupOf.get(id) ?? id) ?? [];
      const given: string[] = [];
      const fixed = new Set<string>();
      for (const member of group) {
        if (member === id || asked.has(member)) continue;
        const value = values[member];
        if (value === undefined || value === null) continue;
        given.push(member);
        fixed.add(valueKey(value));
      }
      if (given.length === 0) continue;
      pins.push({
        stageIndex,
        promptIndex,
        given,
        value: fixed.size === 1 ? [...fixed][0]! : null,
      });
    }
    return pins;
  };

  return (id) => {
    const variable = entity.get(id);
    const members = membersOnEveryAsker(id);
    const pins = pinsOf(id);
    const holders = scope.requiredCountFor([id], members);
    const groupVariable =
      intersectGroupConstraints(entity, new Map([[id, [...members]]])).get(
        id,
      ) ?? variable;
    if (
      groupVariable === undefined ||
      textAnswerLeftBlank(groupVariable.constraints)
    ) {
      return {
        id,
        members,
        holders,
        taken: 0,
        size: 'unbounded',
        values: 'unbounded',
        pins,
      };
    }
    const taken = givenValues(id, groupVariable, members);
    const spaceSize = valueSpaceSize(groupVariable, holders + taken);
    const size =
      spaceSize === 'unbounded' ? spaceSize : Math.max(0, spaceSize - taken);
    return {
      id,
      members,
      holders,
      taken,
      size,
      values: valueSpaceSize(groupVariable, Number.MAX_SAFE_INTEGER),
      pins,
    };
  };
}

/**
 * Where prompts fix a `unique` answer (`PromptPin`), whether the people that
 * their stages must add need more values than the prompts give: each of them
 * can only give the value of their prompt, and only one of them can hold
 * each value. A stage is read only where every one of its prompts fixes the
 * answer, because its people may be added through any prompt. Each such
 * stage is checked alone and all of them together. Undefined where the values
 * are enough.
 */
function pinnedShortfall(
  scope: EntityScope,
  pins: readonly PromptPin[],
): Readonly<{ holders: number; values: number }> | undefined {
  if (scope.creationAt === undefined || pins.length === 0) return undefined;
  const byStage = new Map<number, PromptPin[]>();
  for (const pin of pins) {
    byStage.set(pin.stageIndex, [...(byStage.get(pin.stageIndex) ?? []), pin]);
  }

  let holders = 0;
  const all = new Set<string>();
  for (const [stageIndex, stagePins] of byStage) {
    const { count, prompts } = scope.creationAt(stageIndex);
    if (count === 0 || stagePins.length < prompts) continue;
    const values = new Set(
      stagePins.flatMap(({ value }) => (value === null ? [] : [value])),
    );
    if (count > values.size) return { holders: count, values: values.size };
    holders += count;
    for (const value of values) all.add(value);
  }
  return holders > all.size ? { holders, values: all.size } : undefined;
}

function analyseEntity(
  scope: EntityScope,
  config: ResolvedGenerationConfig,
): ConstraintConflict[] {
  const declared = buildEntityConstraints(
    scope.variables,
    config.today,
    scope.unvalidated,
  );
  // A rule is analysed only where the interview checks it on every route: a
  // form that always shows the field of the variable that declares it is
  // submitted while the rule's target has a value (`checkedConstraints`). So
  // two variables that `sameAs` joins form a group only where both are
  // present on one entity and a form asks the one that declares the rule. The
  // draw holds a value that a node is given in the `unique` slots of the
  // groups that the interview may check (`uniqueSlotsHeldEqual`).
  const entity = checkedConstraints(declared, scope.lineages, ALWAYS_ASKED);
  const conflicts: ConstraintConflict[] = [];

  const { order, membersOf, groupOf, cycles } = resolveGenerationOrder(entity);
  const groups = intersectGroupConstraints(entity, membersOf);
  const uniqueReported = new Set<string>();
  // Groups an earlier check has already refused. The complete search below
  // skips components touching them: re-proving a contradiction that already
  // has a targeted message would only report it twice, less usefully. Kept
  // by variable as well, for the checks of a prompt's values, which read the
  // rules of the nodes that the prompt creates and so form groups of their
  // own.
  const implicated = new Set<string>();
  const implicatedIds = new Set<string>();

  /** Every declared variable belonging to one of these groups, in codebook order. */
  const idsInGroups = (representatives: readonly string[]): string[] => {
    const members = new Set(representatives);
    return [...entity.keys()].filter((id) =>
      members.has(groupOf.get(id) ?? id),
    );
  };

  const report: Report = (variableIds, rules, reason, reasonCode) => {
    for (const id of variableIds) {
      const group = groupOf.get(id) ?? id;
      implicated.add(group);
      for (const member of membersOf.get(group) ?? [id]) {
        implicatedIds.add(member);
      }
      implicatedIds.add(id);
    }
    conflicts.push({
      entity: scope.entity,
      ...(scope.entityType !== undefined
        ? { entityType: scope.entityType }
        : {}),
      ...(scope.entityTypeName !== undefined
        ? { entityTypeName: scope.entityTypeName }
        : {}),
      variableIds,
      variableNames: namesOf(entity, variableIds),
      rules,
      reason,
      reasonCode,
    });
  };

  for (const contradiction of delegatedValidationContradictions(
    scope.variables,
    scope.unvalidated,
    entity,
  )) {
    const delegated = adaptDelegatedContradiction(
      contradiction,
      entity,
      groups,
      groupOf,
      membersOf,
    );
    report(
      delegated.variableIds,
      delegated.rules,
      delegated.reason,
      delegated.reasonCode,
    );
  }

  const uniqueSpaceOf = uniqueSpaceReader(
    scope,
    config,
    declared,
    entity,
    membersOf,
    groupOf,
  );

  for (const [id, variable] of entity) {
    const { constraints } = variable;

    for (const conflict of ownRuleConflicts(id, constraints)) {
      report(
        conflict.variableIds,
        conflict.rules,
        conflict.reason,
        conflict.reasonCode,
      );
    }

    if (!constraints.unique) continue;
    if (scope.entity === 'ego') {
      report(
        [id],
        ['unique'],
        'unique is not supported on ego attributes',
        'uniqueEgo',
      );
      continue;
    }

    const { members, holders, taken, size, pins } = uniqueSpaceOf(id);
    if (size !== 'unbounded' && size < holders && !uniqueReported.has(id)) {
      uniqueReported.add(id);
      report(
        [...members],
        ['unique'],
        taken > 0
          ? `only ${size} distinct values are left once prompts give ${taken} of them, but ${holders} ${scope.entity}s of this type must be added`
          : `only ${size} distinct values are possible${members.length > 1 ? ' once these attributes are held equal' : ''}, but ${holders} ${scope.entity}s of this type must be added`,
        'insufficientUniqueValues',
      );
      continue;
    }

    const pinned = pinnedShortfall(scope, pins);
    if (pinned !== undefined && !uniqueReported.has(id)) {
      uniqueReported.add(id);
      const given = new Set(pins.flatMap((pin) => pin.given));
      report(
        Object.keys(scope.variables ?? {}).filter(
          (candidate) => candidate === id || given.has(candidate),
        ),
        ['unique', 'additionalAttributes'],
        `prompts give ${pinned.values} distinct values to attributes that must be the same as this one, but ${pinned.holders} ${scope.entity}s that those prompts add must answer it`,
        'insufficientUniqueValues',
      );
    }
  }

  // Comparators only contradict each other as a system: `a < b < c` on `[0, 1]`
  // has three pairs that each fit and no assignment that does. Propagation
  // settles the whole system, and a group left with an empty range is a chain
  // the declared bounds cannot hold. It reports only the groups its own walks
  // emptied — a group whose range had already crossed over is one of the two
  // checks above, a single variable's bounds or a group's members' against each
  // other, and neither needs a comparator to be wrong.
  const edges = groupComparatorEdges(entity, groupOf);
  const {
    groups: propagated,
    inverted,
    incomparable,
  } = propagateComparatorBounds(groups, order, edges);
  const cyclicGroups = new Set(
    cycles.flat().map((id) => groupOf.get(id) ?? id),
  );

  for (const component of comparatorComponents(edges)) {
    if (!component.some((group) => inverted.has(group))) continue;
    if (component.some((group) => implicated.has(group))) continue;
    // A cycle is reported below with the reason that describes it; its members'
    // bounds crossing over is that same contradiction counted twice.
    if (component.some((group) => cyclicGroups.has(group))) continue;

    const ids = idsInGroups(component);
    const rules = COMPARISON_RULES.filter((rule) =>
      ids.some((id) => {
        const target = entity.get(id)?.constraints[rule];
        return target !== undefined && entity.has(target);
      }),
    );

    // A comparison whose ends are a number and a date has no satisfying pair of
    // values at bounds of any width, so naming the bounds would send its author
    // to widen a range that was never the problem.
    report(
      ids,
      rules,
      component.some((group) => incomparable.has(group))
        ? 'a number is compared against a date here, which no assignment can satisfy'
        : 'the comparisons between these attributes do not fit inside the bounds they declare',
      component.some((group) => incomparable.has(group))
        ? 'numberDateComparison'
        : 'disjointBounds',
    );
  }

  for (const cycle of cycles) {
    if (cycle.some((id) => implicated.has(groupOf.get(id) ?? id))) continue;
    const rules = REFERENCE_RULES.filter((rule) =>
      cycle.some((id) => entity.get(id)?.constraints[rule] !== undefined),
    );
    // Without a comparator the group is held together by `sameAs` alone, so the
    // contradiction is a `differentFrom` inside it rather than a chain of
    // mutual references.
    const involvesComparator = COMPARISON_RULES.some((rule) =>
      rules.includes(rule),
    );

    report(
      cycle,
      rules,
      involvesComparator
        ? 'these attributes reference each other in a cycle that no assignment can satisfy'
        : 'these attributes are required to be both equal and different',
      involvesComparator ? 'strictComparatorCycle' : 'conflictingReferencePair',
    );
  }

  // Interval reasoning cannot represent "this range minus the value another
  // variable took", so shapes like a differentFrom pinned to a single shared
  // value slip through every check above and used to surface as seed-dependent
  // draw failures. Where a component's domains are small enough to enumerate,
  // a complete search settles it: exhausting the space without a solution is a
  // proof of unsatisfiability, and anything short of that proof — including a
  // search that ran out of budget — never refuses.
  const components = solvableComponents(
    propagated,
    order,
    edges,
    differentFromGroups(entity, groupOf),
  );
  for (const component of components) {
    if (component.tractable === undefined) continue;
    if (component.groups.some((group) => implicated.has(group))) continue;
    if (solveComponent(component.tractable).kind !== 'unsat') continue;

    const ids = idsInGroups(component.groups);
    report(
      ids,
      solvedComponentRules(entity, ids),
      'no combination of values these rules allow can satisfy all of them at once',
      'noSolution',
    );
  }

  for (const assignment of scope.fixedAssignments) {
    fixedCompletionConflicts(scope, config, assignment, implicatedIds, report);
  }

  return conflicts;
}

/**
 * The same search as `analyseEntity`'s, run again around the values that one
 * prompt's `additionalAttributes` give the nodes that it creates.
 *
 * A given value is never checked against its own rules: no form shows it
 * (`StageWrite`). But it is present, so a form that asks another variable on
 * those nodes checks that variable's rules against it, and where no answer
 * meets them, no participant can complete the form. So the search reads the
 * rules that the interview checks on every route on the nodes that the prompt
 * creates (`checkedConstraints`, over their lineage alone), and pins the
 * prompt's values that no form asks on those nodes. A value that a form asks
 * later, even inside a conditional section, is the participant's to change, so
 * it is not pinned, and nothing about it is proved.
 *
 * A row is one candidate among many, so the draw moves on to the next one; a
 * prompt's values are stated by the protocol, every node that the stage
 * creates carries them, and there is no next candidate for any seed to reach.
 *
 * Judged by the same `solveComponent` that `analyseEntity` and the roster
 * check call, pinned the way `completionCheckFor` pins them, so the three
 * cannot come to different conclusions about one set of rules. Only a proven
 * `unsat` refuses: an oversized component, an unenumerable domain and an
 * exhausted budget all leave the search with nothing to say, and the fold
 * below is what then speaks for the draw.
 */
function fixedCompletionConflicts(
  scope: EntityScope,
  config: ResolvedGenerationConfig,
  { values, lineage }: FixedAssignment,
  implicatedIds: ReadonlySet<string>,
  report: Report,
): void {
  const declared = buildEntityConstraints(
    scope.variables,
    config.today,
    variablesNotAlwaysAsked(scope.variables, [lineage], config.today),
  );
  const entity = checkedConstraints(declared, [lineage], ALWAYS_ASKED);
  const asked = askedVariables(declared, [lineage], ASKED_WHEN_SHOWN);

  const pinned: Record<string, VariableValue> = {};
  for (const [id, value] of Object.entries(values)) {
    if (!entity.has(id) || asked.has(id)) continue;
    // A null binds no comparator and collides with no drawn value, so it
    // settles nothing here either — the reading the draw gives a null
    // counterpart.
    if (value === null || value === undefined) continue;
    pinned[id] = value;
  }
  if (Object.keys(pinned).length === 0) return;

  const { order, membersOf, groupOf } = resolveGenerationOrder(entity);
  const groups = intersectGroupConstraints(entity, membersOf);
  const edges = groupComparatorEdges(entity, groupOf);
  const { groups: propagated } = propagateComparatorBounds(
    groups,
    order,
    edges,
  );
  const components = solvableComponents(
    propagated,
    order,
    edges,
    differentFromGroups(entity, groupOf),
  );
  const implicated = (group: string): boolean =>
    (membersOf.get(group) ?? [group]).some((id) => implicatedIds.has(id));
  const idsInGroups = (representatives: readonly string[]): string[] => {
    const members = new Set(representatives);
    return [...entity.keys()].filter((id) =>
      members.has(groupOf.get(id) ?? id),
    );
  };

  const pins = new Map<string, VariableValue>();
  for (const [id, value] of Object.entries(pinned)) {
    pins.set(groupOf.get(id) ?? id, value);
  }

  /**
   * What the prompt states about the variables of these groups, named from
   * the codebook entry rather than keyed by it: an Architect-authored protocol
   * keys its variables by UUID, and a message built from those keys names
   * nothing its author would recognise.
   */
  const statedIn = (groupIds: readonly string[]): string[] => {
    const inComponent = new Set(groupIds);
    const stated: string[] = [];
    for (const [id, variable] of entity) {
      const value = pinned[id];
      if (value === undefined) continue;
      if (!inComponent.has(groupOf.get(id) ?? id)) continue;
      stated.push(`"${variable.entry.name}" to ${describeValue(value)}`);
    }
    return stated;
  };

  // Groups a `sat` proof has already answered for. A completion the search
  // found is one the fold below cannot contradict — some value satisfies
  // every comparison there, so no fold of theirs is empty — and skipping them
  // keeps the second pass off the path the first one settled.
  const settled = new Set<string>();

  for (const component of components) {
    const { tractable } = component;
    if (tractable === undefined) continue;
    if (component.groups.some(implicated)) continue;
    if (!component.groups.some((group) => pins.has(group))) continue;
    // A component the given values settle entirely leaves nothing to
    // complete, and no rule of a given value is checked.
    if (component.groups.every((group) => pins.has(group))) continue;

    const verdict = solveComponent(tractable, { pins });
    if (verdict.kind === 'sat') {
      for (const group of component.groups) settled.add(group);
      continue;
    }
    if (verdict.kind !== 'unsat') continue;

    const ids = idsInGroups(component.groups);
    const stated = statedIn(component.groups);

    report(
      ids,
      [...solvedComponentRules(entity, ids), 'additionalAttributes'],
      `a prompt fixes ${stated.join(' and ')}, and no combination of values these rules allow can complete the rest around ${stated.length > 1 ? 'them' : 'it'}`,
      'fixedCompletion',
    );
  }

  // What the draw does where the search declined to answer.
  //
  // A component with an unenumerable domain — a number left without a bound
  // on one side is enough — is never handed to the search, so the loop above
  // passes over it. The draw folds each remaining group's comparators against
  // the given values, and where the fold leaves the range empty it leaves the
  // group blank, on every node that the prompt creates: no answer meets the
  // rules that the form checks.
  //
  // Asked of `comparatorFoldEmptied` — the draw's own arithmetic, shared with
  // the roster check rather than restated here — and asked only of groups no
  // `sat` proof settled, so the two passes cannot disagree. An empty fold is
  // not a second opinion about satisfiability: `tighten` only raises floors
  // and lowers ceilings, so a floor above the ceiling at that point is an
  // exact statement that every value the draw can still produce for the group
  // breaks one of the comparisons folded in. A comparator whose counterpart
  // the prompt leaves unpinned contributes no bound, a fold left open on one
  // side cannot be empty, and a group with no comparators is never read — all
  // three keep accepting, which is what stops this refusing a protocol that
  // generates.
  for (const component of comparatorComponents(edges)) {
    if (component.some(implicated)) continue;
    if (!component.some((group) => pins.has(group))) continue;

    const emptied = component.filter((group) => {
      if (pins.has(group) || settled.has(group)) return false;
      const variable = propagated.get(group);
      if (variable === undefined) return false;
      return comparatorFoldEmptied(
        variable,
        group,
        { edges, membersOf },
        pinned,
      );
    });
    if (emptied.length === 0) continue;

    const ids = idsInGroups(component);
    const stated = statedIn(component);
    const drawn = namesOf(entity, idsInGroups(emptied)).map(
      (name) => `"${name}"`,
    );

    report(
      ids,
      [...solvedComponentRules(entity, ids), 'additionalAttributes'],
      `a prompt fixes ${stated.join(' and ')}, and every value the draw can give ${drawn.join(' and ')} breaks a comparison against ${stated.length > 1 ? 'them' : 'it'}`,
      'fixedCompletion',
    );
  }
}

/**
 * The rules a solver refusal names: every reference rule the component's
 * members declare, plus the declared bounds that box the search in. A scalar's
 * implicit 0-1 scale is left out — naming a rule the protocol never wrote
 * points its author at nothing.
 */
function solvedComponentRules(
  entity: EntityConstraints,
  ids: readonly string[],
): string[] {
  const rules = new Set<string>(
    REFERENCE_RULES.filter((rule) =>
      ids.some((id) => entity.get(id)?.constraints[rule] !== undefined),
    ),
  );

  for (const id of ids) {
    const variable = entity.get(id);
    if (variable === undefined) continue;
    const { entry, constraints } = variable;

    if (entry.type !== 'scalar') {
      if (constraints.minValue !== undefined) rules.add('minValue');
      if (constraints.maxValue !== undefined) rules.add('maxValue');
    }
    if (constraints.minSelected !== undefined) rules.add('minSelected');
    if (constraints.maxSelected !== undefined) rules.add('maxSelected');
    const window = constraints.dateWindow;
    if (
      window !== undefined &&
      (window.min !== undefined || window.max !== undefined)
    ) {
      rules.add('parameters');
    }
  }

  return [...rules];
}

/**
 * `externalData` is the roster rows generation will draw from, keyed by stage
 * id. Omitting it reads every roster stage as making up its people — see
 * {@link requiredEntityCounts}.
 *
 * A protocol is refused only where no participant could complete the
 * interview. The interview checks a variable's rules only when a form that
 * shows its field is submitted, and every rule but `required` passes a blank
 * answer, so only the rules of the `required` variables that a form always
 * asks are analysed, against the values that are certain to be present when
 * it does (`StageWrite`, `checkedConstraints`). A value that is given without
 * a form (a prompt's `additionalAttributes`, a roster row, a bin) is present,
 * so it is read by those rules, but its own rules apply to nothing. What this
 * cannot prove impossible is left to the draw, which leaves an answer blank
 * where no value meets its rules.
 */
export function analyseFeasibility(
  codebook: StructuralCodebook,
  stages: Stage[],
  config: ResolvedGenerationConfig,
  externalData?: Record<string, NcNode[]>,
  respectSkipLogicAndFiltering = false,
): ConstraintConflict[] {
  return readFeasibility(
    codebook,
    stages,
    config,
    externalData,
    respectSkipLogicAndFiltering,
  ).conflicts;
}

/**
 * What feasibility reads of a protocol: its refusals (`analyseFeasibility`),
 * the people of each node type that the stages must add when they run
 * (`counts`), and the
 * `unique` value space of each node and edge variable whose rule the
 * interview checks on every route, keyed by `node:<type>` or `edge:<type>`
 * (`uniqueSpaces`). The generator reads the last two to add no more people
 * or edges than the values left allow.
 */
export function readFeasibility(
  codebook: StructuralCodebook,
  stages: Stage[],
  config: ResolvedGenerationConfig,
  externalData?: Record<string, NcNode[]>,
  respectSkipLogicAndFiltering = false,
): Readonly<{
  conflicts: ConstraintConflict[];
  counts: NodeCounts;
  uniqueSpaces: ReadonlyMap<string, readonly UniqueSpace[]>;
}> {
  const unasked = variablesNoFormAsks(codebook, stages);
  // The map the draw judges a roster row against, so a row the counts include
  // is one `createNodesForStage` would really build a node from. Per type on
  // demand: the counts ask only about types a stage draws rows of, so a stale
  // bound on an unused type keeps being skipped rather than thrown on.
  // `unasked` is load-bearing — the draw builds its constraints with it, and
  // building without it would exclude rows the draw really does use.
  const builtConstraints = new Map<string, EntityConstraints | undefined>();
  const nodeConstraints = (type: string): EntityConstraints | undefined => {
    if (builtConstraints.has(type)) return builtConstraints.get(type);

    const variables = codebook.node?.[type]?.variables;
    const built =
      variables === undefined
        ? undefined
        : buildEntityConstraints(
            variables,
            config.today,
            unasked.node.get(type),
          );
    builtConstraints.set(type, built);
    return built;
  };
  const counts = requiredEntityCounts(
    stages,
    config,
    externalData,
    nodeConstraints,
    respectSkipLogicAndFiltering,
    codebook,
  );
  const promptAssignments = collectPromptFixedAssignments(
    stages,
    config,
    externalData,
  );
  const referenced = collectReferencedScopes(stages);
  const lineages = nodeWriteLineages(stages);
  // The generator asks a stage's form of every person that it makes up,
  // including on a stage with a data file's panel, whose people from the panel
  // are asked nothing. So the value spaces that it reads are those of the
  // nodes as it creates them (`uniqueSpaces`).
  const drawnLineages = nodeWriteLineages(stages, true);
  const scopes: EntityScope[] = [];
  const drawnScopes: EntityScope[] = [];

  // The network always carries an ego entity, but only an Ego Form asks its
  // variables, and the interview checks the rules of only the variables that
  // a form asks. A field inside a conditional section may never be shown, so it
  // is not counted: when it is shown and its rules leave it no value, the draw
  // leaves it blank. With no ego variable that an Ego Form always asks, no rule
  // of the ego is checked on every route, and there is nothing to analyse.
  const egoLineages = [egoWrites(stages)];
  const egoUnvalidated = variablesNotAlwaysAsked(
    codebook.ego?.variables,
    egoLineages,
    config.today,
  );
  if (
    Object.keys(codebook.ego?.variables ?? {}).some(
      (id) => !egoUnvalidated.has(id),
    )
  ) {
    scopes.push({
      entity: 'ego',
      variables: codebook.ego?.variables,
      unvalidated: egoUnvalidated,
      lineages: egoLineages,
      lineageStages: [-1],
      requiredCountFor: () => 1,
      // No stage fixes a value on ego: `additionalAttributes` belongs to a
      // name-generator prompt, whose subject is always a node.
      fixedAssignments: NO_FIXED_ASSIGNMENTS,
    });
  }

  // A codebook type the stage list never names carries no entity: no stage
  // creates one, and nothing writes onto one. No value of its variables is ever
  // drawn or submitted, so a rule declared on them is never applied.
  //
  // Asked of the type rather than of the counts, because the zeroes reaching
  // this pass do not all mean the same thing. An edge type's per-variable count
  // is zero for every variable no form asks, while its edges exist all the
  // same, so reading that zero as "unused" would delete the whole type's
  // analysis on the strength of one unasked variable.
  //
  // Both readers have to agree the type is absent. The schema's tags and
  // `requiredEntityCounts`' own field reads see the same stage list
  // independently, so neither a tag dropped from the schema nor a creating
  // stage the counter does not model can on its own delete a refusal.
  //
  // It is only worth having for a naming that is evidence of an entity, though.
  // Two kinds are not, and both are dropped before they get here — see
  // `collectReferencedScopes`. A content stage runs no handler at all. An alter
  // form runs one that writes onto a population it did not create, so over a
  // type nothing creates it writes onto nobody, and the interview's own
  // interface advances past an empty item list without rendering a field.
  const carriesNothing = (
    entity: 'node' | 'edge',
    type: string,
    counted: boolean,
  ): boolean => !referenced[entity].has(type) && !counted;

  // Each prompt's values, with what the stages write on the nodes it creates.
  const assignmentsFor = (
    type: string,
    from: ReadonlyMap<string, readonly NodeLineage[]> = lineages,
  ): FixedAssignment[] => {
    const forType = from.get(type) ?? [];
    return (promptAssignments.get(type) ?? []).flatMap(
      ({ stageIndex, promptIndex, values }) => {
        const lineage = forType.find(
          (candidate) =>
            candidate.stageIndex === stageIndex &&
            candidate.promptIndex === promptIndex,
        );
        return lineage === undefined
          ? []
          : [{ values, stageIndex, promptIndex, lineage: lineage.steps }];
      },
    );
  };

  for (const [type, definition] of Object.entries(codebook.node ?? {})) {
    if (carriesNothing('node', type, counts.node.has(type))) continue;
    const forType = lineages.get(type) ?? [];
    const nodeLineages = forType.map(({ steps }) => steps);

    const scope: EntityScope = {
      entity: 'node',
      entityType: type,
      ...(definition.name !== undefined
        ? { entityTypeName: definition.name }
        : {}),
      variables: definition.variables,
      unvalidated: variablesNotAlwaysAsked(
        definition.variables,
        nodeLineages,
        config.today,
      ),
      lineages: nodeLineages,
      lineageStages: forType.map(({ stageIndex }) => stageIndex),
      // Count only the nodes that a form asks the variable on: those whose
      // creating stage asks it, plus earlier nodes that a later form asks it
      // on. Roster values remain row-driven.
      requiredCountFor: (variableIds, rowIds) =>
        nodeCountFor(counts.node, type, variableIds, rowIds),
      fixedAssignments: assignmentsFor(type),
      creationAt: (stageIndex) => {
        const stage = stages[stageIndex];
        return {
          count: requiredAddedAt(counts.node, type, stageIndex),
          prompts:
            stage !== undefined && 'prompts' in stage
              ? stage.prompts.length
              : 0,
        };
      },
    };
    scopes.push(scope);

    const drawn = (drawnLineages.get(type) ?? []).map(({ steps }) => steps);
    drawnScopes.push({
      ...scope,
      unvalidated: variablesNotAlwaysAsked(
        definition.variables,
        drawn,
        config.today,
      ),
      lineages: drawn,
      fixedAssignments: assignmentsFor(type, drawnLineages),
    });
  }

  const edgeLineages = edgeWriteLineages(stages);
  for (const [type, definition] of Object.entries(codebook.edge ?? {})) {
    if (carriesNothing('edge', type, counts.edge.has(type))) continue;
    const forType = edgeLineages.get(type) ?? [];
    const unvalidated = variablesNotAlwaysAsked(
      definition.variables,
      forType.map(({ steps }) => steps),
      config.today,
    );

    const scope: EntityScope = {
      entity: 'edge',
      entityType: type,
      ...(definition.name !== undefined
        ? { entityTypeName: definition.name }
        : {}),
      variables: definition.variables,
      unvalidated,
      lineages: forType.map(({ steps }) => steps),
      lineageStages: forType.map(({ stageIndex }) => stageIndex),
      // No stage requires an edge, so no interview must give any edge a
      // value (`requiredEntityCounts`). The generator creates no more edges
      // than the values left allow (`createEdgesForPairs`).
      requiredCountFor: () => 0,
      // No prompt gives an edge a value: `additionalAttributes` belongs to a
      // name-generator prompt, whose subject is always a node.
      fixedAssignments: NO_FIXED_ASSIGNMENTS,
    };
    scopes.push(scope);
    drawnScopes.push(scope);
  }

  return {
    conflicts: scopes.flatMap((scope) => analyseEntity(scope, config)),
    // The generator keeps values for the people that a later stage requires
    // if it runs (`uniqueRoom`). A stage with skip logic may run, so it is
    // counted at its `minNodes` here even where the refusal above counts it
    // as skipped.
    counts: respectSkipLogicAndFiltering
      ? requiredEntityCounts(
          stages,
          config,
          externalData,
          nodeConstraints,
          false,
        ).node
      : counts.node,
    uniqueSpaces: new Map(
      drawnScopes.flatMap((scope) =>
        scope.entityType === undefined
          ? []
          : [
              [
                `${scope.entity}:${scope.entityType}`,
                uniqueSpacesOf(scope, config),
              ] as const,
            ],
      ),
    ),
  };
}

/** The `unique` value spaces of the variables of `scope` (`UniqueSpace`). */
function uniqueSpacesOf(
  scope: EntityScope,
  config: ResolvedGenerationConfig,
): UniqueSpace[] {
  const declared = buildEntityConstraints(
    scope.variables,
    config.today,
    scope.unvalidated,
  );
  const entity = checkedConstraints(declared, scope.lineages, ALWAYS_ASKED);
  const { membersOf, groupOf } = resolveGenerationOrder(entity);
  const spaceOf = uniqueSpaceReader(
    scope,
    config,
    declared,
    entity,
    membersOf,
    groupOf,
  );
  return [...entity]
    .filter(([, variable]) => variable.constraints.unique)
    .map(([id]) => spaceOf(id));
}
