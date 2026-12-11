import { attributesLabelMayShow } from '@codaco/network-query';
import type { StructuralCodebook } from '@codaco/protocol-validation';
import type { VariableValue } from '@codaco/shared-consts';

import type { VariableEntry } from '../../types.ts';
import type { GenerationContext } from '../context.ts';
import { crossRuleBrokenByFixedValues, ownRuleBroken } from './brokenRules.ts';
import { addSteps } from './dateWindow.ts';
import {
  type ComparatorEdge,
  resolveGenerationOrder,
} from './dependencyOrder.ts';
import {
  comparatorBound,
  comparatorGap,
  differentFromGroups,
  groupComparatorEdges,
  intersectGroupConstraints,
  propagateComparatorBounds,
  steppedNumericBound,
  tighten,
} from './groupConstraints.ts';
import { presentConstraints, tiedVariables } from './presence.ts';
import {
  type SolvableComponent,
  solvableComponents,
  solveComponent,
  type TractableComponent,
} from './solver.ts';
import type {
  ConstrainedVariable,
  EntityConstraints,
  VariableConstraints,
} from './types.ts';
import { valueKey } from './uniqueRegistry.ts';

/**
 * How many redraws a variable forbidden a value gets before its answer is left
 * blank. Feasibility analysis refuses what the declared bounds alone prove
 * impossible; what can still exhaust this bound is a set of rules only the
 * values drawn along the way rule out.
 */
const MAX_REDRAWS = 1000;

/** Which entity's constraints and unique-value registry a draw belongs to. */
export type EntityScopeRef =
  | { entity: 'ego' }
  | { entity: 'node' | 'edge'; type: string };

export function scopeKey(scope: EntityScopeRef): string {
  return scope.entity === 'ego' ? 'ego' : `${scope.entity}:${scope.type}`;
}

function isNumeric(variable: ConstrainedVariable): boolean {
  return variable.entry.type === 'number' || variable.entry.type === 'scalar';
}

/** Whether two groups could ever hold the same value, judged by their bounds. */
function rangesCanIntersect(
  a: ConstrainedVariable,
  b: ConstrainedVariable,
): boolean {
  if (isNumeric(a) && isNumeric(b)) {
    const { minValue: aMin, maxValue: aMax } = a.constraints;
    const { minValue: bMin, maxValue: bMax } = b.constraints;
    return !(
      (aMin !== undefined && bMax !== undefined && aMin > bMax) ||
      (bMin !== undefined && aMax !== undefined && bMin > aMax)
    );
  }

  if (a.entry.type === 'datetime' && b.entry.type === 'datetime') {
    const aWindow = a.constraints.dateWindow;
    const bWindow = b.constraints.dateWindow;
    // Bounds at different resolutions do not compare as strings, so nothing
    // can be proven about them here.
    if (!aWindow || !bWindow || aWindow.resolution !== bWindow.resolution) {
      return true;
    }
    return !(
      (aWindow.min !== undefined &&
        bWindow.max !== undefined &&
        aWindow.min > bWindow.max) ||
      (bWindow.min !== undefined &&
        aWindow.max !== undefined &&
        bWindow.min > aWindow.max)
    );
  }

  return true;
}

/**
 * How many of its own values each group has to be left, beyond the one a
 * comparator needs, for the rules that forbid it a value to have something to
 * reject.
 *
 * A range narrowed to a single remaining value is emptied by one exclusion:
 * `b > a` with `a` at the top of its range leaves `b` exactly one value, which
 * `b differentFrom d` can then forbid. Counting the exclusions here lets
 * whatever `b` is drawn against reserve room for them as well. Each distinct
 * group takes at most one value, because `sameAs` has already collapsed the
 * ones that share a single value between them — and a group whose own bounds
 * cannot reach anything this one could draw takes none at all.
 */
function exclusionCounts(
  groups: Map<string, ConstrainedVariable>,
  excluded: Map<string, Set<string>>,
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const [group, variable] of groups) {
    let count = 0;
    for (const other of excluded.get(group) ?? []) {
      const target = groups.get(other);
      if (target !== undefined && rangesCanIntersect(variable, target)) {
        count += 1;
      }
    }
    counts.set(group, count);
  }

  return counts;
}

/** What every group's reservation is computed against. */
type Headroom = {
  edges: readonly ComparatorEdge[];
  position: Map<string, number>;
  exclusions: Map<string, number>;
  /** Bounds of the groups reserved so far, which are the later ones. */
  reserved: Map<string, ConstrainedVariable>;
};

/**
 * Narrows a group's ceiling so the group drawn against it later still has
 * somewhere to go.
 *
 * Propagation has already left room for the comparison itself. What it cannot
 * account for is how many of the dependent's remaining values the rules that
 * forbid it a value will take: `a` and `b` both `[0, 10]` with `b > a` and `b`
 * required to differ from a third variable needs `b` to keep two values, not
 * one, or that third variable can empty it. Only the ceiling is ever reserved,
 * because a comparator's lower end is always drawn first.
 *
 * Where the reservation would empty this group's own range it is taken as far
 * as the range allows instead of being abandoned: one reserved step of the two
 * a dependent wanted still leaves it better off, and a value outside this
 * group's own bounds is never worth trading for it.
 */
function reserveHeadroom(
  constraints: VariableConstraints,
  group: string,
  { edges, position, exclusions, reserved }: Headroom,
): VariableConstraints {
  const window = constraints.dateWindow;
  let maxValue = constraints.maxValue;
  let windowMax = window?.max;

  const here = position.get(group);

  for (const edge of edges) {
    if (edge.lower !== group) continue;

    const there = position.get(edge.upper);
    if (here === undefined || there === undefined || there <= here) continue;

    const other = reserved.get(edge.upper);
    if (other === undefined) continue;

    const steps = (edge.strict ? 1 : 0) + (exclusions.get(edge.upper) ?? 0);
    if (steps === 0) continue;

    const { entry, constraints: bounds } = other;

    if (entry.type === 'number' || entry.type === 'scalar') {
      if (bounds.maxValue === undefined) continue;
      maxValue = tighten(
        maxValue,
        steppedNumericBound(bounds.maxValue, -steps, comparatorGap(other)),
        false,
      );
      continue;
    }

    if (
      entry.type !== 'datetime' ||
      bounds.dateWindow?.max === undefined ||
      window === undefined
    ) {
      continue;
    }

    // The dependent's ceiling read in this group's units before the reserved
    // steps are taken off it, so the steps are this group's own size. Read
    // non-strictly, the strict comparator's step being one of the `steps`
    // already counted; at a shared resolution that leaves the ceiling exactly
    // as it was written.
    const ceiling = comparatorBound(bounds.dateWindow.max, window.resolution, {
      boundsUpper: false,
      strict: false,
    });
    // Read non-strictly, so it never steps and so never leaves the calendar.
    if (ceiling?.kind !== 'bound') continue;

    windowMax = tighten(
      windowMax,
      addSteps(ceiling.value, -steps, window.resolution),
      false,
    );
  }

  if (
    constraints.minValue !== undefined &&
    maxValue !== undefined &&
    maxValue < constraints.minValue
  ) {
    maxValue = constraints.minValue;
  }
  if (
    window?.min !== undefined &&
    windowMax !== undefined &&
    windowMax < window.min
  ) {
    windowMax = window.min;
  }

  return {
    ...constraints,
    ...(maxValue !== undefined ? { maxValue } : {}),
    ...(window !== undefined
      ? {
          dateWindow: {
            resolution: window.resolution,
            ...(window.min !== undefined ? { min: window.min } : {}),
            ...(windowMax !== undefined ? { max: windowMax } : {}),
          },
        }
      : {}),
  };
}

/**
 * Every group's propagated bounds, with room reserved for the exclusions the
 * groups drawn against them have to make.
 *
 * Walked in reverse so each group reserves against bounds that already carry
 * their own reservations. In `a < b < c` the room `b` leaves for `c` narrows
 * `b`, and `a` then has to fit inside the narrowed `b` — reserving against
 * `b`'s propagated bounds instead would leave `a` free to draw the one value
 * `b` can no longer step past. Reverse order is well-founded because a group
 * only ever reserves against groups strictly later than it.
 */
function reserveExclusionHeadroom(
  order: readonly string[],
  groups: Map<string, ConstrainedVariable>,
  edges: readonly ComparatorEdge[],
  exclusions: Map<string, number>,
): Map<string, ConstrainedVariable> {
  const position = new Map(order.map((group, at) => [group, at]));
  const reserved = new Map<string, ConstrainedVariable>();

  for (const group of order.toReversed()) {
    const base = groups.get(group);
    if (base === undefined) continue;

    reserved.set(group, {
      entry: base.entry,
      constraints: reserveHeadroom(base.constraints, group, {
        edges,
        position,
        exclusions,
        reserved,
      }),
    });
  }

  return reserved;
}

/** A group's shared value, from whichever member already carries one. */
function groupValue(
  memberIds: readonly string[],
  resolved: Readonly<Record<string, VariableValue>>,
): VariableValue | undefined {
  for (const id of memberIds) {
    const value = resolved[id];
    if (value !== undefined) return value;
  }
  return undefined;
}

/** What folding a group's comparators reads. A {@link Plan} supplies both. */
type ComparatorContext = Pick<Plan, 'edges' | 'membersOf'>;

/** A group's bounds after its comparators were folded in, and what that cost. */
type FoldedBounds = {
  constraints: VariableConstraints;
  /**
   * Whether the fold emptied the range before it was clamped back — a floor a
   * comparison put above the group's own ceiling, or two comparisons that leave
   * nothing between them. The constraints alongside it are clamped back inside
   * the group's own bounds, so every value inside them breaks one of the
   * comparisons folded in, and the draw leaves such a group blank (`drawGroup`).
   */
  crossed: boolean;
};

/**
 * The group's bounds narrowed by every comparator whose counterpart already
 * holds a value.
 *
 * A comparator against a known value is a bound: `b > a` with `a = 54` puts
 * `b`'s floor at 55. Folding all of them in leaves one range that satisfies the
 * whole set at once, where placing the value relative to a single target
 * satisfies that one rule and silently drops the rest.
 *
 * A comparison against a value the group's own bounds cannot reach folds into a
 * range with nothing in it. The crossed bound is then pulled back only as far as
 * the group's own bounds allow, so the bounds stay a range that other readers
 * can read a value from (`pinnedKeys`), and that the fold was emptied is
 * reported alongside them: it is the one thing that says no value can satisfy
 * the rules the group is drawn for, whoever chose the counterpart.
 */
function applyComparatorBounds(
  variable: ConstrainedVariable,
  group: string,
  { edges, membersOf }: ComparatorContext,
  resolved: Record<string, VariableValue>,
): FoldedBounds {
  const { entry, constraints } = variable;

  // Only these three types accept a comparison rule (see the variable schema),
  // and only they carry a bound a comparison could narrow. Stepping any other
  // type leaves its domain — a boolean becomes 2, an ordinal a value no option
  // offers — so those draw against their own rules alone.
  if (
    entry.type !== 'number' &&
    entry.type !== 'scalar' &&
    entry.type !== 'datetime'
  ) {
    return { constraints, crossed: false };
  }

  const window = constraints.dateWindow;
  const resolution = window?.resolution ?? 'full';
  let minValue = constraints.minValue;
  let maxValue = constraints.maxValue;
  let windowMin = window?.min;
  let windowMax = window?.max;
  // Whether any comparison contributed a bound at all. Bounds that are the
  // group's own can be inverted by a protocol nothing here wrote, and that is
  // not a statement about the values this entity was given.
  let bounded = false;
  // Whether a comparison asked for a date the calendar does not hold, which the
  // folded window cannot show: the bound it needs sits past year 9999 or before
  // year one, and neither is a string any comparison can place.
  let offCalendar = false;
  // The closest two values this group's own draw can produce come, which is
  // what a strict comparison has to leave between it and its counterpart.
  const gap = comparatorGap(variable);

  for (const edge of edges) {
    const groupIsUpper = edge.upper === group;
    if (!groupIsUpper && edge.lower !== group) continue;

    const otherGroup = groupIsUpper ? edge.lower : edge.upper;
    const target = groupValue(
      membersOf.get(otherGroup) ?? [otherGroup],
      resolved,
    );
    if (target === undefined || target === null) continue;

    if (entry.type === 'datetime') {
      if (typeof target !== 'string' || target === '') continue;

      // Written at this group's own resolution, which is the one the value
      // drawn here has to be in. A counterpart that is no date at all — the
      // comparison naming a variable of some other type — yields no bound and
      // leaves this group to its own rules.
      const bound = comparatorBound(target, resolution, {
        boundsUpper: groupIsUpper,
        strict: edge.strict,
      });
      if (bound === undefined) continue;

      bounded = true;
      if (bound.kind === 'empty') {
        // Nothing the calendar holds satisfies this comparison, so the draw
        // goes as far towards it as the group's own window reaches and the
        // fold reports that every value left breaks the rule.
        offCalendar = true;
        if (groupIsUpper) windowMin = tighten(windowMin, window?.max, true);
        else windowMax = tighten(windowMax, window?.min, false);
        continue;
      }

      if (groupIsUpper) windowMin = tighten(windowMin, bound.value, true);
      else windowMax = tighten(windowMax, bound.value, false);
      continue;
    }

    const numeric = Number(target);
    if (Number.isNaN(numeric)) continue;

    const steps = edge.strict ? 1 : 0;
    const bound = steppedNumericBound(
      numeric,
      groupIsUpper ? steps : -steps,
      gap,
    );

    bounded = true;
    if (groupIsUpper) minValue = tighten(minValue, bound, true);
    else maxValue = tighten(maxValue, bound, false);
  }

  if (entry.type === 'datetime') {
    // Read before the clamps, which is the only place the emptiness shows.
    // `tighten` only ever raises a floor and lowers a ceiling, so a floor above
    // the group's own ceiling has already crossed the ceiling held here.
    const crossed =
      bounded &&
      (offCalendar ||
        (windowMin !== undefined &&
          windowMax !== undefined &&
          windowMin > windowMax));

    if (window?.max !== undefined && windowMin !== undefined) {
      windowMin = windowMin > window.max ? window.max : windowMin;
    }
    if (window?.min !== undefined && windowMax !== undefined) {
      windowMax = windowMax < window.min ? window.min : windowMax;
    }
    if (
      windowMin !== undefined &&
      windowMax !== undefined &&
      windowMin > windowMax
    ) {
      windowMin = windowMax;
    }

    return {
      constraints: {
        ...constraints,
        dateWindow: {
          resolution,
          ...(windowMin !== undefined ? { min: windowMin } : {}),
          ...(windowMax !== undefined ? { max: windowMax } : {}),
        },
      },
      crossed,
    };
  }

  // Read before the clamps, exactly as the date branch above reads its own.
  const crossed =
    bounded &&
    minValue !== undefined &&
    maxValue !== undefined &&
    minValue > maxValue;

  if (constraints.maxValue !== undefined && minValue !== undefined) {
    minValue = Math.min(minValue, constraints.maxValue);
  }
  if (constraints.minValue !== undefined && maxValue !== undefined) {
    maxValue = Math.max(maxValue, constraints.minValue);
  }
  if (minValue !== undefined && maxValue !== undefined && minValue > maxValue) {
    minValue = maxValue;
  }

  return {
    constraints: {
      ...constraints,
      ...(minValue !== undefined ? { minValue } : {}),
      ...(maxValue !== undefined ? { maxValue } : {}),
    },
    crossed,
  };
}

/**
 * Whether folding a group's comparators against the values an entity already
 * holds empties its range — the {@link FoldedBounds.crossed} judgement on its
 * own, for readers that want the verdict and not the bounds.
 *
 * Exported so the feasibility pass asks the draw's own arithmetic rather than
 * repeating it. The two readings of a fixed value are made for different
 * reasons — a roster row is taken only when no better row is left, a prompt's
 * value refuses the protocol — but the question underneath them is one
 * question, and a second copy of this
 * fold that drifted from this one could only disagree with the draw it is
 * supposed to describe.
 */
export function comparatorFoldEmptied(
  variable: ConstrainedVariable,
  group: string,
  context: ComparatorContext,
  resolved: Record<string, VariableValue>,
): boolean {
  return applyComparatorBounds(variable, group, context, resolved).crossed;
}

/**
 * The range `ValueGenerator` falls back to when a number variable leaves a side
 * open, mirrored here. A realistic default is only usable while it fits under
 * what is known: a variable that declares no bounds of its own but is required
 * to stay below a value of 10 has a ceiling of 9 and no floor at all, and the
 * generator's own floor of 18 would put every draw above that ceiling.
 *
 * Only `number` needs this. A scalar carries the normalised scale as its bounds
 * from the moment its constraints are built, so it never reaches a draw with a
 * side left open.
 */
const NUMBER_OPEN_RANGE = { floor: 18, span: 62 };

/** A floor for a group given a ceiling but left without one. */
function withFallbackFloor(
  entry: VariableEntry,
  constraints: VariableConstraints,
): VariableConstraints {
  if (entry.type !== 'number') return constraints;

  const { minValue, maxValue } = constraints;
  if (
    minValue !== undefined ||
    maxValue === undefined ||
    maxValue >= NUMBER_OPEN_RANGE.floor
  ) {
    return constraints;
  }

  return { ...constraints, minValue: maxValue - NUMBER_OPEN_RANGE.span };
}

/**
 * The one value a group's rules leave it, when they leave exactly one. Only the
 * types a comparator narrows are considered: for the rest a range of one is
 * either unreachable or not something a bound describes.
 */
function soleValue(
  entry: VariableEntry,
  constraints: VariableConstraints,
): VariableValue | undefined {
  if (entry.type === 'datetime') {
    const window = constraints.dateWindow;
    if (window?.min !== undefined && window.min === window.max) {
      return window.min;
    }
    return undefined;
  }

  const { minValue, maxValue } = constraints;
  if (minValue === undefined || maxValue === undefined) return undefined;
  if (entry.type !== 'scalar' && entry.type !== 'number') return undefined;
  // A number is drawn on the grid (`numberDraw`): a range leaves it one value
  // only where its two bounds meet.
  return minValue === maxValue ? minValue : undefined;
}

/**
 * Comparison keys of the values that the rules leave a counterpart still to be
 * drawn, where they leave it exactly one (`pinned`).
 *
 * A counterpart that the draw has already settled (`settled`) needs nothing
 * here: the rules between the group and the values that the entity holds are
 * judged on each value drawn (`breaksCrossRule` in `drawGroup`), and a
 * counterpart left blank lends no rule. One still to be drawn has nothing to be
 * judged against yet, but when it can take only one value, taking that value
 * here would leave it nothing at all, and no redraw of its own could recover
 * it. It can take only one value when a member that is not drawn again keeps
 * a value, which `sameAs` gives the whole group, or when the comparators
 * narrow it to one. Both ends of a `differentFrom` are read: the ordering pass
 * drops the edge that would close a cycle, so either end can be drawn first.
 * This is a precaution, as the reservation is, and the draw gives it up where
 * it leaves this group nothing: one answer left blank is better than two.
 *
 * The comparators' single value is read from the counterpart's propagated
 * bounds rather than its reserved ones. The reservation has already
 * subtracted the steps its own dependents might need, which is a precaution
 * and not a limit, so a counterpart that looks pinned after it can still have
 * values to draw and forbidding one would take away a value that was
 * genuinely available. What this guarantees is therefore narrow: a
 * counterpart the comparators alone pin to one value keeps it. One left two or
 * more values can still be emptied by the draws around it, which is what the
 * reservation is for.
 */
function pinnedKeys(
  group: string,
  plan: Plan,
  resolved: Record<string, VariableValue>,
  settled: ReadonlySet<string>,
): Set<string> {
  const { membersOf, propagated, excluded } = plan;
  const pinned = new Set<string>();

  for (const other of excluded.get(group) ?? []) {
    if (settled.has(other)) continue;

    const kept = groupValue(membersOf.get(other) ?? [other], resolved);
    if (kept !== undefined) {
      if (kept !== null) pinned.add(valueKey(kept));
      continue;
    }

    const variable = propagated.get(other);
    if (variable === undefined) continue;

    const sole = soleValue(
      variable.entry,
      applyComparatorBounds(variable, other, plan, resolved).constraints,
    );
    if (sole !== undefined) pinned.add(valueKey(sole));
  }

  return pinned;
}

/**
 * The `unique` variables of one group, each of which claims the group's value
 * in a slot of its own: `unique` is a rule of the variable that declares it,
 * so its values must differ from that variable's values on other entities,
 * and a variable that `sameAs` holds equal to it is not held to them. A group
 * that the draw gives one value gives it to each of these.
 */
function uniqueMembers(
  variables: EntityConstraints,
  memberIds: readonly string[],
): string[] {
  return memberIds.filter(
    (id) => variables.get(id)?.constraints.unique === true,
  );
}

/**
 * For each variable, the `unique` variables that `sameAs` can hold equal to
 * it (`slots`), itself included when it declares `unique`, and every variable
 * of its group (`group`). A value that an entity is given rather than drawn (a
 * roster row's, a prompt's `additionalAttributes`) is checked against, and
 * held back in, each of those slots, because a draw of any of them alongside
 * it takes that value. Callers pass the rules that the interview checks at
 * some point (`checkedConstraints`), which feasibility reads too: a value is
 * held in the slot of a variable only where the two are present on one entity
 * when the rule that joins them is checked.
 */
export function uniqueSlotsHeldEqual(
  entity: EntityConstraints,
): Map<string, { slots: string[]; group: string[] }> {
  const { membersOf, groupOf } = resolveGenerationOrder(entity);
  const held = new Map<string, { slots: string[]; group: string[] }>();

  for (const id of entity.keys()) {
    const group = membersOf.get(groupOf.get(id) ?? id) ?? [id];
    const slots = uniqueMembers(entity, group);
    if (slots.length > 0) held.set(id, { slots, group });
  }

  return held;
}

/**
 * Whether the values an entity is given rather than drawn leave the draw a way
 * to fill the rest of it.
 *
 * A fixed value settles its own variable and nothing more. Whatever rule spans
 * it and a variable the draw still owns is met by whichever value that draw
 * produces — and where the fixed value pushes its counterpart past the
 * counterpart's own bounds, no value it can produce meets it, and the draw
 * leaves that counterpart blank (`drawGroup`). A roster row or a prompt that
 * would leave an answer blank that way is judged before it is taken, so a row
 * that the draw can complete is taken first and the prompt is refused.
 *
 * Judged in two passes, neither of which guesses.
 *
 * The first is the same complete search a component is solved with during
 * generation, pinned the same way: the fixed values enter as pins and the rest
 * of the component is searched around them. Only a proven `unsat` is an answer.
 * An oversized component, an unenumerable domain or an exhausted search budget
 * all leave the assignment accepted, exactly as they leave the draw to its
 * greedy path — this reads the solver's proofs, it does not add a second
 * opinion about what is satisfiable.
 *
 * Which leaves the greedy path itself to account for, since accepting is what
 * hands the assignment to it. So the second pass asks a narrower question the
 * draw's own arithmetic answers outright: fold each unsettled group's
 * comparators against the fixed values exactly as the draw is about to, and see
 * whether the fold empties the range. An empty fold is not an opinion about
 * satisfiability — it says every value inside that group's own bounds breaks
 * one of the comparisons, so the draw would leave the group blank. That is the
 * completed entity verified ahead of being built, and it is why an
 * unenumerable domain no longer means an unchecked one.
 *
 * The two cannot disagree. Where the search proves a completion exists, some
 * value satisfies every comparison, so no group's fold can be empty — those
 * groups are skipped rather than reasoned about twice, which also keeps the
 * fold off the path a solved component already took.
 *
 * The component analysis is resolved once for the entity type and the returned
 * predicate applied per assignment, so a roster costs one analysis, at most one
 * search per row, and a fold that is one pass over the comparators.
 */
export function completionCheckFor(
  entity: EntityConstraints,
): (fixed: Record<string, VariableValue>) => boolean {
  const { order, membersOf, groupOf } = resolveGenerationOrder(entity);
  const edges = groupComparatorEdges(entity, groupOf);
  const excluded = differentFromGroups(entity, groupOf);
  const { groups: propagated } = propagateComparatorBounds(
    intersectGroupConstraints(entity, membersOf),
    order,
    edges,
  );

  const tractable = componentsFor(entity, propagated, order, edges, excluded)
    .map((component) => component.tractable)
    .filter((component) => component !== undefined);

  // Only a group a comparison can bound is worth folding: nothing else takes a
  // bound from a fixed value, so nothing else can have its range emptied by one.
  const comparatorEnds = new Set<string>();
  for (const edge of edges) {
    comparatorEnds.add(edge.lower);
    comparatorEnds.add(edge.upper);
  }

  if (tractable.length === 0 && comparatorEnds.size === 0) return () => true;

  return (fixed) => {
    const pins = new Map<string, VariableValue>();
    for (const [group, memberIds] of membersOf) {
      const held = groupValue(memberIds, fixed);
      // A null binds no comparator and collides with no drawn value, so it
      // settles nothing here either — the same reading the draw gives a null
      // counterpart.
      if (held !== undefined && held !== null) pins.set(group, held);
    }
    if (pins.size === 0) return true;

    const settled = new Set<string>();
    for (const component of tractable) {
      if (!component.groups.some((group) => pins.has(group))) continue;
      // A component the fixed values settle entirely leaves nothing to
      // complete. Whether those values may stand together is what the rules
      // between two fixed values already answer, and answering it twice could
      // only disagree.
      if (component.groups.every((group) => pins.has(group))) continue;

      const verdict = solveComponent(component, { pins });
      if (verdict.kind === 'unsat') return false;
      if (verdict.kind === 'sat') {
        for (const group of component.groups) settled.add(group);
      }
    }

    // Read against the propagated bounds rather than the reserved ones, which
    // are what the draw falls back to when the room it held for a dependent
    // leaves it nothing: a fold empty even there is empty for every value the
    // draw could reach.
    for (const group of comparatorEnds) {
      if (pins.has(group) || settled.has(group)) continue;
      const variable = propagated.get(group);
      if (variable === undefined) continue;
      if (comparatorFoldEmptied(variable, group, { edges, membersOf }, fixed)) {
        return false;
      }
    }

    return true;
  };
}

/**
 * Generates one entity's attributes in dependency order, so each variable is
 * drawn once every value it is defined against is known. Variables joined by
 * `sameAs` share a single value drawn against their combined rules.
 *
 * `existing` supplies values the entity already holds, which comparison and
 * `differentFrom` rules read but which are not re-emitted. `only` narrows what
 * is generated to a subset of the entity's variables.
 *
 * A draw narrowed by `only` applies only the rules between the variables that
 * are present: those it draws and those that `existing` gives a value
 * (`presentConstraints`). The rules that a value in `existing` declares
 * apply only when it is `checked` (none of them, unless the caller says
 * otherwise): a form checks the rules of the fields that it shows, and of no
 * other value that the entity holds, such as a value that a prompt or a roster
 * row gives it. An answer of `answers`, the answers
 * that the form shows and the participant can change, that a rule ties to a
 * drawn variable is drawn again with it, as a participant changes the answers
 * that the rule compares, and is emitted. The variables that a later stage
 * may write on the entity (`ctx.writtenLater`) and that a rule ties to the
 * draw are drawn with it, by the rules that they declare, because the
 * interview checks those rules against the values drawn now when it asks
 * them: the values drawn now should leave them a value. They are not
 * emitted, and their `unique` values are not answers: each is reserved for
 * the entity (`UniqueRegistry.reserveFor`), so the draws for the entities
 * after this one prefer other values and leave them room too, but no value
 * is taken from another entity's answer on account of an answer that may
 * never be given. A reserved value is kept apart from the values that other
 * entities hold for the same variable, whether answers or reservations
 * (`isTakenFor`). The later stage that asks the variable draws it against
 * the answers that other entities hold then, and its claim replaces the
 * reservation. This is a preference, never a cost: whether a later stage
 * asks a variable can depend on answers that do not exist yet. Where the draw
 * with the variables to come leaves more of the answers that it emits blank
 * than the draw without them, the draw gives back the values that it claimed
 * and reserved and keeps the draw of the present variables alone, as if no
 * stage came after it.
 *
 * Where no value meets every rule of an answer, given the values that are
 * present, the draw leaves that answer blank (`drawGroup`): it is not
 * emitted, it holds no `unique` value, and it lends no rule to the answers
 * drawn after it. A blank answer is absent, as an answer that a form hides
 * is, so a later stage that asks the variable draws it again.
 *
 * `owner` names the entity (its node, edge or ego id), whose claims in the
 * `unique` slots its draws replace (`UniqueRegistry`). Without one, the draw
 * is for a new entity that holds no claim yet.
 */
export function generateEntityAttributes(
  declared: EntityConstraints,
  ctx: GenerationContext,
  scope: EntityScopeRef,
  index: number,
  options?: EntityDrawOptions,
): Record<string, VariableValue> {
  return drawEntityAttributes(declared, ctx, scope, index, options).values;
}

type EntityDrawOptions = Readonly<{
  existing?: Readonly<Record<string, VariableValue>>;
  only?: Set<string>;
  checked?: ReadonlySet<string>;
  /** The values of `existing` that the form cannot read (`presentConstraints`). */
  unseen?: ReadonlySet<string>;
  answers?: ReadonlySet<string>;
  owner?: string;
}>;

/**
 * `generateEntityAttributes`, with the answers that the draw leaves blank
 * (`blank`): those that it emits without a value although `existing` gives
 * them one. No value meets their rules alongside the others (a text whose
 * patterns no value matches, say), so the participant leaves them blank, and
 * the caller removes the values that they held.
 */
export function drawEntityAttributes(
  declared: EntityConstraints,
  ctx: GenerationContext,
  scope: EntityScopeRef,
  index: number,
  options?: EntityDrawOptions,
): { values: Record<string, VariableValue>; blank: ReadonlySet<string> } {
  const owner = options?.owner ?? newOwner();
  const ahead = presentDraw(declared, options, ctx.writtenLater?.(scope));
  if (!ahead.lookahead) {
    return drawPresent(ahead, ctx, scope, index, options, owner);
  }

  // The variables to come steer the values drawn now, and never cost an
  // answer: whether a later stage asks them can depend on answers that do not
  // exist yet. Where the draw with them leaves an answer that it emits blank,
  // the present variables are drawn alone as well, and the draw that leaves
  // fewer answers blank is kept, with the claims that it made.
  const registry = scopeKey(scope);
  const slots = uniqueMembers(declared, [...declared.keys()]);
  const beforeDraw = ctx.uniqueRegistry.checkpoint(registry, slots, owner);
  const steered = drawPresent(ahead, ctx, scope, index, options, owner);
  if (steered.unanswered === 0) return steered;

  const afterSteered = ctx.uniqueRegistry.checkpoint(registry, slots, owner);
  beforeDraw();
  const alone = drawPresent(
    presentDraw(declared, options, undefined),
    ctx,
    scope,
    index,
    options,
    owner,
  );
  if (alone.unanswered < steered.unanswered) return alone;
  afterSteered();
  return steered;
}

/** One draw of `drawEntityAttributes`, by the rules that `presentDraw` reads. */
function drawPresent(
  { entity, only, drawn }: PresentDraw,
  ctx: GenerationContext,
  scope: EntityScopeRef,
  index: number,
  options: EntityDrawOptions | undefined,
  owner: string,
): {
  values: Record<string, VariableValue>;
  blank: ReadonlySet<string>;
  /** How many of the answers that the draw emits it leaves blank. */
  unanswered: number;
} {
  const existing = options?.existing;
  const { order, membersOf, groupOf } = resolveGenerationOrder(entity);
  // A value that the entity holds for a variable being drawn again is about to
  // be replaced, so no rule reads it: a rule that compared it would bound the
  // new values by one that the entity no longer holds.
  const resolved: Record<string, VariableValue> = { ...existing };
  for (const id of drawn ?? []) delete resolved[id];
  const produced: Record<string, VariableValue> = {};

  const edges = groupComparatorEdges(entity, groupOf);
  const excluded = differentFromGroups(entity, groupOf);

  // Every group's rules are settled before any group is drawn: propagation
  // reads the bounds on both sides of each comparator, and the headroom
  // reserved in one group is read from the group drawn against it.
  const intersected = intersectGroupConstraints(entity, membersOf);
  const { groups: propagated } = propagateComparatorBounds(
    intersected,
    order,
    edges,
  );
  // A number that the entity holds and the draw does not change bounds the
  // groups that a comparator chain joins to it, however far along the chain
  // they are drawn, so it is propagated as a range of one value.
  const bounded =
    drawn === undefined
      ? intersected
      : withHeldNumbers(intersected, membersOf, drawn, resolved);
  /**
   * The plan for the groups still to be drawn, without the rules of the
   * groups that the draw has left blank (`absent`). A blank answer is absent,
   * so it lends no rules to the answers drawn after it: a comparison with it
   * no longer narrows their bounds, and they need not differ from it.
   */
  const planWithout = (absent: ReadonlySet<string>): Plan => {
    const presentEdges =
      absent.size === 0
        ? edges
        : edges.filter(
            ({ lower, upper }) => !absent.has(lower) && !absent.has(upper),
          );
    const presentExcluded =
      absent.size === 0
        ? excluded
        : new Map(
            [...excluded]
              .filter(([group]) => !absent.has(group))
              .map(([group, others]) => [
                group,
                new Set([...others].filter((other) => !absent.has(other))),
              ]),
          );
    const drawnBounds =
      bounded === intersected && absent.size === 0
        ? propagated
        : propagateComparatorBounds(bounded, order, presentEdges).groups;
    return {
      variables: entity,
      membersOf,
      edges: presentEdges,
      groups: reserveExclusionHeadroom(
        order,
        drawnBounds,
        presentEdges,
        exclusionCounts(drawnBounds, presentExcluded),
      ),
      propagated: drawnBounds,
      excluded: presentExcluded,
    };
  };
  const absent = new Set<string>();
  let plan = planWithout(absent);

  const componentOf = new Map<string, SolvableComponent>();
  for (const component of componentsFor(
    entity,
    propagated,
    order,
    edges,
    excluded,
  )) {
    for (const group of component.groups) componentOf.set(group, component);
  }
  const state: DrawState = {
    scope,
    index,
    resolved,
    drawn,
    emitted: only,
    existing,
    owner,
    realisticNames: realisticNameVariables(ctx.codebook, scope, entity),
    // A group that the draw does not give a value keeps what it holds.
    settled: new Set(
      drawn === undefined
        ? []
        : order.filter(
            (group) =>
              !(membersOf.get(group) ?? [group]).some((id) => drawn.has(id)),
          ),
    ),
  };
  const solved = new Map<string, VariableValue>();
  const attempted = new Set<SolvableComponent>();

  for (const group of order) {
    const memberIds = membersOf.get(group) ?? [group];
    if (drawn && !memberIds.some((id) => drawn.has(id))) continue;

    const variable = plan.groups.get(group);
    if (variable === undefined) continue;

    // A whole component is settled at its first drawn group, so every value
    // is chosen in sight of every rule. Anything short of a solution — an
    // oversized component, an exhausted search, a genuinely unsatisfiable
    // set — leaves `solved` empty and the greedy path below drawing exactly
    // as it always has.
    const component = componentOf.get(group);
    if (component?.tractable !== undefined && !attempted.has(component)) {
      attempted.add(component);
      const assignment = solveTractableComponent(
        component.tractable,
        plan,
        ctx,
        state,
      );
      if (assignment !== undefined) {
        for (const [solvedGroup, value] of assignment) {
          solved.set(solvedGroup, value);
        }
      }
    }

    // A group of variables to come only is given the value that the solve of
    // its component chose with every rule in sight. The greedy draw settles
    // one group at a time, in dependency order, where such a group can come
    // before the answers that it bounds and leave them no value, so it leaves
    // the group to the bounds that propagation gives them.
    if (!emitsGroup(memberIds, state) && !solved.has(group)) continue;

    const value = drawGroup(
      plan,
      group,
      variable,
      ctx,
      state,
      solved.get(group),
    );
    state.settled.add(group);
    if (value === undefined) {
      // A group left blank, none of whose members keeps a value, is absent:
      // the groups still to be drawn are planned without its rules.
      const tied =
        edges.some(({ lower, upper }) => lower === group || upper === group) ||
        excluded.has(group);
      if (tied && groupValue(memberIds, resolved) === undefined) {
        absent.add(group);
        plan = planWithout(absent);
      }
      continue;
    }

    for (const id of memberIds) {
      resolved[id] = value;
      if (!only || only.has(id)) produced[id] = value;
    }
  }

  const blank = new Set<string>();
  for (const id of only ?? []) {
    const held = existing?.[id];
    if (entity.has(id) && !(id in produced) && held !== undefined) {
      blank.add(id);
    }
  }
  let unanswered = 0;
  for (const id of only ?? entity.keys()) {
    if (entity.has(id) && !(id in produced)) unanswered += 1;
  }
  return { values: produced, blank, unanswered };
}

/**
 * `groups` with each group that the draw does not change and that holds a
 * number in `resolved` narrowed to that number.
 */
function withHeldNumbers(
  groups: Map<string, ConstrainedVariable>,
  membersOf: Map<string, string[]>,
  drawn: ReadonlySet<string>,
  resolved: Readonly<Record<string, VariableValue>>,
): Map<string, ConstrainedVariable> {
  const pinned = new Map(groups);
  for (const [group, variable] of groups) {
    const memberIds = membersOf.get(group) ?? [group];
    if (memberIds.some((id) => drawn.has(id))) continue;
    const held = groupValue(memberIds, resolved);
    if (typeof held !== 'number' || !isNumeric(variable)) continue;
    pinned.set(group, {
      ...variable,
      constraints: { ...variable.constraints, minValue: held, maxValue: held },
    });
  }
  return pinned;
}

/**
 * The values that the entity holds whose rules a draw checks, unless the
 * caller names them: none. The interview checks a variable's rules only when
 * a form that shows it is submitted, so only the caller, which knows the
 * form, can say which held values its fields show.
 */
const NO_CHECKED_VALUES: ReadonlySet<string> = new Set();

/**
 * What a draw narrowed to `only` reads (`presentConstraints`), what it emits
 * and what it draws. It emits `only`, and every answer of `answers` that a
 * rule ties to one of them, through the answers it adds: a participant who
 * changes one answer changes the answers that the form compares with it as
 * well, so each of them is drawn again rather than held at a value that the
 * changed answer no longer meets. It draws those, and every variable to come
 * (`toCome`) that a rule ties to one of them, through the variables to come
 * it adds, so that the values that it emits leave each of them a value. A
 * draw that is not narrowed reads every rule.
 */
function presentDraw(
  declared: EntityConstraints,
  options: EntityDrawOptions | undefined,
  later: readonly ReadonlySet<string>[] | undefined,
): PresentDraw {
  const only = options?.only;
  if (only === undefined) {
    return { entity: declared, only, drawn: only, lookahead: false };
  }

  const held = new Set<string>();
  for (const [id, value] of Object.entries(options?.existing ?? {})) {
    if (!only.has(id) && value !== undefined && value !== null) held.add(id);
  }
  const { constraints: entity, toCome } = presentConstraints(declared, {
    drawn: only,
    held,
    checked: options?.checked ?? NO_CHECKED_VALUES,
    ...(options?.unseen === undefined ? {} : { unseen: options.unseen }),
    ...(later === undefined ? {} : { later }),
  });

  const redrawn = new Set(
    [...(options?.answers ?? [])].filter((id) => held.has(id)),
  );
  const emitted =
    redrawn.size === 0 ? only : tiedVariables(entity, only, redrawn);
  const drawn =
    toCome.size === 0 ? emitted : tiedVariables(entity, emitted, toCome);
  return { entity, only: emitted, drawn, lookahead: toCome.size > 0 };
}

type PresentDraw = Readonly<{
  entity: EntityConstraints;
  only: ReadonlySet<string> | undefined;
  drawn: ReadonlySet<string> | undefined;
  /** Whether the rules read any variable to come (`toCome`). */
  lookahead: boolean;
}>;

/**
 * Component analysis memoised by the entity-type descriptor it derives from.
 *
 * Every input to `solvableComponents` is a pure function of the descriptor,
 * generation runs once per entity, and neither the components nor their
 * domains are ever mutated (each solve copies what it filters or reorders) —
 * so a type's domains are built once per run instead of once per node, which
 * for a wide-but-tractable categorical is the difference between one and
 * thousands of six-figure-element enumerations.
 */
const componentCache = new WeakMap<EntityConstraints, SolvableComponent[]>();

function componentsFor(
  entity: EntityConstraints,
  propagated: Map<string, ConstrainedVariable>,
  order: readonly string[],
  edges: readonly ComparatorEdge[],
  excluded: Map<string, Set<string>>,
): SolvableComponent[] {
  const cached = componentCache.get(entity);
  if (cached !== undefined) return cached;
  const components = solvableComponents(propagated, order, edges, excluded);
  componentCache.set(entity, components);
  return components;
}

/**
 * One complete solve of a component for the entity being generated.
 *
 * Groups the entity keeps values for enter as pins; groups outside the run
 * with nothing held are dropped along with their constraints, which is what
 * the greedy path does with a rule whose counterpart never resolves. Free
 * groups' domains lose whatever a unique registry has issued another entity —
 * the entity's own values stay open to it, so a redraw may keep them — and
 * are searched in a seeded shuffle: the run stays reproducible for a seed
 * while entities land on different assignments.
 *
 * Returns the free groups' values, or undefined when the search found no
 * solution or ran out of budget — never a refusal, always a fallback.
 */
function solveTractableComponent(
  tractable: TractableComponent,
  plan: Plan,
  ctx: GenerationContext,
  state: DrawState,
): Map<string, VariableValue> | undefined {
  const { scope, resolved, drawn, existing, owner } = state;
  const registry = scopeKey(scope);
  const pins = new Map<string, VariableValue>();
  const exclude = new Set<string>();
  const free: string[] = [];

  for (const group of tractable.groups) {
    const memberIds = plan.membersOf.get(group) ?? [group];

    if (drawn && !memberIds.some((id) => drawn.has(id))) {
      const held = groupValue(memberIds, resolved);
      // A null counterpart never binds a comparator, and no drawn value can
      // collide with it, so dropping the group mirrors ignoring the rule.
      if (held === undefined || held === null) exclude.add(group);
      else pins.set(group, held);
      continue;
    }

    if (drawn && existing) {
      const keeper = memberIds.find(
        (id) => !drawn.has(id) && existing[id] !== undefined,
      );
      if (keeper !== undefined) {
        const held = existing[keeper];
        if (held === undefined || held === null) exclude.add(group);
        else pins.set(group, held);
        continue;
      }
    }

    free.push(group);
  }

  if (free.length === 0) return undefined;

  const uniqueSlots = new Map<string, string[]>();
  for (const group of free) {
    const slots = uniqueMembers(
      plan.variables,
      plan.membersOf.get(group) ?? [group],
    );
    if (slots.length > 0) uniqueSlots.set(group, slots);
  }

  // Two unique groups inside one component cannot be allocated safely one
  // entity at a time: whichever pairing this entity takes can strand a later
  // one, and cross-entity allocation is deliberately not modelled here. The
  // greedy draw's per-slot monotonic sequences allocate those families the
  // way they always have, so the component is left to them untouched.
  if (uniqueSlots.size > 1) return undefined;

  // One draw from the run's stream seeds a local shuffle, so the stream
  // advances by exactly one step per solve whatever the search does — a
  // capped or unsatisfiable solve cannot shift the draws that follow it, and
  // a domain's size never shows through as extra consumption.
  const shuffleSeed = ctx.valueGen.randomInt(0, 2 ** 31 - 1);

  const solveWith = (
    allowReserved: boolean,
  ): ReturnType<typeof solveComponent> => {
    const rand = mulberry32(shuffleSeed);
    return solveComponent(tractable, {
      pins,
      exclude,
      ...(uniqueSlots.size > 0
        ? {
            restrict: (group: string, value: VariableValue): boolean => {
              const slots = uniqueSlots.get(group) ?? [];
              return slots.every(
                (slot) =>
                  !isTakenFor(ctx, state, slot, value) &&
                  (allowReserved ||
                    !ctx.uniqueRegistry.isReserved(
                      registry,
                      slot,
                      value,
                      owner,
                    )),
              );
            },
          }
        : {}),
      // A unique group's slot is shared with every entity still to come, so
      // its values are consumed bottom-up the way the distinct-sequence draw
      // always consumed them: u over [0,1] and v over [1,2] with v > u must
      // allocate (0,1) before (1,2), where a shuffle could take (0,2) and
      // strand the next entity. Groups without a slot cost nothing across
      // entities and keep the shuffle that makes their data vary.
      orderDomain: (group, values) =>
        uniqueSlots.has(group) ? [...values] : shuffledBy(rand, values),
    });
  };

  // Values reserved for roster rows still to be drawn, and for answers that
  // other entities may give later, give way exactly as they do on the greedy
  // path: preferred against while anything else satisfies the component,
  // taken once nothing else provably does. Only a
  // proven unsat unlocks them — an unknown means unreserved assignments may
  // remain unexplored, and is handled like any other exhausted budget.
  let verdict = solveWith(false);
  if (verdict.kind === 'unsat' && uniqueSlots.size > 0) {
    verdict = solveWith(true);
  }

  if (verdict.kind !== 'sat') return undefined;

  const assignment = new Map<string, VariableValue>();
  for (const group of free) {
    const value = verdict.assignment.get(group);
    if (value !== undefined) assignment.set(group, value);
  }
  return assignment;
}

// The same generator the corpus harness uses; any small seeded PRNG works, as
// long as it is not the run's own faker stream.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates over a local seeded stream, so output is reproducible. */
function shuffledBy(
  rand: () => number,
  values: readonly VariableValue[],
): VariableValue[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const swap = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = swap;
  }
  return copy;
}

/** The entity's groups and the rules between them, resolved once. */
type Plan = {
  /** Every variable's own descriptor, before grouping merged any of them. */
  variables: EntityConstraints;
  membersOf: Map<string, string[]>;
  edges: readonly ComparatorEdge[];
  /**
   * Each group's combined rules, propagated and with headroom reserved. What
   * every group is drawn against.
   */
  groups: Map<string, ConstrainedVariable>;
  /**
   * The same rules before the reservation narrowed them, which is every value
   * the comparators leave a group rather than the ones left after room was held
   * back for its dependents. Read wherever a group has to be judged genuinely
   * out of values rather than merely narrow.
   */
  propagated: Map<string, ConstrainedVariable>;
  /** Which groups each group's value must differ from. */
  excluded: Map<string, Set<string>>;
};

/** What the run so far contributes to the draw. */
type DrawState = {
  scope: EntityScopeRef;
  index: number;
  resolved: Record<string, VariableValue>;
  /**
   * The variables that the draw gives a value: those that it emits and the
   * variables to come that it draws with them. Every variable when absent.
   */
  drawn: ReadonlySet<string> | undefined;
  /** The variables that the draw emits. Every variable when absent. */
  emitted: ReadonlySet<string> | undefined;
  existing: Readonly<Record<string, VariableValue>> | undefined;
  /** The entity whose claims the draw replaces (`UniqueRegistry`). */
  owner: string;
  /** The variables that draw names (`realisticNameVariables`). */
  realisticNames: ReadonlySet<string>;
  /** The groups that the draw has given a value or left blank. */
  settled: Set<string>;
};

/**
 * Whether the draw emits a value for the group: whether one of its members
 * is emitted. A group of variables to come only is drawn to leave the
 * emitted values room, and is not emitted (`presentConstraints`).
 */
const emitsGroup = (memberIds: readonly string[], state: DrawState): boolean =>
  state.emitted === undefined ||
  memberIds.some((id) => state.emitted?.has(id) === true);

/**
 * Whether the value of `id` after the draw is an answer: whether the draw
 * emits `id`, or `id` keeps a value that the entity holds. The value of any
 * other variable is provisional: a later stage may ask the variable, or may
 * never ask it. A provisional `unique` value is reserved, not claimed
 * (`UniqueRegistry.reserveFor`), so it takes no value from another entity's
 * answer. It is kept apart from the values that other entities hold for the
 * variable, provisional values included (`isTakenFor`).
 */
const answersVariable = (id: string, state: DrawState): boolean => {
  if (state.emitted === undefined || state.emitted.has(id)) return true;
  const held = state.existing?.[id];
  return state.drawn?.has(id) !== true && held !== undefined && held !== null;
};

/**
 * Whether `value` is taken for the slot of `id` on the entity being drawn.
 * An answer may take any value that no other entity holds as an answer: a
 * value that another entity holds for an answer still to come only steers it
 * (`isReserved`). A provisional value may take no value that another entity
 * holds, as an answer or as a provisional value.
 */
const isTakenFor = (
  ctx: GenerationContext,
  state: DrawState,
  id: string,
  value: VariableValue,
): boolean => {
  const registry = scopeKey(state.scope);
  return answersVariable(id, state)
    ? ctx.uniqueRegistry.isTaken(registry, id, value, state.owner)
    : ctx.uniqueRegistry.isHeld(registry, id, value, state.owner);
};

let unowned = 0;

/** An owner for a draw that names none: a new entity, holding no claim. */
const newOwner = (): string => `\u0000unowned:${++unowned}`;

const NO_NAMES: ReadonlySet<string> = new Set();

const realisticNamesOf = new WeakMap<EntityConstraints, ReadonlySet<string>>();

/**
 * The variables of an entity that draw realistic names: the text attributes
 * of a node type that its Label may show (`attributesLabelMayShow`). For the
 * default Label, those that Find attribute (name) and Find attribute (label)
 * can return. A node type without a Label reads as the default Label. An
 * edge and the participant have no Label, so none of theirs draw names.
 * Worked out once for each entity type's constraints.
 */
function realisticNameVariables(
  codebook: StructuralCodebook,
  scope: EntityScopeRef,
  entity: EntityConstraints,
): ReadonlySet<string> {
  if (scope.entity !== 'node') return NO_NAMES;
  const known = realisticNamesOf.get(entity);
  if (known !== undefined) return known;
  const textVariables = Object.fromEntries(
    [...entity.values()]
      .filter(({ entry }) => entry.type === 'text')
      .map(({ entry }) => [
        entry.id,
        { name: entry.name, type: 'text' as const },
      ]),
  );
  const names = new Set(
    attributesLabelMayShow(codebook.node?.[scope.type] ?? {}, textVariables),
  );
  realisticNamesOf.set(entity, names);
  return names;
}

/**
 * Draws one group's value, or leaves the group blank.
 *
 * The value is given to every member of the group that the draw gives a value
 * (`drawn`), and has to meet every rule that applies to it, given the values
 * that are present: the members' own rules, and the rules between them and
 * the values that the entity holds and that this draw has given so far. Where
 * no value meets them all, the group is left blank: no member is given a
 * value, and the group holds no `unique` value. That is the one way the draw
 * deals with an answer it cannot give, whatever the reason: rules that no
 * value the generator can build meets (a text whose patterns it cannot read,
 * say), comparisons that the values chosen for other answers leave no room
 * for, or `unique` values that the entities drawn before it have taken. It
 * never emits a value that breaks a rule, and it never refuses: a protocol
 * whose declared rules no value can meet is refused before anything is drawn
 * (`analyseFeasibility`).
 */
function drawGroup(
  plan: Plan,
  group: string,
  variable: ConstrainedVariable,
  ctx: GenerationContext,
  state: DrawState,
  solved?: VariableValue,
): VariableValue | undefined {
  const { scope, index, resolved, drawn, existing, owner, realisticNames } =
    state;
  const { membersOf } = plan;
  const memberIds = membersOf.get(group) ?? [group];
  const slots = uniqueMembers(plan.variables, memberIds);
  const unique = slots.length > 0;
  const registry = scopeKey(scope);
  // The members that this draw gives the value, and their `unique` slots. A
  // member that keeps a value it holds keeps its claim on it too.
  const given = new Set(
    drawn === undefined ? memberIds : memberIds.filter((id) => drawn.has(id)),
  );
  const givenSlots = slots.filter((slot) => given.has(slot));
  // A claim replaces the one the entity held in the slot, so a redrawn group
  // never leaves the entity holding two of a slot's values while it holds
  // one, which would drain a value space that feasibility sized against the
  // entity count. The value is an answer in the slot of each member whose
  // value is an answer (`answersVariable`). Any other member may never be
  // asked, so its slot only holds the value back (`reserveFor`): the draws
  // for other entities prefer other values, and a value that the entity
  // never answers is taken from no other answer.
  const claim = (value: VariableValue): VariableValue => {
    for (const slot of slots) {
      if (answersVariable(slot, state)) {
        ctx.uniqueRegistry.claim(registry, slot, value, owner);
      } else {
        ctx.uniqueRegistry.reserveFor(registry, slot, value, owner);
      }
    }
    return value;
  };
  // A blank answer holds no value, so it gives back whatever the entity held
  // in the slots of the members that are left blank.
  const leaveBlank = (): undefined => {
    for (const slot of givenSlots) {
      ctx.uniqueRegistry.release(registry, slot, owner);
    }
    return undefined;
  };
  const isTaken = (value: VariableValue): boolean =>
    slots.some((slot) => isTakenFor(ctx, state, slot, value));
  const isReserved = (value: VariableValue): boolean =>
    slots.some((slot) =>
      ctx.uniqueRegistry.isReserved(registry, slot, value, owner),
    );
  // Whether giving `value` to the members breaks one of their own rules, which
  // no other value the generator builds for the same rules can then mend.
  const breaksOwnRule = (value: VariableValue): boolean =>
    [...given].some((id) => {
      const member = plan.variables.get(id);
      return member !== undefined && ownRuleBroken(member, value) !== undefined;
    });
  // Whether giving `value` to the members breaks a rule between one of them
  // and a value that the entity holds.
  const breaksCrossRule = (value: VariableValue): boolean => {
    const assigned: Record<string, VariableValue> = { ...resolved };
    for (const id of memberIds) assigned[id] = value;
    return (
      crossRuleBrokenByFixedValues(
        plan.variables,
        assigned,
        new Set(memberIds),
      ) !== undefined
    );
  };

  // A member that is not being regenerated keeps the value it already holds,
  // and `sameAs` makes that the whole group's value — redrawing would leave the
  // entity holding two values the rule says are one. It is claimed like a drawn
  // value, so a later entity cannot be issued it a second time. The members
  // drawn now take it too, so where it breaks one of their rules, or another
  // entity already holds it in one of their slots, they are left blank.
  if (drawn && existing) {
    for (const id of memberIds) {
      const held = existing[id];
      if (!drawn.has(id) && held !== undefined && held !== null) {
        if (
          givenSlots.some((slot) => isTakenFor(ctx, state, slot, held)) ||
          breaksOwnRule(held) ||
          breaksCrossRule(held)
        ) {
          return leaveBlank();
        }
        return claim(held);
      }
    }
  }

  // A value the component solve already chose, against the values that other
  // entities hold, so claiming is all that is left to do.
  if (
    solved !== undefined &&
    solved !== null &&
    !breaksOwnRule(solved) &&
    !breaksCrossRule(solved)
  ) {
    return claim(solved);
  }

  // Where the comparisons with the values that the entity holds leave the
  // group nothing inside its own bounds, every value that the draw could
  // produce breaks one of them. Read against the propagated bounds, which are
  // every value the comparators leave the group; the room held back for the
  // groups drawn against it is a precaution, and is given up where it leaves
  // nothing.
  const unreserved = applyComparatorBounds(
    plan.propagated.get(group) ?? variable,
    group,
    plan,
    resolved,
  );
  if (unreserved.crossed) return leaveBlank();
  const reserved = applyComparatorBounds(variable, group, plan, resolved);

  const pinned = pinnedKeys(group, plan, resolved, state.settled);

  const boundsOf = ({ constraints }: FoldedBounds): ConstrainedVariable => ({
    entry: variable.entry,
    constraints: withFallbackFloor(variable.entry, constraints),
  });

  type DrawResult =
    | { kind: 'value'; value: VariableValue }
    | { kind: 'undrawable' };

  const draw = (
    bounded: ConstrainedVariable,
    avoidReserved: boolean,
    avoidPinned: boolean,
  ): DrawResult | undefined => {
    // Values written onto an entity from outside the registry — a roster row's,
    // a prompt's `additionalAttributes` — are claimed without the sequence
    // advancing past them, so a slot can arrive at its first drawn entity with
    // a long run of its early positions already occupied. Walking those is not
    // a search going nowhere, it is the sequence catching up with what is
    // already in the network, so it is allowed alongside the redraw limit
    // rather than out of it. The allowance is the slot's claim count, which is
    // exactly what one pass of the sequence can meet: past it, every value the
    // sequence has to offer has been offered, and the space really is full.
    let skips = slots.reduce(
      (sum, slot) =>
        sum +
        (answersVariable(slot, state)
          ? ctx.uniqueRegistry.claimedCount(registry, slot, owner)
          : ctx.uniqueRegistry.heldCount(registry, slot, owner)),
      0,
    );

    for (let attempt = 0, charged = 0; charged < MAX_REDRAWS; attempt++) {
      // A redraw has to land somewhere else, so failed attempts walk the
      // distinct-value sequence; only the first draw is free to be random.
      const [sequence] = slots;
      const seq =
        sequence !== undefined
          ? ctx.uniqueRegistry.nextSeq(registry, sequence)
          : attempt > 0
            ? attempt
            : undefined;

      const value = ctx.valueGen.generateConstrained(bounded, index, {
        ...(seq !== undefined ? { distinctSeq: seq } : {}),
        realisticName: memberIds.some((id) => realisticNames.has(id)),
        ...(attempt === 0 ? { preferRealisticName: true } : {}),
      });
      // The generator draws inside the bounds that it is given, so a value
      // that breaks one of the members' own rules (a length outside two
      // lengths that cross, say) is one that no redraw mends.
      if (value === undefined || breaksOwnRule(value)) {
        return { kind: 'undrawable' };
      }
      const key = valueKey(value);
      const excluded =
        (avoidPinned && pinned.has(key)) || breaksCrossRule(value);
      const taken = isTaken(value);

      if (
        !excluded &&
        !taken &&
        !(unique && avoidReserved && isReserved(value))
      ) {
        return { kind: 'value', value };
      }

      // Only a position turned away by the registry alone is free. A value the
      // rules drawn alongside it forbid, or one held back for an entity still
      // to come, is the search the redraw limit is there to bound.
      if (taken && !excluded) {
        if (skips === 0) return undefined;
        skips -= 1;
        continue;
      }

      charged += 1;
    }

    return undefined;
  };

  // Room held back for the groups drawn against this one is a precaution, not a
  // bound the protocol declares. Where honouring it leaves nothing to draw, the
  // group's own propagated bounds are tried instead — a value inside those
  // still satisfies every rule this group carries, and the alternative is
  // leaving blank an answer for which a value was available all along. Only a
  // draw that has already failed reaches here, so nothing that succeeds is
  // drawn differently.
  const ranges = reserved.crossed ? [unreserved] : [reserved, unreserved];
  const attempt = (
    avoidReserved: boolean,
    avoidPinned: boolean,
  ): DrawResult | undefined => {
    for (const range of ranges) {
      const result = draw(boundsOf(range), avoidReserved, avoidPinned);
      if (result !== undefined) return result;
    }
    return undefined;
  };

  // Values reserved for roster rows still to be drawn are a precaution of the
  // same kind, and give way for the same reason: a row that is never drawn
  // holds nothing, so a value it reserved is better taken than left unused.
  // So is a value that another entity holds for an answer that it may give
  // later, which may never be asked, except to a provisional value
  // (`isTakenFor`), and the one value that the rules leave a counterpart
  // still to be drawn (`pinnedKeys`).
  const outcome =
    attempt(true, true) ??
    (unique ? attempt(false, true) : undefined) ??
    (pinned.size > 0 ? attempt(false, false) : undefined);

  if (outcome === undefined || outcome.kind === 'undrawable') {
    return leaveBlank();
  }

  return claim(outcome.value);
}
