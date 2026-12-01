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
 * `attributes` are the entity's attributes after the value was removed.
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
 * Removes the answers to `variables` from an entity, as the interview clears
 * the answers to the fields that a form asks but hides when it is submitted.
 * A form never draws a field that it hides (`answerForm`), so such an answer
 * was stored by an earlier stage. Each removed value was issued to the entity
 * when that stage drew it, so it is given back (`releaseUnlessHeld`) and a
 * later form that asks the field can issue it again.
 */
export function discardAnswers(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  attributes: Record<string, VariableValue>,
  variables: Iterable<string>,
): void {
  const removed: [string, VariableValue][] = [];
  for (const variable of variables) {
    const value = attributes[variable];
    delete attributes[variable];
    if (value !== undefined && value !== null) removed.push([variable, value]);
  }

  // Released once every answer is gone, so a sibling discarded alongside
  // does not count as still holding the value.
  for (const [variable, value] of removed) {
    const slot = uniqueSlotFor(ctx, scope, variable);
    if (slot !== undefined) {
      releaseUnlessHeld(ctx, scope, attributes, slot, value);
    }
  }
}
