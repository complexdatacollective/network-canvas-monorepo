import type { Variable } from '@codaco/protocol-validation';
import {
  VariableValueSchema,
  entityAttributesProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import type { VariableEntry } from '../types.ts';
import {
  drawEntityAttributes,
  type EntityScopeRef,
  generateEntityAttributes,
  scopeKey,
  uniqueSlotsHeldEqual,
} from './constraints/generateEntityAttributes.ts';
import type { EntityConstraints } from './constraints/types.ts';
import type { GenerationContext } from './context.ts';
import type { PromptFixedValues } from './nodes.ts';

export function toVariableEntry(id: string, variable: Variable): VariableEntry {
  const options =
    'options' in variable
      ? variable.options?.map((option) => ({
          label: option.label,
          value: option.value,
          ...('negative' in option && option.negative !== undefined
            ? { negative: option.negative }
            : {}),
        }))
      : undefined;

  return {
    id,
    name: variable.name,
    type: variable.type,
    component: 'component' in variable ? variable.component : undefined,
    options,
    validation: 'validation' in variable ? variable.validation : undefined,
    parameters: 'parameters' in variable ? variable.parameters : undefined,
  };
}

export function definedAttributesOf(
  attributes: Readonly<Record<string, unknown>>,
  omissionSentinel?: symbol,
): Record<string, VariableValue> {
  const defined: Record<string, VariableValue> = {};

  for (const [id, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === omissionSentinel) {
      continue;
    }

    defined[id] = VariableValueSchema.parse(value);
  }

  return defined;
}

/** The rules one entity scope draws against, whichever scope it is. */
export function constraintsFor(
  ctx: GenerationContext,
  ref: EntityScopeRef,
): EntityConstraints {
  if (ref.entity === 'ego') return ctx.entityConstraints.ego;
  return ctx.entityConstraints[ref.entity].get(ref.type) ?? new Map();
}

/**
 * The rules of one entity scope that the interview checks at some point
 * (`checkedConstraints`), as feasibility reads them. A value that an entity
 * is given rather than drawn is held in the `unique` slots that these rules
 * join to it (`uniqueSlotsHeldEqual`).
 */
function checkedConstraintsFor(
  ctx: GenerationContext,
  ref: EntityScopeRef,
): EntityConstraints {
  return (
    (ref.entity === 'node'
      ? ctx.checkedNodeConstraints?.get(ref.type)
      : undefined) ?? constraintsFor(ctx, ref)
  );
}

/**
 * Generates one entity's attributes as a set, so cross-variable rules are
 * satisfied against the values the same entity actually holds.
 *
 * `existing` supplies attributes the entity already carries, which comparison
 * and `differentFrom` rules read but which are not re-emitted; `only` narrows
 * generation to a subset of the type's variables. A partial regeneration needs
 * both, or a rule whose target sits outside the subset has nothing to resolve
 * against. A partial regeneration applies only the rules between the values
 * that are present, as `generateEntityAttributes` says, with `checked` and
 * `answers` saying which of `existing` a form checks and can change, and
 * `unseen` which of them it cannot read.
 * `owner` is the id of the entity, whose claims in the `unique` slots the
 * draw replaces.
 */
export function generateAttributesForEntity(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  index: number,
  owner: string,
  options?: {
    existing?: Readonly<Record<string, VariableValue>>;
    only?: Set<string>;
    checked?: ReadonlySet<string>;
    unseen?: ReadonlySet<string>;
    answers?: ReadonlySet<string>;
  },
): Record<string, VariableValue> {
  return generateEntityAttributes(constraintsFor(ctx, ref), ctx, ref, index, {
    ...options,
    owner,
  });
}

/**
 * Draws a form's answers into `attributes` (`generateAttributesForEntity`).
 * Returns the answers that the draw leaves blank although `existing` gives
 * them a value, which the caller removes (`answerForm`).
 */
export function drawAnswers(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  index: number,
  owner: string,
  attributes: Record<string, VariableValue>,
  options: {
    existing: Readonly<Record<string, VariableValue>>;
    only: Set<string>;
    checked?: ReadonlySet<string>;
    unseen?: ReadonlySet<string>;
    answers?: ReadonlySet<string>;
  },
): ReadonlySet<string> {
  const { values, blank } = drawEntityAttributes(
    constraintsFor(ctx, ref),
    ctx,
    ref,
    index,
    { ...options, owner },
  );
  Object.assign(attributes, values);
  return blank;
}

function applyRosterReservations(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  rows: readonly NcNode[],
  hold: boolean,
): void {
  if (rows.length === 0) return;
  const registry = scopeKey(ref);

  for (const [id, { slots }] of uniqueSlotsHeldEqual(
    checkedConstraintsFor(ctx, ref),
  )) {
    for (const row of rows) {
      const value = row[entityAttributesProperty][id];
      if (value === undefined || value === null) continue;
      for (const slot of slots) {
        if (hold) ctx.uniqueRegistry.reserve(registry, slot, value);
        else ctx.uniqueRegistry.unreserve(registry, slot, value);
      }
    }
  }
}

/**
 * Holds every `unique` value a drawable roster row carries back from generated
 * draws. A row is a real person the run may still add, carrying values the
 * researcher supplied rather than ones the registry issued, so a fabricated
 * entity must not be issued a value a row is about to arrive holding.
 */
export function reserveRosterValues(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  rows: readonly NcNode[],
): void {
  applyRosterReservations(ctx, ref, rows, true);
}

/**
 * Gives those reservations back, once the rows are no longer drawable. A row
 * that was never drawn holds nothing, and a value reserved for it would
 * otherwise stay unavailable to entities the rest of the run creates. A row
 * that was drawn keeps its value through the claim made when it arrived.
 */
export function releaseRosterValues(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  rows: readonly NcNode[],
): void {
  applyRosterReservations(ctx, ref, rows, false);
}

/**
 * Whether the network can still take every `unique` value the node built from a
 * roster row would hold.
 *
 * Asked of the assignment that will actually be written — the row merged with
 * the prompt's `additionalAttributes`, as `createNodesForStage` settles it —
 * rather than of the row as it arrived. Where a prompt's value wins the
 * collision the row's own value is never written and the prompt's is, so a
 * check reading the row answers about a value no node ends up holding: it
 * passes over a row the network could still take, and lets through one whose
 * finished node repeats a value the registry has already issued.
 *
 * A row's values are the researcher's rather than the registry's, so nothing
 * stops two rows offering one value for a variable the codebook marks `unique`.
 * A roster is a pool of candidates the run draws a subset of, so a row that
 * would repeat a value already in the network is passed over rather than
 * refused — leaving a row undrawn contradicts nothing the protocol declares,
 * and refusing on account of rows the draw may never reach would fail a
 * protocol that generates perfectly well.
 *
 * Only answers turn a row away. A value that another node holds for an answer
 * that a later stage may ask it (`reserveFor`) may never be an answer, so it
 * takes no person from the roster; the roster only prefers other rows
 * (`rosterRowIsHeldBack`). The reservations of no node are not consulted
 * either: the whole drawable pool is reserved before a draw begins, so every
 * row would fail a check that read them.
 */
export function rosterRowIsDrawable(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  fixed: Record<string, VariableValue>,
  owner: string,
): boolean {
  return !rosterRowHolds(ctx, ref, fixed, (registry, slot, value) =>
    ctx.uniqueRegistry.isTaken(registry, slot, value, owner),
  );
}

/**
 * Whether another node holds a `unique` value of the row for an answer that
 * a later stage may ask it (`reserveFor`), or as an answer. The node built
 * from such a row leaves that answer no value if both nodes are asked it, so
 * the roster draws the row only where no other row that the draw can complete
 * is left. A stage that can make up a person makes one up instead, as it does
 * for a row that leaves an answer blank.
 */
export function rosterRowIsHeldBack(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  fixed: Record<string, VariableValue>,
  owner: string,
): boolean {
  return rosterRowHolds(ctx, ref, fixed, (registry, slot, value) =>
    ctx.uniqueRegistry.isHeld(registry, slot, value, owner),
  );
}

/**
 * Whether `holds` is true of a value that the row gives, in the slot of a
 * `unique` variable that `sameAs` holds equal to the variable that it gives.
 */
function rosterRowHolds(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  fixed: Record<string, VariableValue>,
  holds: (registry: string, slot: string, value: VariableValue) => boolean,
): boolean {
  const registry = scopeKey(ref);

  for (const [id, { slots }] of uniqueSlotsHeldEqual(
    checkedConstraintsFor(ctx, ref),
  )) {
    const value = fixed[id];
    if (value === undefined || value === null) continue;
    if (slots.some((slot) => holds(registry, slot, value))) return true;
  }

  return false;
}

/**
 * Holds back every `unique` value a prompt's `additionalAttributes` will fix,
 * for the whole run and before any stage draws.
 *
 * A fixed value only reaches the registry when the node carrying it is built,
 * which is too late for the stages that ran first: a boolean `unique` variable
 * drawn on an earlier stage takes the first value of its sequence, a later
 * prompt fixes that same value, and the finished network holds it twice — the
 * duplicate `unique` forbids, on every seed. The prompt's value is protocol
 * rather than draw, so it is known before the run starts and can be kept out of
 * the earlier draw's way.
 *
 * Reserved rather than claimed, because a claim is a refusal: a prompt whose
 * stage the run never reaches, or that creates no node, would take a value out
 * of circulation for people who really needed it, and a value space sized to
 * the entity count would then run out. A reservation only redirects a draw that
 * has somewhere else to go.
 *
 * A value that could never land — every row of a roster stage already
 * supplying the variable — is absent from `fixedByType` and reserves nothing
 * (`countPromptFixedValues`).
 */
export function reservePromptFixedValues(
  ctx: GenerationContext,
  fixedByType: Map<string, PromptFixedValues>,
): void {
  for (const [type, byVariable] of fixedByType) {
    const ref: EntityScopeRef = { entity: 'node', type };
    const registry = scopeKey(ref);

    for (const [id, { slots }] of uniqueSlotsHeldEqual(
      checkedConstraintsFor(ctx, ref),
    )) {
      for (const { value } of byVariable.get(id)?.values() ?? []) {
        for (const slot of slots) {
          ctx.uniqueRegistry.reserve(registry, slot, value);
        }
      }
    }
  }
}

/**
 * Records the `unique` values that `owner`, an entity of `ref`, was given from
 * outside the registry — a roster row's, a prompt's `additionalAttributes`, a
 * caller's.
 *
 * Generation is handed these as existing values and draws the rest of the
 * entity around them, so nothing was ever issued for them. What is left is to
 * record them: they are in the network, and a later entity issued one as well
 * would be the duplicate `unique` forbids. Each is held in the slot of every
 * `unique` variable that `sameAs` can hold equal to the variable that holds it
 * (`uniqueSlotsHeldEqual`), as it was checked and held back. A slot holds one
 * value for each entity. A slot whose own variable the entity answers
 * (`answers`: by default, a variable that was given a value) claims the value
 * as an answer. Any other slot has no answer: a later stage may ask that
 * variable, and the value is reserved for it (`reserveFor`), so it is taken
 * from no other entity's answer. Called before the rest of the entity is
 * drawn, so an answer that the draw gives that variable replaces the
 * reservation.
 */
export function claimFixedValues(
  ctx: GenerationContext,
  ref: EntityScopeRef,
  fixed: Record<string, VariableValue>,
  owner: string,
  answers: (variableId: string) => boolean = (id) =>
    fixed[id] !== undefined && fixed[id] !== null,
): void {
  const registry = scopeKey(ref);
  const claims = new Map<string, VariableValue>();
  const reservations = new Map<string, VariableValue>();

  for (const [id, { slots }] of uniqueSlotsHeldEqual(
    checkedConstraintsFor(ctx, ref),
  )) {
    const value = fixed[id];
    if (value === undefined || value === null) continue;
    for (const slot of slots) {
      const held = answers(slot) ? claims : reservations;
      if (slot === id || !held.has(slot)) held.set(slot, value);
    }
  }

  for (const [slot, value] of claims) {
    ctx.uniqueRegistry.claim(registry, slot, value, owner);
  }
  for (const [slot, value] of reservations) {
    ctx.uniqueRegistry.reserveFor(registry, slot, value, owner);
  }
}
