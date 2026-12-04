/**
 * What each stage writes onto nodes, and when those nodes enter the network,
 * and which edge variables an edge is given when it is created.
 *
 * Synthetic generation follows interview order: a creating stage fills only
 * what it collects, and later stages may write their own variables onto the
 * nodes they can reach. This model is derived from the handlers rather than
 * schema usage tags, because the handlers are the executable source of truth.
 */

import type { Stage } from '@codaco/protocol-validation';

import { askedFieldsOf, readAskedForm } from '../formAnswers.ts';
import { getSubjectType } from '../subject.ts';
import type { StageWrite } from './presence.ts';

const CROSS_VARIABLE_RULES = [
  'sameAs',
  'differentFrom',
  'lessThanVariable',
  'greaterThanVariable',
  'lessThanOrEqualToVariable',
  'greaterThanOrEqualToVariable',
] as const;

type VariableLike = unknown;

function setOf(values: readonly (string | undefined)[]): Set<string> {
  return new Set(values.filter((value): value is string => Boolean(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

type CreationPrompt = {
  additionalAttributes?: readonly { variable: string }[];
};

function promptFixedVariables(stage: Stage, prompt?: CreationPrompt): string[] {
  if (
    stage.type !== 'NameGenerator' &&
    stage.type !== 'NameGeneratorQuickAdd' &&
    stage.type !== 'NameGeneratorRoster'
  ) {
    return [];
  }

  const prompts = prompt === undefined ? stage.prompts : [prompt];
  return prompts.flatMap((candidate) =>
    (candidate.additionalAttributes ?? []).map(
      (attribute) => attribute.variable,
    ),
  );
}

/**
 * `seeds` plus every variable tied to one of them by a cross-variable rule,
 * transitively and in both directions.
 *
 * Says whether a variable that a stage writes takes part in a rule, so that
 * it is drawn by the rules rather than at random. Only the variables that the
 * stage writes are drawn: a variable tied to them that the entity does not
 * hold is absent, and no rule applies to it (`presentConstraints`).
 */
export function withRuleTiedVariables(
  variables: Record<string, VariableLike> | undefined,
  seeds: ReadonlySet<string>,
): Set<string> {
  const tied = new Set(seeds);
  if (!variables) return tied;

  const partnersOf = (id: string): string[] => {
    const definition = variables[id];
    const validation =
      isRecord(definition) && isRecord(definition.validation)
        ? definition.validation
        : undefined;
    if (!validation) return [];

    const partners: string[] = [];
    for (const rule of CROSS_VARIABLE_RULES) {
      const target = validation[rule];
      if (typeof target === 'string') partners.push(target);
    }
    return partners;
  };

  const inbound = new Map<string, string[]>();
  for (const id of Object.keys(variables)) {
    for (const target of partnersOf(id)) {
      inbound.set(target, [...(inbound.get(target) ?? []), id]);
    }
  }

  const pending = [...seeds];
  while (pending.length > 0) {
    const id = pending.pop();
    if (id === undefined) break;
    for (const partner of [...partnersOf(id), ...(inbound.get(id) ?? [])]) {
      if (tied.has(partner) || !(partner in variables)) {
        continue;
      }
      tied.add(partner);
      pending.push(partner);
    }
  }

  return tied;
}

/**
 * The form that a creating stage asks about each node it creates, read as the
 * interview's language reads it (`readAskedForm`).
 */
function creationFormFields(stage: Stage) {
  if (stage.type === 'NameGenerator') {
    return askedFieldsOf(readAskedForm(stage.form));
  }
  if (stage.type === 'NetworkComposer') {
    return askedFieldsOf(readAskedForm(stage.nodeForm));
  }
  return undefined;
}

/**
 * The node variables that a creating stage draws on every node it creates,
 * as both the draw and the feasibility count read them. A field of its form
 * inside a logic block is answered only when the block shows it, so it is not
 * among them (`answerForm`). Nor is a variable that a rule ties to one of
 * them: the stage does not ask it, so it is absent, and its rules do not
 * apply (`presentConstraints`).
 */
export function nodeVariablesDrawnOnCreation(
  stage: Stage,
  prompt?: CreationPrompt,
): Set<string> {
  switch (stage.type) {
    case 'NameGenerator':
      return setOf([
        ...(creationFormFields(stage)?.always ?? []),
        ...promptFixedVariables(stage, prompt),
      ]);
    case 'NameGeneratorQuickAdd':
      return setOf([stage.quickAdd, ...promptFixedVariables(stage, prompt)]);
    case 'NameGeneratorRoster':
      return new Set();
    case 'NetworkComposer':
      return setOf([
        stage.quickAdd,
        stage.layoutVariable,
        stage.convexHullVariable,
        ...(creationFormFields(stage)?.always ?? []),
      ]);
    case 'AlterEdgeForm':
    case 'AlterForm':
    case 'Anonymisation':
    case 'CategoricalBin':
    case 'DyadCensus':
    case 'EgoForm':
    case 'FamilyPedigree':
    case 'FinishSession':
    case 'Geospatial':
    case 'Information':
    case 'LanguageChooser':
    case 'Narrative':
    case 'NarrativePedigree':
    case 'OneToManyDyadCensus':
    case 'OrdinalBin':
    case 'Sociogram':
    case 'TieStrengthCensus':
      return new Set();
    default: {
      const unhandled: never = stage;
      throw new Error('Unhandled stage type', { cause: unhandled });
    }
  }
}

/**
 * Whether a stage declares a collection surface for the nodes it creates.
 *
 * A roster's rows decide what is present, so it keeps the former whole-type
 * fill for values a row omits. An incomplete hand-built fixture with neither
 * fields nor prompt assignments gets the same conservative fallback: it may
 * over-count, but cannot let a real draw run out after feasibility
 * under-counted it.
 */
export function declaresNodeCollection(
  stage: Stage,
  prompt?: CreationPrompt,
): boolean {
  if (stage.type === 'NameGeneratorRoster') return false;
  return (
    nodeVariablesDrawnOnCreation(stage, prompt).size > 0 ||
    (creationFormFields(stage)?.whenShown.size ?? 0) > 0
  );
}

/** Adds `variables` to the set of `type` in `byType`. */
function addForType(
  byType: Map<string, Set<string>>,
  type: string,
  variables: Iterable<string>,
): void {
  const forType = byType.get(type) ?? new Set<string>();
  for (const variable of variables) forType.add(variable);
  byType.set(type, forType);
}

/**
 * The variables of each edge type that an edge is not given when it is
 * created, because every form that asks them asks them inside a logic block:
 * an Alter Edge Form answers such a field only when the block shows it
 * (`answerForm`). Every other variable of an edge type is drawn on each edge
 * when the edge is created, as before forms had logic blocks: one that no
 * form asks, one that a form always shows (a Network Composer edge form
 * has no logic blocks, so it always shows each of its fields), and one that
 * a Tie Strength Census prompt answers on every edge that it creates.
 *
 * Read by both the draw (`createEdgesForPairs`) and the feasibility count, so
 * neither counts a value that the other does not draw.
 */
export function edgeVariablesAskedWhenShown(
  stages: readonly Stage[],
): Map<string, Set<string>> {
  const whenShown = new Map<string, Set<string>>();
  const drawn = new Map<string, Set<string>>();

  for (const stage of stages) {
    if (stage.type === 'AlterEdgeForm') {
      const type = getSubjectType(stage.subject, 'edge');
      if (type === undefined) continue;
      const asked = askedFieldsOf(readAskedForm(stage.form));
      addForType(whenShown, type, asked.whenShown);
      addForType(drawn, type, asked.always);
    } else if (stage.type === 'TieStrengthCensus') {
      for (const prompt of stage.prompts) {
        if (prompt.createEdge && prompt.edgeVariable) {
          addForType(drawn, prompt.createEdge, [prompt.edgeVariable]);
        }
      }
    } else if (stage.type === 'NetworkComposer') {
      for (const edge of stage.edges ?? []) {
        addForType(
          drawn,
          edge.subject.type,
          askedFieldsOf(readAskedForm(edge.form)).always,
        );
      }
    }
  }

  for (const [type, variables] of whenShown) {
    for (const variable of drawn.get(type) ?? []) variables.delete(variable);
  }
  return whenShown;
}

/** Variables a stage writes onto nodes that existed before it ran. */
function nodeVariablesWrittenOnExisting(stage: Stage): Set<string> {
  switch (stage.type) {
    case 'Sociogram':
      return setOf(
        stage.prompts.flatMap((prompt) => [
          prompt.layout?.layoutVariable,
          prompt.highlight?.allowHighlighting === true && !prompt.edges?.create
            ? prompt.highlight.variable
            : undefined,
        ]),
      );
    case 'OrdinalBin':
    case 'CategoricalBin':
    case 'Geospatial':
      return setOf(stage.prompts.map((prompt) => prompt.variable));
    case 'AlterForm':
      // A field inside a logic block is answered only where the block shows
      // it, so it is not written onto every node (`answerForm`).
      return new Set(askedFieldsOf(readAskedForm(stage.form)).always);
    case 'AlterEdgeForm':
    case 'Anonymisation':
    case 'DyadCensus':
    case 'EgoForm':
    case 'FamilyPedigree':
    case 'FinishSession':
    case 'Information':
    case 'LanguageChooser':
    case 'NameGenerator':
    case 'NameGeneratorQuickAdd':
    case 'NameGeneratorRoster':
    case 'Narrative':
    case 'NarrativePedigree':
    case 'NetworkComposer':
    case 'OneToManyDyadCensus':
    case 'TieStrengthCensus':
      return new Set();
    default: {
      const unhandled: never = stage;
      throw new Error('Unhandled stage type', { cause: unhandled });
    }
  }
}

function nodeTypeOf(stage: Stage): string | undefined {
  if ('subject' in stage && stage.subject?.entity === 'node') {
    return stage.subject.type;
  }
  return undefined;
}

/** Last stage index writing each variable onto existing nodes, per node type. */
export function lastExistingWriterByType(
  stages: readonly Stage[],
  respectSkipLogicAndFiltering = false,
): Map<string, Map<string, number>> {
  const byType = new Map<string, Map<string, number>>();

  for (const [stageIndex, stage] of stages.entries()) {
    // With filtering enabled, this stage may write only a subset of the
    // existing population. Promoting its variables to every earlier creation
    // would turn a one-node write into a whole-type feasibility demand. The
    // creation tally remains authoritative for variables written when those
    // nodes were made; filtered population writes are settled by the actual
    // filtered set at generation time.
    if (
      respectSkipLogicAndFiltering &&
      'filter' in stage &&
      stage.filter !== undefined
    ) {
      continue;
    }
    const type = nodeTypeOf(stage);
    if (type === undefined) continue;
    const written = nodeVariablesWrittenOnExisting(stage);
    if (written.size === 0) continue;

    const forType = byType.get(type) ?? new Map<string, number>();
    for (const variable of written) {
      forType.set(variable, Math.max(forType.get(variable) ?? -1, stageIndex));
    }
    byType.set(type, forType);
  }

  return byType;
}

/**
 * What a creating stage may write on each node it creates, for each of its
 * prompts: every field of its form, inside a logic block or not, and every
 * value the prompt gives. A roster stage, or one that declares no collection,
 * gives every variable (`declaresNodeCollection`), as `createNodesForStage`
 * does.
 */
function nodeWritesOnCreation(
  stage: Stage,
): { type: string; written: StageWrite }[] {
  const type = nodeTypeOf(stage);
  if (type === undefined) return [];

  const writtenFor = (prompt?: CreationPrompt): StageWrite =>
    declaresNodeCollection(stage, prompt)
      ? new Set([
          ...nodeVariablesDrawnOnCreation(stage, prompt),
          ...(creationFormFields(stage)?.whenShown ?? []),
        ])
      : 'all';

  if (
    stage.type === 'NameGenerator' ||
    stage.type === 'NameGeneratorQuickAdd' ||
    stage.type === 'NameGeneratorRoster'
  ) {
    return stage.prompts.map((prompt) => ({
      type,
      written: writtenFor(prompt),
    }));
  }
  if (stage.type === 'NetworkComposer') {
    return [{ type, written: writtenFor() }];
  }
  return [];
}

/** A key for an entity scope: the ego, or a node or edge type. */
function scopeKeyOf(ref: WriteScope): string {
  return ref.entity === 'ego' ? 'ego' : `${ref.entity}:${ref.type}`;
}

type WriteScope =
  | Readonly<{ entity: 'ego' }>
  | Readonly<{ entity: 'node' | 'edge'; type: string }>;

/**
 * What a stage may write onto entities that existed before it ran, for each
 * scope: every field that its form may show, inside a logic block or not.
 */
function writesOnExisting(
  stage: Stage,
): { ref: WriteScope; written: Set<string> }[] {
  const writes: { ref: WriteScope; written: Set<string> }[] = [];
  const nodeType = nodeTypeOf(stage);
  if (nodeType !== undefined) {
    const written = nodeVariablesWrittenOnExisting(stage);
    if (stage.type === 'AlterForm') {
      for (const id of askedFieldsOf(readAskedForm(stage.form)).whenShown) {
        written.add(id);
      }
    }
    if (written.size > 0) {
      writes.push({ ref: { entity: 'node', type: nodeType }, written });
    }
  }

  if (stage.type === 'EgoForm') {
    const asked = askedFieldsOf(readAskedForm(stage.form));
    writes.push({
      ref: { entity: 'ego' },
      written: new Set([...asked.always, ...asked.whenShown]),
    });
  } else if (stage.type === 'AlterEdgeForm') {
    const type = getSubjectType(stage.subject, 'edge');
    const asked = askedFieldsOf(readAskedForm(stage.form));
    if (type !== undefined) {
      writes.push({
        ref: { entity: 'edge', type },
        written: new Set([...asked.always, ...asked.whenShown]),
      });
    }
  } else if (stage.type === 'TieStrengthCensus') {
    // An answer on a pair that already has an edge is written onto that edge.
    for (const prompt of stage.prompts) {
      if (prompt.createEdge && prompt.edgeVariable) {
        writes.push({
          ref: { entity: 'edge', type: prompt.createEdge },
          written: new Set([prompt.edgeVariable]),
        });
      }
    }
  }
  return writes;
}

/**
 * For each node type, what the stages write on each set of nodes that one
 * stage creates (one for each prompt), in interview order: what the creating
 * stage writes on them, then what each later stage may write on them. Read by
 * `checkedConstraints`, which keeps the rules that the interview checks.
 */
export function nodeWriteLineages(
  stages: readonly Stage[],
): Map<string, StageWrite[][]> {
  const lineages = new Map<string, StageWrite[][]>();
  const open: { type: string; lineage: StageWrite[] }[] = [];

  for (const stage of stages) {
    for (const { ref, written } of writesOnExisting(stage)) {
      if (ref.entity !== 'node') continue;
      for (const { type, lineage } of open) {
        if (type === ref.type) lineage.push(written);
      }
    }
    for (const { type, written } of nodeWritesOnCreation(stage)) {
      const lineage: StageWrite[] = [written];
      open.push({ type, lineage });
      lineages.set(type, [...(lineages.get(type) ?? []), lineage]);
    }
  }
  return lineages;
}

/** What the Ego Forms may write on the ego, in interview order. */
export function egoWrites(stages: readonly Stage[]): StageWrite[] {
  return stages.flatMap((stage) =>
    writesOnExisting(stage)
      .filter(({ ref }) => ref.entity === 'ego')
      .map(({ written }) => written),
  );
}

/**
 * What each of the stages after each one may write onto an entity of a scope
 * that exists by then, in interview order, read for the stage at `index` of
 * `stages`: one set for each form or prompt that writes on the scope. Only
 * the stages of `reachable` are read: one that no route reaches writes
 * nothing.
 */
export function writtenAfter(
  stages: readonly Stage[],
  reachable: ReadonlySet<Stage>,
): (ref: WriteScope, index: number) => readonly ReadonlySet<string>[] {
  const after: Map<string, ReadonlySet<string>[]>[] = [];
  let following = new Map<string, ReadonlySet<string>[]>();
  for (let index = stages.length - 1; index >= 0; index--) {
    after[index] = following;
    const stage = stages[index];
    if (stage === undefined || !reachable.has(stage)) continue;
    const writes = writesOnExisting(stage);
    if (writes.length === 0) continue;
    following = new Map(following);
    for (const { ref, written } of writes.toReversed()) {
      const key = scopeKeyOf(ref);
      following.set(key, [written, ...(following.get(key) ?? [])]);
    }
  }

  const none: readonly ReadonlySet<string>[] = [];
  return (ref, index) => after[index]?.get(scopeKeyOf(ref)) ?? none;
}
