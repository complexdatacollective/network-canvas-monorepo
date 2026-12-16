import type { VariableValue } from '@codaco/shared-consts';

import {
  type EntityScopeRef,
  scopeKey,
} from './constraints/generateEntityAttributes.ts';
import type { GenerationContext } from './context.ts';

/**
 * The `unique` slot that a variable's values are issued from: the variable's
 * own, since `unique` is a rule of the variable that declares it. A variable
 * that `sameAs` holds equal to a unique one is not held to its rule.
 */
export type UniqueSlot = { slot: string };

/** The `unique` slot of a variable of `scope`, if it declares `unique`. */
export function uniqueSlotFor(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  variableId: string,
): UniqueSlot | undefined {
  const entity =
    scope.entity === 'ego'
      ? ctx.entityConstraints.ego
      : ctx.entityConstraints[scope.entity].get(scope.type);
  return entity?.get(variableId)?.constraints.unique === true
    ? { slot: variableId }
    : undefined;
}

/**
 * Gives back the value that `owner`, an entity of `scope`, holds in a slot,
 * once the entity no longer holds it in that variable: leaving it claimed
 * drains a value space that feasibility sized against the entity count, and a
 * later draw can run out.
 */
export function release(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  { slot }: UniqueSlot,
  owner: string,
): void {
  ctx.uniqueRegistry.release(scopeKey(scope), slot, owner);
}

/**
 * How a form keeps the registry's claims on one entity's unique values in
 * step with the answers that it hides (`answerForm`): `release` gives back
 * the values of answers that the form now hides, and `reclaim` claims again
 * the values of answers that it shows again and does not draw again.
 */
export type AnswerClaims = Readonly<{
  /** Gives back the value of each answer to `variables`. */
  release: (variables: ReadonlySet<string>) => void;
  /** Claims the value of each answer to `variables` again. */
  reclaim: (variables: ReadonlySet<string>) => void;
}>;

/**
 * The claims of `owner`, an entity of `scope` with `attributes`, on the unique
 * values of its answers. Each answer's value is claimed in, and given back
 * from, the slot of its own variable.
 */
export function answerClaims(
  ctx: GenerationContext,
  scope: EntityScopeRef,
  owner: string,
  attributes: Readonly<Record<string, VariableValue>>,
): AnswerClaims {
  /** The answers to `variables` that hold a value of a unique slot. */
  const claimed = function* (variables: ReadonlySet<string>) {
    for (const variable of variables) {
      const value = attributes[variable];
      if (value === undefined || value === null) continue;
      const slot = uniqueSlotFor(ctx, scope, variable);
      if (slot !== undefined) yield { slot, value };
    }
  };
  return {
    release: (variables) => {
      for (const { slot } of claimed(variables)) {
        release(ctx, scope, slot, owner);
      }
    },
    reclaim: (variables) => {
      for (const { slot, value } of claimed(variables)) {
        ctx.uniqueRegistry.claim(scopeKey(scope), slot.slot, value, owner);
      }
    },
  };
}
