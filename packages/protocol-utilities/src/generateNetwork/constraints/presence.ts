import { COMPARISON_RULES, type EntityConstraints } from './types.ts';

/** The rules whose value names another variable of the same entity. */
const CROSS_VARIABLE_RULES = [
  'sameAs',
  'differentFrom',
  ...COMPARISON_RULES,
] as const;

const isComparison = (rule: string): boolean =>
  (COMPARISON_RULES as readonly string[]).includes(rule);

/** Names one rule of one variable. */
const ruleKey = (id: string, rule: string): string =>
  JSON.stringify([id, rule]);

/**
 * The variables that one stage may write on an entity: the fields that its
 * form may show (inside a logic block or not) and the values that a prompt
 * gives, or every variable of the entity's type.
 */
export type StageWrite = ReadonlySet<string> | 'all';

/** Which of an entity's variables one draw reads, and how. */
type Presence = Readonly<{
  /** The variables being drawn. */
  drawn: ReadonlySet<string>;
  /** The variables that already have a value. */
  held: ReadonlySet<string>;
  /**
   * The variables of `held` whose own rules the interview checks with the
   * drawn ones.
   */
  checked: ReadonlySet<string>;
  /**
   * What each later stage may write on the entity, in interview order: one
   * set for each form or prompt (`writtenAfter`).
   */
  later?: readonly ReadonlySet<string>[];
}>;

/** The rules that one draw applies, and the variables it draws to come. */
export type PresentRules = Readonly<{
  constraints: EntityConstraints;
  /**
   * The variables that a later stage may write and that have no value that
   * the draw reads. The draw keeps the rules that they declare and that the
   * later stage checks against the values drawn now.
   */
  toCome: ReadonlySet<string>;
}>;

const restricted = new WeakMap<EntityConstraints, Map<string, PresentRules>>();

/**
 * The rules that one draw of an entity applies: the variables that are
 * present, and only the rules between them that the interview checks, now
 * or at a later stage against the values drawn now.
 *
 * A variable is present when it is being drawn or already has a value. Any
 * other variable is absent: a field that the form hides, one that the stage
 * does not ask, or an answer that was cleared. The interview's validators
 * pass a rule whose other variable has no answer, so an absent variable is
 * left out, with every rule that names it. It lends no `unique` rule, bounds,
 * length, pattern or options through a `sameAs` group either, because the
 * groups are formed from these constraints.
 *
 * The interview checks the rules of the fields that a form submits: those of
 * the variables that are drawn, and of those that are `checked`. A value that
 * the entity holds from an earlier stage keeps its own rules out of the draw:
 * a form that asks only one variable of a `sameAs` pair is not held to the
 * rule that the other variable declares.
 *
 * A variable that a later stage may write (`later`) and that has no value
 * that the draw reads is to come (`toCome`): either it has no value, or the
 * form does not check its rules and no rule of a drawn variable names it.
 * The values drawn now should leave it a value, so the draw keeps the rules
 * that a later stage checks against them (a preference that never costs an
 * answer: `drawEntityAttributes` draws without them where they leave an answer
 * drawn now blank):
 *
 * - a rule of a variable that a later stage asks, against a value that the
 *   same stage does not ask, which the participant cannot change then;
 * - a rule between two variables to come, which are drawn together;
 * - a comparison of a variable drawn now with a variable to come, where one
 *   later stage asks both: that stage compares the new answers with the
 *   values drawn now that the entity keeps, through the same chain.
 *
 * A variable to come keeps its `unique` rule, bounds and options, and the
 * draw gives it a value with the variables that a kept rule ties it to
 * (`generateEntityAttributes`). Any other rule that names a variable to come
 * is not kept: it is checked neither now, while that variable has no answer,
 * nor later, when the stage that asks it asks the other variable as well, so
 * the participant can change that answer, or the form clears it. A variable
 * that a later stage asks again, whose value the draw reads, keeps that value
 * and the rules that a later stage checks against the values drawn now: the
 * later form can keep its value.
 *
 * Returns `entity` itself when every variable is present and every rule is
 * checked, and the same map for the same presence, so the analysis that is
 * kept for each map (the generation order, the solvable components) is
 * reused.
 */
export function presentConstraints(
  entity: EntityConstraints,
  { drawn, held, checked, later = [] }: Presence,
): PresentRules {
  const read = new Set<string>();
  for (const id of drawn) {
    for (const rule of CROSS_VARIABLE_RULES) {
      const target = entity.get(id)?.constraints[rule];
      if (target !== undefined) read.add(target);
    }
  }
  const askedLater = (id: string) => later.some((step) => step.has(id));

  const absent = new Set<string>();
  const toCome = new Set<string>();
  for (const id of entity.keys()) {
    if (drawn.has(id)) continue;
    if (held.has(id)) {
      const reads = checked.has(id) || read.has(id);
      if (!reads && askedLater(id)) toCome.add(id);
    } else if (askedLater(id)) {
      toCome.add(id);
    } else {
      absent.add(id);
    }
  }

  /** Whether the interview checks the rule `rule` of `id` against `target`. */
  const isChecked = (id: string, rule: string, target: string): boolean => {
    if (absent.has(target)) return false;
    if (drawn.has(id)) {
      return (
        !toCome.has(target) ||
        (isComparison(rule) &&
          later.some((step) => step.has(id) && step.has(target)))
      );
    }
    if (checked.has(id)) return !toCome.has(target);
    if (toCome.has(target)) return toCome.has(id);
    return later.some((step) => step.has(id) && !step.has(target));
  };

  const dropped: string[] = [];
  const present: EntityConstraints = new Map();
  for (const [id, variable] of entity) {
    if (absent.has(id)) continue;
    const constraints = { ...variable.constraints };
    for (const rule of CROSS_VARIABLE_RULES) {
      const target = constraints[rule];
      if (target === undefined || isChecked(id, rule, target)) continue;
      delete constraints[rule];
      dropped.push(ruleKey(id, rule));
    }
    present.set(id, { entry: variable.entry, constraints });
  }
  if (absent.size === 0 && dropped.length === 0) {
    return { constraints: entity, toCome };
  }

  const key = JSON.stringify([[...absent], dropped, [...toCome]]);
  const known = restricted.get(entity) ?? new Map<string, PresentRules>();
  restricted.set(entity, known);
  const cached = known.get(key);
  if (cached !== undefined) return cached;
  const rules = { constraints: present, toCome };
  known.set(key, rules);
  return rules;
}

/**
 * `seeds` and every variable of `within` that a rule of `entity` ties to one
 * of them, in either direction and through the variables it adds.
 */
export function tiedVariables(
  entity: EntityConstraints,
  seeds: ReadonlySet<string>,
  within: ReadonlySet<string>,
): Set<string> {
  const partners = new Map<string, string[]>();
  const link = (from: string, to: string) => {
    partners.set(from, [...(partners.get(from) ?? []), to]);
  };
  for (const [id, variable] of entity) {
    for (const rule of CROSS_VARIABLE_RULES) {
      const target = variable.constraints[rule];
      if (target === undefined || !entity.has(target)) continue;
      link(id, target);
      link(target, id);
    }
  }

  const tied = new Set(seeds);
  const pending = [...seeds];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    for (const partner of partners.get(id) ?? []) {
      if (tied.has(partner) || !within.has(partner)) continue;
      tied.add(partner);
      pending.push(partner);
    }
  }
  return tied;
}

/**
 * The rules of `entity` that the interview checks at some point: those of
 * `presentConstraints` for some draw, read from what each stage may write.
 *
 * Each list of `lineages` is what the stages write on one set of entities,
 * in interview order: what the stage that creates them writes, then what each
 * later stage may write on them. A rule is checked when a stage writes the
 * variable that declares it while its target has a value, written by that
 * stage or an earlier one. Any other rule never applies: its target has no
 * answer whenever it is checked. So two variables that `sameAs` joins share
 * rules only where both are present on one entity.
 *
 * Read by feasibility and by the values that an entity is given rather than
 * drawn (`uniqueSlotsHeldEqual`), so both read the same groups.
 */
export function checkedConstraints(
  entity: EntityConstraints,
  lineages: readonly (readonly StageWrite[])[],
): EntityConstraints {
  const checked = new Set<string>();

  for (const lineage of lineages) {
    const present = new Set<string>();
    for (const step of lineage) {
      const written =
        step === 'all'
          ? [...entity.keys()]
          : [...step].filter((id) => entity.has(id));
      for (const id of written) present.add(id);
      for (const id of written) {
        const constraints = entity.get(id)?.constraints;
        for (const rule of CROSS_VARIABLE_RULES) {
          const target = constraints?.[rule];
          if (target !== undefined && present.has(target)) {
            checked.add(ruleKey(id, rule));
          }
        }
      }
    }
  }

  let changed = false;
  const reduced: EntityConstraints = new Map();
  for (const [id, variable] of entity) {
    const constraints = { ...variable.constraints };
    for (const rule of CROSS_VARIABLE_RULES) {
      if (constraints[rule] === undefined) continue;
      if (checked.has(ruleKey(id, rule))) continue;
      delete constraints[rule];
      changed = true;
    }
    reduced.set(id, { entry: variable.entry, constraints });
  }
  return changed ? reduced : entity;
}
