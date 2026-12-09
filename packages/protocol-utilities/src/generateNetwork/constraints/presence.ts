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
 * What one stage writes on an entity, split by whether a form checks it.
 *
 * The interview checks a variable's rules only when a form that shows the
 * variable's field is submitted (`buildFieldValidationProps`, which only the
 * fields of a form and a quick-add field read), and then only against the
 * values that the form can read: its own answers, and the values that the
 * entity already has. So a stage asks a variable when a form shows its field:
 * `asked` when the form always shows it, and `askedWhenShown` when it is
 * inside a logic block, which shows it only when the block's condition is
 * met. A value that the stage writes without a form is `given`: a prompt's
 * `additionalAttributes`, a roster row, a bin, a layout or a highlight. A
 * given value is present, so the rules of the variables that a form asks with
 * it or after it compare against it, but its own rules are never checked.
 *
 * `givenAfterForm` are the values that the stage gives a new entity once its
 * form is submitted: a Name Generator's form does not read the values that its
 * prompt gives the new person, so its rules do not compare against them. They
 * are present from the next stage on.
 *
 * `asked` is `'remaining'` for a hand-built stage that declares no fields
 * and no values: it is read as asking every variable that it does not give.
 * `given` is `'all'` for a stage that may give every variable of the type
 * without a form: a roster.
 */
export type StageWrite = Readonly<{
  asked: ReadonlySet<string> | 'remaining';
  askedWhenShown: ReadonlySet<string>;
  given: ReadonlySet<string> | 'all';
  givenAfterForm?: ReadonlySet<string>;
}>;

/**
 * Which fields count as asked.
 *
 * With `whenShown`, every field that a form may show: those that it always
 * shows and those inside a logic block. These are the rules that the
 * interview may check on some route.
 *
 * Without it, only the fields that every route answers: a field that a form
 * always shows and whose variable is `required`. A participant may leave any
 * other field blank, and every rule but `required` passes a blank answer, so
 * these are the rules that the interview checks on every route. An answer
 * that a participant may leave blank, or that a logic block hides and so
 * clears, is not certain to be present from that stage on.
 */
type AskedFields = Readonly<{ whenShown: boolean }>;

const isRequired = (entity: EntityConstraints, id: string): boolean =>
  entity.get(id)?.constraints.required === true;

/** The variables that `step` gives, among those of `entity`. */
function givenBy(entity: EntityConstraints, step: StageWrite): string[] {
  return step.given === 'all'
    ? [...entity.keys()]
    : [...step.given].filter((id) => entity.has(id));
}

/**
 * The variables of `entity` that `step` asks (`asked`), those that have a
 * value when its form is submitted (`written`: the variables that it asks and
 * those that it gives), those that it gives once its form is submitted
 * (`after`), and those whose values it may leave blank or clear (`uncertain`).
 */
function readStep(
  entity: EntityConstraints,
  step: StageWrite,
  { whenShown }: AskedFields,
): {
  asked: string[];
  written: string[];
  after: string[];
  uncertain: string[];
} {
  const given = givenBy(entity, step);
  const fields =
    step.asked === 'remaining'
      ? [...entity.keys()].filter((id) => !given.includes(id))
      : [...step.asked].filter((id) => entity.has(id));
  const inBlocks = [...step.askedWhenShown].filter((id) => entity.has(id));
  const asked = whenShown
    ? [...fields, ...inBlocks]
    : fields.filter((id) => isRequired(entity, id));
  const uncertain = whenShown
    ? []
    : [...fields.filter((id) => !isRequired(entity, id)), ...inBlocks];
  const after = [...(step.givenAfterForm ?? [])].filter((id) => entity.has(id));
  return { asked, written: [...asked, ...given], after, uncertain };
}

/**
 * The variables of `entity` that some step of `lineages` asks: those whose
 * own rules the interview checks at some point (`AskedFields`).
 */
export function askedVariables(
  entity: EntityConstraints,
  lineages: readonly (readonly StageWrite[])[],
  fields: AskedFields,
): Set<string> {
  const asked = new Set<string>();
  for (const lineage of lineages) {
    for (const step of lineage) {
      for (const id of readStep(entity, step, fields).asked) asked.add(id);
    }
  }
  return asked;
}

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
   * The variables of `held` that the form cannot read, so that the rules of
   * the drawn variables do not compare against them now: the values that a
   * Name Generator's prompt gives the new person (`givenAfterForm`).
   */
  unseen?: ReadonlySet<string>;
  /**
   * What each later stage may ask on the entity, in interview order: one set
   * for each form (`writtenAfter`).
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
 * rule that the other variable declares. A value that the form cannot read
 * (`unseen`) is compared with nothing now.
 *
 * A variable that a later stage may write (`later`) and that has no value is
 * to come (`toCome`). The values drawn now should leave it a value, so the
 * draw keeps the rules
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
 * that has a value and that a later stage asks again keeps that value and
 * the rules that a later stage checks against the values drawn now: the
 * later form can keep its value.
 *
 * Returns `entity` itself when every variable is present and every rule is
 * checked, and the same map for the same presence, so the analysis that is
 * kept for each map (the generation order, the solvable components) is
 * reused.
 */
export function presentConstraints(
  entity: EntityConstraints,
  { drawn, held, checked, unseen, later = [] }: Presence,
): PresentRules {
  const askedLater = (id: string) => later.some((step) => step.has(id));

  const absent = new Set<string>();
  const toCome = new Set<string>();
  for (const id of entity.keys()) {
    if (drawn.has(id) || held.has(id)) continue;
    if (askedLater(id)) {
      toCome.add(id);
    } else {
      absent.add(id);
    }
  }

  /** Whether the interview checks the rule `rule` of `id` against `target`. */
  const isChecked = (id: string, rule: string, target: string): boolean => {
    if (absent.has(target)) return false;
    const askedNow = drawn.has(id) || checked.has(id);
    if (askedNow && unseen?.has(target) === true) {
      return later.some((step) => step.has(id) && !step.has(target));
    }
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
 * `presentConstraints` for some draw, read from what each stage writes.
 *
 * Each list of `lineages` is what the stages write on one set of entities,
 * in interview order: what the stage that creates them writes, then what each
 * later stage writes on them. A rule is checked when a stage asks the
 * variable that declares it while its target has a value, written by that
 * stage or an earlier one (`StageWrite`). Any other rule never applies: the
 * variable that declares it is never asked, or its target has no answer
 * whenever it is. So two variables that `sameAs` joins share rules only where
 * both are present on one entity and the form asks the one that declares the
 * rule.
 *
 * With `whenShown`, a field inside a logic block is read as asked and its
 * answer as present: the rules that the interview may check, which the draw
 * reads to keep a value that an entity is given out of the way of the values
 * that it draws (`uniqueSlotsHeldEqual`). Without it, only the fields that
 * every route answers (`AskedFields`): the rules that the interview checks on
 * every route, which feasibility reads, because a protocol is refused only
 * when no participant can complete the interview.
 */
export function checkedConstraints(
  entity: EntityConstraints,
  lineages: readonly (readonly StageWrite[])[],
  fields: AskedFields,
): EntityConstraints {
  const checked = new Set<string>();

  for (const lineage of lineages) {
    const present = new Set<string>();
    for (const step of lineage) {
      const { asked, written, after, uncertain } = readStep(
        entity,
        step,
        fields,
      );
      for (const id of uncertain) present.delete(id);
      for (const id of written) present.add(id);
      for (const id of asked) {
        const constraints = entity.get(id)?.constraints;
        for (const rule of CROSS_VARIABLE_RULES) {
          const target = constraints?.[rule];
          if (target !== undefined && present.has(target)) {
            checked.add(ruleKey(id, rule));
          }
        }
      }
      for (const id of after) present.add(id);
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
