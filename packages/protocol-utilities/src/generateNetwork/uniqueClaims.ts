import type { VariableValue } from '@codaco/shared-consts';

import {
  type EntityScopeRef,
  scopeKey,
  uniqueSlotMembers,
} from './constraints/generateEntityAttributes.ts';
import { valueKey } from './constraints/uniqueRegistry.ts';
import type { GenerationContext } from './context.ts';

/** The `unique` slot that a variable's values are issued from. */
export type UniqueSlot = { slot: string; memberIds: string[] };

/** The `unique` slot that a variable of `scope` is issued from, if any. */
export function uniqueSlotFor(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  variableId: string,
): UniqueSlot | undefined {
  const entity =
    scope.entity === 'ego'
      ? ctx.entityConstraints.ego
      : ctx.entityConstraints[scope.entity].get(scope.type);
  if (entity === undefined) return undefined;

  for (const [slot, memberIds] of uniqueSlotMembers(entity)) {
    if (memberIds.includes(variableId)) return { slot, memberIds };
  }

  return undefined;
}

/**
 * Gives back a value that the registry issued an entity, once the entity no
 * longer holds it: leaving it claimed drains a value space that feasibility
 * sized against the entity count, and a later draw can run out. A `sameAs`
 * sibling that still carries the value leaves the entity holding it, so the
 * claim stays.
 *
 * `attributes` are the values that the entity still holds: its attributes
 * after the value was removed, or those that it keeps while a form hides the
 * answer.
 */
export function releaseUnlessHeld(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  attributes: Readonly<Record<string, VariableValue>>,
  { slot, memberIds }: UniqueSlot,
  value: VariableValue,
): void {
  const key = valueKey(value);
  const stillHeld = memberIds.some((id) => {
    const held = attributes[id];
    return held !== undefined && valueKey(held) === key;
  });
  if (stillHeld) return;

  ctx.uniqueRegistry.release(scopeKey(scope), slot, value);
}

/**
 * How a form keeps the registry's claims on one entity's unique values in
 * step with the answers that it hides (`answerForm`): `release` gives back
 * the values of answers that the form now hides, and `reclaim` claims again
 * the values of answers that it shows again and does not draw again.
 */
export type AnswerClaims = Readonly<{
  /**
   * Gives back the value of each answer to `variables`, unless `holding`
   * (the values that the entity keeps while the form hides those answers)
   * still holds it through a `sameAs` sibling (`releaseUnlessHeld`).
   */
  release: (
    variables: ReadonlySet<string>,
    holding: Readonly<Record<string, VariableValue>>,
  ) => void;
  /** Claims the value of each answer to `variables` again. */
  reclaim: (variables: ReadonlySet<string>) => void;
}>;

/**
 * The claims on the unique values of the answers in `attributes`, an
 * entity's attributes. A value that the registry did not issue to the entity
 * (`issued` says which, by variable) is never given back or claimed: its
 * claim, if there is one, belongs to whichever entity was issued it.
 */
export function answerClaims(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  attributes: Readonly<Record<string, VariableValue>>,
  issued: (variable: string) => boolean = () => true,
): AnswerClaims {
  /** The answers to `variables` that hold a value of a unique slot. */
  const claimed = function* (variables: ReadonlySet<string>) {
    for (const variable of variables) {
      const value = attributes[variable];
      if (value === undefined || value === null || !issued(variable)) continue;
      const slot = uniqueSlotFor(ctx, scope, variable);
      if (slot !== undefined) yield { slot, value };
    }
  };
  return {
    release: (variables, holding) => {
      for (const { slot, value } of claimed(variables)) {
        releaseUnlessHeld(ctx, scope, holding, slot, value);
      }
    },
    reclaim: (variables) => {
      for (const { slot, value } of claimed(variables)) {
        ctx.uniqueRegistry.claim(scopeKey(scope), slot.slot, value);
      }
    },
  };
}
