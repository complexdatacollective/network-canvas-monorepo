import { env } from 'node:process';

import { describe, expect, it } from 'vitest';

import type { Stage } from '@codaco/protocol-validation';
import { validateNetworkAgainstEndpointRules } from '@codaco/protocol-validation/edge-type-rules';
import {
  NcNetworkSchema,
  entityAttributesProperty,
  type VariableValue,
} from '@codaco/shared-consts';

import { generateNetwork } from '../generateNetwork.ts';
import { resolveGenerationConfig } from '../generateNetwork/config.ts';
import { describeValue } from '../generateNetwork/constraints/describeValue.ts';
import { analyseFeasibility } from '../generateNetwork/constraints/feasibility.ts';
import { delegatedValidationContradictions } from '../generateNetwork/constraints/validationContradictions.ts';
import { ENGLISH_FORMS } from './englishForms.ts';

/**
 * Randomised acceptance corpus for the finite-domain solver.
 *
 * Every shape is built so its constraint components fall below the solver's
 * tractability limits, which is the regime where two properties must hold
 * exactly:
 *
 * 1. `analyseFeasibility`'s verdict equals brute-force satisfiability — the
 *    oracle here enumerates the full cartesian space with its own local
 *    domain construction and rule semantics, sharing no code with the solver.
 * 2. Every accepted shape generates on every seed, with every emitted value
 *    satisfying every rule.
 *
 * Every shape carries an edge type as well as a node type: a name generator of
 * a fixed size, a DyadCensus over its people, sometimes a TieStrengthCensus
 * answering the same edge type again, and an Alter Edge Form that asks every
 * edge variable, so that the interview checks their rules (a census answer is
 * given without a form, and no rule of it is checked). Some shapes add a
 * second node type, places, which the pairing stages take alongside the
 * people, and give the edge type endpoint rules that decide which of those
 * pairs it may join. Some make the edge type directed, so the censuses ask
 * about each ordered pair on its own. The edge type's
 * variables come from the same rule grammar the node families use, plus at
 * most one `unique` variable — which is what puts the entity COUNT inside the
 * oracle's reach. Without a `unique` rule nothing measures a variable's value
 * space against how many entities the run builds, so a census pair count could
 * be narrowed unsoundly and every assertion here would still pass.
 *
 * Nothing here fixes a value: no prompt carries `additionalAttributes` and no
 * roster is supplied, so the interaction between a fixed value and a `unique`
 * slot is out of this corpus' reach by construction rather than by oversight.
 * An edge could not reach it in any case — `analyseFeasibility` gives every
 * edge scope no fixed values at all, because nothing writes onto an edge that
 * the draw did not choose.
 *
 * Scale is environment-driven so CI stays fast while the same file provides
 * the full evidence run: CORPUS_SHAPES (total shapes), CORPUS_SEEDS (seeds
 * per accepted shape), CORPUS_SHARD ("i/n" to split a large run across
 * processes), CORPUS_REPORT=1 to print the distribution summary.
 */
const TODAY = '2026-07-27';

/**
 * A per-pair probability every pair clears, so the worst-case pair count the
 * analysis reasons about is also the count the run really builds — which is
 * what lets the generation half assert an exact edge count rather than a
 * bound. `createEdgesForPairs` draws `randomFloat(0, 1)`, whose faker stream
 * is half-open at the top, so `< 1` holds for every pair.
 */
const ALWAYS_PAIRED = { min: 1, max: 1 };

/**
 * A malformed scale variable must fail loudly: `Number('abc')` is NaN, and a
 * NaN bound would run zero shapes and report the empty corpus as a pass.
 */
function positiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Expected a positive integer, received "${raw}"`);
  }
  return parsed;
}

const SHAPES = positiveInt(env.CORPUS_SHAPES, 600);
const SEEDS = positiveInt(env.CORPUS_SEEDS, 8);
const SHARD = env.CORPUS_SHARD ?? '0/1';
const REPORT = env.CORPUS_REPORT === '1';

const [shardIndex = 0, shardCount = 1] = SHARD.split('/').map(Number);
if (
  !Number.isInteger(shardIndex) ||
  !Number.isInteger(shardCount) ||
  shardCount <= 0 ||
  shardIndex < 0 ||
  shardIndex >= shardCount
) {
  throw new Error(`Invalid CORPUS_SHARD "${SHARD}", expected "i/n"`);
}

const config = resolveGenerationConfig({
  today: TODAY,
  censusEdgeProbability: ALWAYS_PAIRED,
});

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

type RuleKind =
  | 'greaterThanVariable'
  | 'lessThanVariable'
  | 'greaterThanOrEqualToVariable'
  | 'lessThanOrEqualToVariable'
  | 'differentFrom'
  | 'sameAs';

type CorpusRule = { kind: RuleKind; target: string };

type CorpusVariable = {
  id: string;
  type: 'number' | 'scalar' | 'datetime' | 'ordinal' | 'boolean';
  minValue?: number;
  maxValue?: number;
  dateMin?: string;
  dateMax?: string;
  options?: number[];
  rules: CorpusRule[];
  /** Declared `unique: true`. Only ever set on an isolated edge variable. */
  unique?: true;
};

type CorpusShape = {
  index: number;
  family: 'chain' | 'pinned' | 'sameAs' | 'scalarPair' | 'mixed';
  variables: CorpusVariable[];
  /** The name generator's fixed node count, which decides the pair count. */
  nodeCount: number;
  /** How many prompts of the census name the edge type, each reusing the last's edges. */
  censusPrompts: number;
  /**
   * Who joins the people: the censuses, or a Sociogram connect prompt whose
   * edge type is directed, which joins each ordered pair and so builds both
   * edges of a reciprocal pair.
   */
  pairing: 'census' | 'directedSociogram';
  /**
   * Whether the edge type is directed. Always for the Sociogram; for the
   * censuses, which then ask about each ordered pair on its own, sometimes.
   */
  directed: boolean;
  edgeVariables: CorpusVariable[];
  /** The edge variable declared `unique`, where the shape has one. */
  uniqueEdgeId?: string;
  /**
   * How many places a second name generator adds. Places carry no variables;
   * with any at all, the pairing stages take people and places together.
   */
  placeCount: number;
  /**
   * The edge type's endpoint rules, where the shape has places: none, so any
   * two nodes may be joined; people to places only; or people to people and
   * people to places.
   */
  endpoints: 'any' | 'personToPlace' | 'personToPersonOrPlace';
  /**
   * The edge variable a following TieStrengthCensus rewrites over the edges the
   * DyadCensus left, where the shape has one.
   */
  tieStrengthEdgeId?: string;
};

const COMPARATORS: RuleKind[] = [
  'greaterThanVariable',
  'lessThanVariable',
  'greaterThanOrEqualToVariable',
  'lessThanOrEqualToVariable',
];

// Test-local date arithmetic, deliberately not shared with dateWindow.ts.
const MS_PER_DAY = 86_400_000;
function dayNumber(ymd: string): number {
  const [year = 0, month = 1, day = 1] = ymd.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}
function ymdOf(day: number): string {
  const date = new Date(day * MS_PER_DAY);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

type Rand = {
  next: () => number;
  int: (lo: number, hi: number) => number;
  pick: <T>(items: readonly T[]) => T;
};

function randFor(seed: number): Rand {
  const next = mulberry32(seed);
  const int = (lo: number, hi: number): number =>
    lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(next() * items.length)]!;
  return { next, int, pick };
}

function numberVariable(id: string, rand: Rand): CorpusVariable {
  const minValue = rand.int(0, 5);
  return {
    id,
    type: 'number',
    minValue,
    maxValue: minValue + rand.int(0, 5),
    rules: [],
  };
}

function datetimeVariable(id: string, rand: Rand): CorpusVariable {
  const start = dayNumber('2024-03-01') + rand.int(0, 12);
  return {
    id,
    type: 'datetime',
    dateMin: ymdOf(start),
    dateMax: ymdOf(start + rand.int(0, 6)),
    rules: [],
  };
}

function ordinalVariable(id: string, rand: Rand): CorpusVariable {
  const count = rand.int(1, 5);
  return {
    id,
    type: 'ordinal',
    options: Array.from({ length: count }, (_value, at) => at + 1),
    rules: [],
  };
}

function variableOf(
  id: string,
  type: CorpusVariable['type'],
  rand: Rand,
): CorpusVariable {
  if (type === 'number') return numberVariable(id, rand);
  if (type === 'datetime') return datetimeVariable(id, rand);
  if (type === 'ordinal') return ordinalVariable(id, rand);
  return { id, type, rules: [] };
}

/** One family's variables, before the shape's edge half is drawn around them. */
type NodeFamily = Pick<CorpusShape, 'family' | 'variables'>;

function chainShape(rand: Rand): NodeFamily {
  const edgeCount = rand.int(3, 5);
  const kind = rand.pick(['number', 'datetime'] as const);
  const variables: CorpusVariable[] = [];

  for (let i = 0; i <= edgeCount; i++) {
    const id = `v${i}`;
    if (kind === 'datetime') {
      variables.push(datetimeVariable(id, rand));
    } else {
      variables.push(numberVariable(id, rand));
    }
  }

  for (let i = 1; i <= edgeCount; i++) {
    const strict = rand.next() < 0.5;
    const declaresUpper = rand.next() < 0.5;
    variables[i]!.rules.push({
      kind: declaresUpper
        ? strict
          ? 'greaterThanVariable'
          : 'greaterThanOrEqualToVariable'
        : strict
          ? 'lessThanVariable'
          : 'lessThanOrEqualToVariable',
      target: `v${i - 1}`,
    });
  }

  return { family: 'chain', variables };
}

function pinnedShape(rand: Rand): NodeFamily {
  const count = rand.int(2, 3);
  const variables: CorpusVariable[] = [];
  for (let i = 0; i < count; i++) {
    const minValue = rand.int(2, 5);
    variables.push({
      id: `v${i}`,
      type: 'number',
      minValue,
      maxValue: minValue + rand.int(0, 2),
      rules: [],
    });
  }

  variables[0]!.rules.push({ kind: 'differentFrom', target: 'v1' });
  for (let i = 1; i < count; i++) {
    variables[i]!.rules.push({
      kind: rand.pick(COMPARATORS),
      target: rand.pick(variables.filter((variable) => variable.id !== `v${i}`))
        .id,
    });
  }

  return { family: 'pinned', variables };
}

function sameAsShape(rand: Rand): NodeFamily {
  const type = rand.pick(['number', 'ordinal', 'boolean', 'datetime'] as const);
  const first = variableOf('v0', type, rand);
  const second = variableOf('v1', type, rand);
  if (type === 'ordinal') second.options = [...(first.options ?? [])];
  second.rules.push({ kind: 'sameAs', target: 'v0' });

  const variables = [first, second];
  if (rand.next() < 0.7) {
    const third = variableOf(
      'v2',
      type === 'boolean' || type === 'ordinal' ? type : 'number',
      rand,
    );
    const comparable = third.type === 'number' && type === 'number';
    third.rules.push(
      comparable && rand.next() < 0.5
        ? { kind: rand.pick(COMPARATORS), target: rand.pick(['v0', 'v1']) }
        : { kind: 'differentFrom', target: rand.pick(['v0', 'v1']) },
    );
    variables.push(third);
  }

  return { family: 'sameAs', variables };
}

/**
 * Two scalars ordered against each other, sometimes with a third variable
 * excluded from one of them. Kept as its own small family because a scalar's
 * 101-value grid multiplies fast: two grids and one more small variable is
 * the widest shape that stays inside the tractability limits.
 */
function scalarPairShape(rand: Rand): NodeFamily {
  const first: CorpusVariable = { id: 'v0', type: 'scalar', rules: [] };
  const second: CorpusVariable = {
    id: 'v1',
    type: 'scalar',
    rules: [{ kind: rand.pick(COMPARATORS), target: 'v0' }],
  };

  const variables = [first, second];
  if (rand.next() < 0.5) {
    const third = numberVariable('v2', rand);
    third.rules.push({
      kind: 'differentFrom',
      target: rand.pick(['v0', 'v1']),
    });
    variables.push(third);
  }

  return { family: 'scalarPair', variables };
}

/**
 * A run of variables of mixed types, none of them yet carrying a rule. Shared
 * by the node `mixed` family and the edge type, so the edge half is drawn from
 * the same grammar rather than from a second, quietly diverging one.
 */
function mixedVariables(
  prefix: string,
  count: number,
  rand: Rand,
): CorpusVariable[] {
  let scalarUsed = false;
  const variables: CorpusVariable[] = [];
  for (let i = 0; i < count; i++) {
    const candidates: CorpusVariable['type'][] = [
      'number',
      'number',
      'datetime',
      'ordinal',
      'boolean',
      ...(scalarUsed ? [] : (['scalar'] as const)),
    ];
    const type = rand.pick(candidates);
    if (type === 'scalar') scalarUsed = true;
    variables.push(variableOf(`${prefix}${i}`, type, rand));
  }
  return variables;
}

/** Wires each variable to one or two rules against the ones declared before it. */
function wireMixedRules(variables: CorpusVariable[], rand: Rand): void {
  const count = variables.length;
  for (let i = 1; i < count; i++) {
    const variable = variables[i]!;
    const ruleCount = rand.next() < 0.85 ? rand.int(1, 2) : 0;
    for (let r = 0; r < ruleCount; r++) {
      const target = variables[rand.int(0, i - 1)]!;
      // Comparators stay within one type. A number ordered against a scalar
      // is compared with a value on the scalar's own grid of hundredths,
      // which the oracle's coarser grid for numbers (`oracleDomain`) cannot
      // model; that residual family has its own pinned regression test
      // instead.
      const comparable =
        variable.type === target.type &&
        (variable.type === 'number' ||
          variable.type === 'scalar' ||
          variable.type === 'datetime');
      const kinds: RuleKind[] = [];
      if (comparable) kinds.push(...COMPARATORS);
      if (variable.type !== 'scalar') kinds.push('differentFrom');
      if (variable.type !== 'scalar' && variable.type === target.type) {
        kinds.push('sameAs');
      }
      if (kinds.length === 0) continue;

      const kind = rand.pick(kinds);
      if (variable.rules.some((rule) => rule.kind === kind)) continue;
      if (kind === 'sameAs' && variable.type === 'ordinal') {
        variable.options = [...(target.options ?? [])];
      }
      variable.rules.push({ kind, target: target.id });
    }
  }
}

function mixedShape(rand: Rand): NodeFamily {
  const variables = mixedVariables('v', rand.int(2, 4), rand);
  wireMixedRules(variables, rand);
  return { family: 'mixed', variables };
}

/**
 * The variables of the shape's edge type: the same mixed grammar the node
 * `mixed` family uses, and at most one `unique` variable declared after it.
 *
 * The `unique` variable is deliberately isolated — it carries no rule of its
 * own, and nothing references it, because it is appended after the rules are
 * wired and every rule points backwards. So the values a run can reach for it
 * are exactly its own domain, whatever the rest of the type says, and
 * {@link oracleUniqueValues} can count them without a search. That keeps this
 * half of the oracle a statement about how many EDGES the run builds, which is
 * the thing nothing else here measures; how narrow propagation leaves a value
 * space is what the node families already cover.
 *
 * Scalars are left out of the `unique` draw: the schema does not permit
 * `unique` on the type, and its 101-point grid is wider than any pair count
 * this corpus reaches, so it could never separate a sound count from an
 * unsound one.
 */
function edgeVariablesFor(
  rand: Rand,
): Pick<CorpusShape, 'edgeVariables' | 'uniqueEdgeId' | 'tieStrengthEdgeId'> {
  const edgeVariables = mixedVariables('e', rand.int(1, 3), rand);
  wireMixedRules(edgeVariables, rand);

  let uniqueEdgeId: string | undefined;
  if (rand.next() < 0.6) {
    const unique = variableOf(
      'u',
      rand.pick(['boolean', 'ordinal', 'number', 'datetime'] as const),
      rand,
    );
    unique.unique = true;
    edgeVariables.push(unique);
    uniqueEdgeId = unique.id;
  }

  // A TieStrengthCensus rewrites one variable over the edges the DyadCensus
  // left, which is a partial regeneration around values the edge already holds.
  // Never the `unique` one: allocating a shared slot across a redraw of every
  // edge at once is its own question, and pinning it here would make this
  // family's verdict depend on it.
  const rewritable = edgeVariables.filter((variable) => !variable.unique);
  const tieStrengthEdgeId =
    rewritable.length > 0 && rand.next() < 0.5
      ? rand.pick(rewritable).id
      : undefined;

  return {
    edgeVariables,
    ...(uniqueEdgeId !== undefined ? { uniqueEdgeId } : {}),
    ...(tieStrengthEdgeId !== undefined ? { tieStrengthEdgeId } : {}),
  };
}

function generateShape(index: number): CorpusShape {
  const rand = randFor((index + 1) * 0x9e3779b1);
  const family = rand.next();
  // Drawn before the edge half, so a change to the edge grammar leaves every
  // node family's shapes exactly as they were.
  const nodes =
    family < 0.25
      ? chainShape(rand)
      : family < 0.45
        ? pinnedShape(rand)
        : family < 0.6
          ? sameAsShape(rand)
          : family < 0.7
            ? scalarPairShape(rand)
            : mixedShape(rand);

  // Two, three or four people, so the census reaches one, three or six pairs.
  // Weighted towards the small end: the pair count is what a `unique` edge
  // variable is measured against, and six pairs is already past the widest
  // domain the draw below offers.
  const nodeCount = rand.next() < 0.4 ? 2 : rand.next() < 0.7 ? 3 : 4;

  const censusPrompts = rand.next() < 0.5 ? 2 : 1;
  const { tieStrengthEdgeId, ...edges } = edgeVariablesFor(rand);
  // Drawn last, so every shape drawn before directed pairing existed keeps
  // its variables. A TieStrengthCensus answers a census's pairs, so a
  // Sociogram shape has none.
  const pairing = rand.next() < 0.25 ? 'directedSociogram' : 'census';
  // Drawn after the pairing, for the same reason.
  const placeCount = rand.next() < 0.5 ? 0 : rand.int(1, 2);
  const endpoints =
    placeCount === 0
      ? 'any'
      : rand.pick(['any', 'personToPlace', 'personToPersonOrPlace'] as const);
  // Drawn after the endpoints, for the same reason.
  const directedCensus = rand.next() < 0.3;
  const directed = pairing === 'directedSociogram' || directedCensus;

  return {
    index,
    ...nodes,
    nodeCount,
    // A second prompt naming the same edge type reuses every edge the first
    // one left, so it must add nothing to the count.
    censusPrompts,
    pairing,
    directed,
    placeCount,
    endpoints,
    ...edges,
    ...(pairing === 'census' && tieStrengthEdgeId !== undefined
      ? { tieStrengthEdgeId }
      : {}),
  };
}

/**
 * The values the oracle searches for one variable. For every type but a
 * number they are the values the generator can reach.
 *
 * A number is answered with any value between its bounds, whole or not, and
 * the generator draws it on a grid of hundredths. Searching that grid would
 * cost far too much, and a coarser grid is exact: the rules compare numbers
 * only with each other and with whole bounds, so only the order of the values
 * matters. Between two whole numbers a satisfying assignment of `numbers`
 * number variables uses at most `numbers` distinct values, which can be moved,
 * in order, to the multiples of 1 / (`numbers` + 1) between them without
 * changing what any rule says. Both that grid and the generator's (up to 99
 * values between two whole numbers) therefore have an answer exactly when the
 * real numbers do.
 */
function oracleDomain(
  variable: CorpusVariable,
  numbers: number,
): VariableValue[] {
  switch (variable.type) {
    case 'number': {
      const steps = numbers + 1;
      const from = (variable.minValue ?? 0) * steps;
      const to = (variable.maxValue ?? 0) * steps;
      const values: number[] = [];
      for (let at = from; at <= to; at++) values.push(at / steps);
      return values;
    }
    case 'scalar':
      return Array.from({ length: 101 }, (_value, at) =>
        Number((at / 100).toFixed(2)),
      );
    case 'datetime': {
      const from = dayNumber(variable.dateMin ?? TODAY);
      const to = dayNumber(variable.dateMax ?? TODAY);
      const values: string[] = [];
      for (let day = from; day <= to; day++) values.push(ymdOf(day));
      return values;
    }
    case 'ordinal':
      return [...(variable.options ?? [])];
    case 'boolean':
      return [false, true];
    default: {
      const unhandled: never = variable.type;
      throw new Error('Unhandled corpus variable type', { cause: unhandled });
    }
  }
}

function oracleKey(value: VariableValue): string {
  return JSON.stringify(value ?? null);
}

/**
 * Whether one assignment satisfies every rule the shape declares. Shared by
 * the oracle's enumeration and the check on generated output, because both
 * need the same ground-truth rule semantics; the *search* is what stays
 * independent of the solver.
 */
function satisfiesRules(
  variables: readonly CorpusVariable[],
  valueOf: (id: string) => VariableValue,
): boolean {
  for (const variable of variables) {
    const own = valueOf(variable.id);
    for (const rule of variable.rules) {
      const other = valueOf(rule.target);
      if (rule.kind === 'sameAs') {
        if (oracleKey(own) !== oracleKey(other)) return false;
        continue;
      }
      if (rule.kind === 'differentFrom') {
        if (oracleKey(own) === oracleKey(other)) return false;
        continue;
      }
      const ownComparable =
        variable.type === 'datetime' ? describeValue(own) : Number(own);
      const otherComparable =
        variable.type === 'datetime' ? describeValue(other) : Number(other);
      switch (rule.kind) {
        case 'greaterThanVariable':
          if (!(ownComparable > otherComparable)) return false;
          break;
        case 'lessThanVariable':
          if (!(ownComparable < otherComparable)) return false;
          break;
        case 'greaterThanOrEqualToVariable':
          if (!(ownComparable >= otherComparable)) return false;
          break;
        case 'lessThanOrEqualToVariable':
          if (!(ownComparable <= otherComparable)) return false;
          break;
      }
    }
  }
  return true;
}

/**
 * Exhaustive search for any satisfying assignment. Variables are given values
 * in declaration order, and a partial assignment is abandoned as soon as a
 * rule between two variables that already have values fails: every rule
 * points back at a variable declared before it, so this skips only
 * assignments that cannot satisfy the rules.
 */
function oracleSatisfiable(
  variables: readonly CorpusVariable[],
  label: string,
): boolean {
  const numbers = variables.filter(
    (variable) => variable.type === 'number',
  ).length;
  const domains = variables.map((variable) => oracleDomain(variable, numbers));
  if (domains.some((domain) => domain.length === 0)) return false;

  const assignment = new Map<string, VariableValue>();
  const valueOf = (id: string): VariableValue => {
    const value = assignment.get(id);
    if (value === undefined) {
      throw new Error(`Oracle read unassigned variable ${id}`);
    }
    return value;
  };

  // The shape families are written to keep this search small. A future
  // family that widens past this budget should fail loudly here, not stretch
  // the run towards its timeout.
  let visited = 0;
  const search = (depth: number): boolean => {
    if (depth === variables.length) return true;
    visited += 1;
    if (visited > 5_000_000) {
      throw new Error(
        `${label} needs more than 5000000 partial assignments; keep corpus families below the solver's tractability limits`,
      );
    }
    const variable = variables[depth]!;
    const assigned = variables.slice(0, depth + 1);
    const ruled = assigned.filter((each) =>
      each.rules.every(
        (rule) => assignment.has(rule.target) || rule.target === variable.id,
      ),
    );
    for (const value of domains[depth]!) {
      assignment.set(variable.id, value);
      if (satisfiesRules(ruled, valueOf) && search(depth + 1)) return true;
    }
    assignment.delete(variable.id);
    return false;
  };

  return search(0);
}

/**
 * The unordered pairs a census walks over `count` people, which is the number
 * of edges of one type the whole run can hold.
 *
 * Every part of that sentence is a committed behaviour rather than a reading of
 * the analysis:
 *
 * - The population is the name generator's own count: each shape's stage
 *   declares `minNodes` and `maxNodes` equal to it ({@link stagesFor}).
 * - One edge per unordered pair, however many prompts and stages ask about it,
 *   because `createEdgesForPairs` looks the pair up before drawing —
 *   entityCounts.test.ts, "creates one edge per pair, whichever prompt reached
 *   it first", and edgeReuse.test.ts, "leaves one edge per pair when
 *   two census stages share an edge type". A TieStrengthCensus meeting an edge
 *   it did not create writes onto it rather than adding one — edgeReuse.test.ts,
 *   "writes its edge variable onto the reused edge instead of drawing another".
 *
 * The corpus pins `censusEdgeProbability` to 1, so this bound is also the exact
 * count: nothing here has to reason about the pairs a lower probability leaves
 * unjoined.
 */
function pairCount(nodeCount: number): number {
  return (nodeCount * (nodeCount - 1)) / 2;
}

/**
 * The edges a shape's run holds: one per unordered pair for an undirected edge
 * type, and one per ordered pair for a directed one, because each direction of
 * a pair is its own edge. A census asks about each ordered pair of a directed
 * type on its own, and the Sociogram's automatic layout places everyone, so
 * its connect prompt reaches every ordered pair. Only the pairs the endpoint rules
 * allow count: a rule from people to places allows one direction of a directed
 * pair, and either order of an undirected one.
 */
function runEdgeCount(shape: CorpusShape): number {
  const { directed } = shape;
  const people = shape.nodeCount;
  const places = shape.placeCount;
  const between = (count: number) =>
    directed ? count * (count - 1) : pairCount(count);
  if (shape.endpoints === 'any') return between(people + places);
  const personToPlace = people * places;
  return shape.endpoints === 'personToPlace'
    ? personToPlace
    : between(people) + personToPlace;
}

/**
 * How many values the edge type's `unique` variable has, or `Infinity` where
 * the type has no `unique` variable.
 *
 * A `unique` rule is the only thing that makes an entity count matter, and it
 * does so by pigeonhole alone: every edge that a census creates is asked the
 * variable by the later edge form, so no two of them may hold one value. No
 * stage requires an edge, since a participant may answer "no" for every pair,
 * so a value space smaller than the pairs never makes a shape unsatisfiable:
 * the generator creates no more edges than the values allow
 * (entityCounts.test.ts, "creates no more edges than a value space too small
 * for the pairs allows").
 *
 * The reachable values are the variable's own domain because
 * {@link edgeVariablesFor} declares it isolated; see the note there.
 */
function oracleUniqueValues(shape: CorpusShape): number {
  const unique = shape.edgeVariables.find(
    (variable) => variable.id === shape.uniqueEdgeId,
  );
  if (unique === undefined) return Infinity;
  // Every hundredth between a number's bounds is a value the generator can
  // draw, as the interview accepts it.
  return unique.type === 'number'
    ? ((unique.maxValue ?? 0) - (unique.minValue ?? 0)) * 100 + 1
    : oracleDomain(unique, 0).length;
}

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

function codebookVariables(
  declared: readonly CorpusVariable[],
): Record<string, unknown> {
  const variables: Record<string, unknown> = {};

  for (const variable of declared) {
    // Every answer is required, as the brute-force oracle reads the rules:
    // the interview skips a blank answer in a comparison, so an optional
    // answer could always be left blank.
    const validation: Record<string, unknown> = { required: true };
    for (const rule of variable.rules) validation[rule.kind] = rule.target;
    if (variable.unique) validation.unique = true;

    if (variable.type === 'number') {
      validation.minValue = variable.minValue;
      validation.maxValue = variable.maxValue;
      variables[variable.id] = {
        name: variable.id.toUpperCase(),
        type: 'number',
        validation,
      };
    } else if (variable.type === 'scalar') {
      variables[variable.id] = {
        name: variable.id.toUpperCase(),
        type: 'scalar',
        component: 'VisualAnalogScale',
        validation,
      };
    } else if (variable.type === 'datetime') {
      variables[variable.id] = {
        name: variable.id.toUpperCase(),
        type: 'datetime',
        component: 'DatePicker',
        parameters: {
          type: 'full',
          min: variable.dateMin,
          max: variable.dateMax,
        },
        validation,
      };
    } else if (variable.type === 'ordinal') {
      variables[variable.id] = {
        name: variable.id.toUpperCase(),
        type: 'ordinal',
        options: (variable.options ?? []).map((option) => ({
          label: `Option ${option}`,
          value: option,
        })),
        validation,
      };
    } else {
      variables[variable.id] = {
        name: variable.id.toUpperCase(),
        type: 'boolean',
        validation,
      };
    }
  }

  return variables;
}

const ENDPOINT_RULES = {
  any: [],
  personToPlace: [{ sourceType: 'person', targetType: 'place' }],
  personToPersonOrPlace: [
    { sourceType: 'person', targetType: 'person' },
    { sourceType: 'person', targetType: 'place' },
  ],
} satisfies Record<
  CorpusShape['endpoints'],
  { sourceType: string; targetType: string }[]
>;

function codebookFor(shape: CorpusShape): Codebook {
  const endpointRules = ENDPOINT_RULES[shape.endpoints];
  return {
    node: {
      person: {
        color: 'node-color-seq-1',
        variables: codebookVariables(shape.variables),
      },
      ...(shape.placeCount > 0
        ? { place: { color: 'node-color-seq-2', variables: {} } }
        : {}),
    },
    edge: {
      link: {
        name: 'Link',
        color: 'edge-color-seq-1',
        variables: codebookVariables(shape.edgeVariables),
        ...(shape.directed ? { directed: true } : {}),
        ...(endpointRules.length > 0 ? { endpointRules } : {}),
      },
    },
  } as unknown as Codebook;
}

/** The node types the pairing stages take: people, and places where there are any. */
function pairedTypes(shape: CorpusShape): string[] {
  return shape.placeCount > 0 ? ['person', 'place'] : ['person'];
}

/**
 * The shape's stages, in the order `generateNetwork` runs them: a name
 * generator of a fixed size, a DyadCensus pairing everyone it built,
 * sometimes a TieStrengthCensus answering the same edge type over the very
 * edges the census left, and an Alter Edge Form asking every edge variable on
 * those edges; or, for a directed shape, a Sociogram that connects everyone
 * instead of the censuses, and the same Alter Edge Form.
 *
 * Both censuses take the whole population — the pair set a stage reaches is the
 * people standing when it runs, so putting them after the name generator is
 * what makes `pairCount(nodeCount)` the right number. A shape with places
 * names them in a second name generator, and every pairing stage then takes
 * both types.
 */
function stagesFor(shape: CorpusShape): Stage[] {
  const stages: Stage[] = [
    {
      id: 'stage-1',
      type: 'NameGenerator',
      label: 'Name generator',
      subject: { entity: 'node', types: ['person'] },
      prompts: [{ id: 'p1', text: 'Name people' }],
      behaviours: { minNodes: shape.nodeCount, maxNodes: shape.nodeCount },
    } as unknown as Stage,
  ];
  if (shape.placeCount > 0) {
    stages.push({
      id: 'stage-places',
      type: 'NameGenerator',
      label: 'Places',
      subject: { entity: 'node', types: ['place'] },
      prompts: [{ id: 'p2', text: 'Name places' }],
      behaviours: { minNodes: shape.placeCount, maxNodes: shape.placeCount },
    } as unknown as Stage);
  }
  const subject = { entity: 'node', types: pairedTypes(shape) };

  if (shape.pairing === 'directedSociogram') {
    stages.push({
      id: 'stage-2',
      type: 'Sociogram',
      label: 'Who links to whom?',
      subject,
      layout: 'layout',
      background: { concentricCircles: 3 },
      behaviours: { automaticLayout: true },
      prompts: [
        {
          id: 's1',
          text: 'Who links to whom?',
          edges: { create: 'link' },
        },
      ],
    } as unknown as Stage);
  } else {
    stages.push({
      id: 'stage-2',
      type: 'DyadCensus',
      label: 'Census',
      prompts: Array.from({ length: shape.censusPrompts }, (_prompt, at) => ({
        id: `c${at + 1}`,
        text: 'Do they know each other?',
        createEdge: 'link',
        nodeTypes: subject.types,
      })),
    } as unknown as Stage);

    if (shape.tieStrengthEdgeId !== undefined) {
      stages.push({
        id: 'stage-3',
        type: 'TieStrengthCensus',
        label: 'How close?',
        prompts: [
          {
            id: 't1',
            text: 'How close are they?',
            createEdge: 'link',
            nodeTypes: subject.types,
            edgeVariable: shape.tieStrengthEdgeId,
            negativeLabel: 'Not at all',
          },
        ],
      } as unknown as Stage);
    }
  }

  stages.push({
    id: 'stage-4',
    type: 'AlterEdgeForm',
    label: 'About the connection',
    subject: { entity: 'edge', type: 'link' },
    form: {
      fields: shape.edgeVariables.map(({ id }) => ({
        variable: id,
        prompt: 'Tell us about it',
      })),
    },
  } as unknown as Stage);

  return stages;
}

type CorpusEntry = {
  shape: CorpusShape;
  feasible: boolean;
  satisfiable: boolean;
  conflictCount: number;
  delegatedRejection: boolean;
};

let cached: CorpusEntry[] | undefined;
function corpus(): CorpusEntry[] {
  if (cached) return cached;
  const entries: CorpusEntry[] = [];
  for (let index = 0; index < SHAPES; index++) {
    if (index % shardCount !== shardIndex) continue;
    const shape = generateShape(index);
    const conflicts = analyseFeasibility(
      codebookFor(shape),
      stagesFor(shape),
      config,
    );
    const delegatedRejection = [
      codebookVariables(shape.variables),
      codebookVariables(shape.edgeVariables),
    ].some(
      (variables) =>
        delegatedValidationContradictions(variables, new Set()).length > 0,
    );
    entries.push({
      shape,
      feasible: conflicts.length === 0,
      // Two scopes. Node and edge rules are per-entity and independent of
      // each other, so each is satisfiable on its own terms. The `unique`
      // slot spans edges, but no stage requires an edge, so it only limits
      // how many edges the run creates (`oracleUniqueValues`).
      satisfiable:
        oracleSatisfiable(
          shape.variables,
          `Shape ${index} (${shape.family})`,
        ) &&
        oracleSatisfiable(
          shape.edgeVariables,
          `Shape ${index} (${shape.family}) edges`,
        ),
      conflictCount: conflicts.length,
      delegatedRejection,
    });
  }
  cached = entries;

  if (REPORT) {
    const byFamily = new Map<string, { total: number; accepted: number }>();
    for (const entry of entries) {
      const bucket = byFamily.get(entry.shape.family) ?? {
        total: 0,
        accepted: 0,
      };
      bucket.total += 1;
      if (entry.feasible) bucket.accepted += 1;
      byFamily.set(entry.shape.family, bucket);
    }
    const typeCounts = new Map<string, number>();
    const edgeTypeCounts = new Map<string, number>();
    const pairCounts = new Map<number, number>();
    for (const entry of entries) {
      for (const variable of entry.shape.variables) {
        typeCounts.set(variable.type, (typeCounts.get(variable.type) ?? 0) + 1);
      }
      for (const variable of entry.shape.edgeVariables) {
        edgeTypeCounts.set(
          variable.type,
          (edgeTypeCounts.get(variable.type) ?? 0) + 1,
        );
      }
      const pairs = runEdgeCount(entry.shape);
      pairCounts.set(pairs, (pairCounts.get(pairs) ?? 0) + 1);
    }
    const withUnique = entries.filter(
      (entry) => entry.shape.uniqueEdgeId !== undefined,
    );
    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        shard: SHARD,
        shapes: entries.length,
        accepted: entries.filter((entry) => entry.feasible).length,
        families: Object.fromEntries(byFamily),
        variableTypes: Object.fromEntries(typeCounts),
        edgeVariableTypes: Object.fromEntries(edgeTypeCounts),
        pairsPerShape: Object.fromEntries(pairCounts),
        uniqueEdgeShapes: withUnique.length,
        uniqueEdgeCapped: withUnique.filter(
          (entry) =>
            oracleUniqueValues(entry.shape) < runEdgeCount(entry.shape),
        ).length,
        placeShapes: entries.filter((entry) => entry.shape.placeCount > 0)
          .length,
        tieStrengthShapes: entries.filter(
          (entry) => entry.shape.tieStrengthEdgeId !== undefined,
        ).length,
      }),
    );
  }

  return entries;
}

describe(`solver acceptance corpus (${SHAPES} shapes, shard ${SHARD})`, () => {
  // The shards split the shapes, so only a whole corpus is sure to hold each kind.
  it.skipIf(shardCount > 1)(
    'generates directed census shapes under every endpoint variant',
    () => {
      const kinds = new Set(
        corpus()
          .filter(
            (entry) =>
              entry.feasible &&
              entry.shape.pairing === 'census' &&
              entry.shape.directed,
          )
          .flatMap((entry) => [
            entry.shape.endpoints,
            ...(entry.shape.tieStrengthEdgeId === undefined
              ? []
              : ['tieStrength']),
          ]),
      );
      expect([...kinds].toSorted()).toEqual([
        'any',
        'personToPersonOrPlace',
        'personToPlace',
        'tieStrength',
      ]);
    },
  );

  it(
    'gives a feasibility verdict matching brute-force satisfiability exactly',
    { timeout: 1_800_000 },
    () => {
      const mismatches = corpus()
        .filter((entry) => entry.feasible !== entry.satisfiable)
        .map((entry) => ({
          index: entry.shape.index,
          family: entry.shape.family,
          feasible: entry.feasible,
          satisfiable: entry.satisfiable,
          nodeCount: entry.shape.nodeCount,
          pairs: runEdgeCount(entry.shape),
          variables: entry.shape.variables,
          edgeVariables: entry.shape.edgeVariables,
        }));

      expect(mismatches).toEqual([]);
    },
  );

  it('refuses every seeded record the delegated analyser rejects', () => {
    expect(
      corpus()
        .filter((entry) => entry.delegatedRejection && entry.feasible)
        .map((entry) => ({
          index: entry.shape.index,
          family: entry.shape.family,
          variables: entry.shape.variables,
          edgeVariables: entry.shape.edgeVariables,
        })),
    ).toEqual([]);
  });

  it(
    `generates every accepted shape on ${SEEDS} consecutive seeds with valid values`,
    { timeout: 3_600_000 },
    () => {
      const failures: {
        index: number;
        seed: number;
        problem: string;
      }[] = [];
      let slowestMs = 0;
      let slowestShape = -1;
      let runs = 0;

      for (const entry of corpus()) {
        if (!entry.feasible) continue;
        const { shape } = entry;
        const codebook = codebookFor(shape);
        const stages = stagesFor(shape);
        const expectedEdges = Math.min(
          runEdgeCount(shape),
          oracleUniqueValues(shape),
        );

        /** Every entity of one scope, checked against that scope's rules. */
        const checkEntities = (
          entities: {
            [entityAttributesProperty]: Record<string, VariableValue>;
          }[],
          declared: readonly CorpusVariable[],
          seed: number,
          scope: string,
        ): void => {
          for (const held of entities) {
            const attributes = held[entityAttributesProperty];
            const missing = declared
              .filter((variable) => attributes[variable.id] === undefined)
              .map((variable) => variable.id);
            if (missing.length > 0) {
              failures.push({
                index: shape.index,
                seed,
                problem: `${scope} missing attributes: ${missing.join(', ')}`,
              });
              continue;
            }
            const valueOf = (id: string): VariableValue => attributes[id]!;
            if (!satisfiesRules(declared, valueOf)) {
              failures.push({
                index: shape.index,
                seed,
                problem: `${scope} violates rules: ${JSON.stringify(attributes)} for ${JSON.stringify(declared)}`,
              });
            }
          }
        };

        for (let seed = 0; seed < SEEDS; seed++) {
          try {
            const startedAt = performance.now();
            const { network } = generateNetwork({
              ...ENGLISH_FORMS,
              codebook,
              stages,
              seed,
              config: {
                today: TODAY,
                censusEdgeProbability: ALWAYS_PAIRED,
                sociogramEdgeProbability: ALWAYS_PAIRED,
              },
            });
            expect(NcNetworkSchema.parse(network)).toStrictEqual(network);
            const elapsed = performance.now() - startedAt;
            runs += 1;
            if (elapsed > slowestMs) {
              slowestMs = elapsed;
              slowestShape = shape.index;
            }
            const expectedNodes = shape.nodeCount + shape.placeCount;
            if (network.nodes.length !== expectedNodes) {
              failures.push({
                index: shape.index,
                seed,
                problem: `generated ${network.nodes.length} nodes, expected ${expectedNodes}`,
              });
            }
            const endpointProblems = validateNetworkAgainstEndpointRules(
              network,
              codebook,
            );
            if (endpointProblems.length > 0) {
              failures.push({
                index: shape.index,
                seed,
                problem: `breaks the edge type rules: ${JSON.stringify(endpointProblems)}`,
              });
            }
            // The reuse assertion. Every pair is joined once, whatever the
            // number of prompts and census stages asking about it, so a lost
            // dedup shows up here as a doubled count rather than only as a
            // `unique` slot running dry.
            if (network.edges.length !== expectedEdges) {
              failures.push({
                index: shape.index,
                seed,
                problem: `generated ${network.edges.length} edges over ${expectedNodes} nodes, expected ${expectedEdges}`,
              });
            }
            checkEntities(
              network.nodes.filter((node) => node.type === 'person'),
              shape.variables,
              seed,
              'node',
            );
            checkEntities(network.edges, shape.edgeVariables, seed, 'edge');

            if (shape.uniqueEdgeId !== undefined) {
              const uniqueId = shape.uniqueEdgeId;
              const held = network.edges.map((edge) =>
                JSON.stringify(
                  edge[entityAttributesProperty][uniqueId] ?? null,
                ),
              );
              if (new Set(held).size !== held.length) {
                failures.push({
                  index: shape.index,
                  seed,
                  problem: `unique edge variable ${uniqueId} repeats a value: ${held.join(', ')}`,
                });
              }
            }
          } catch (error) {
            failures.push({
              index: shape.index,
              seed,
              problem: `threw: ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`,
            });
          }
        }
      }

      if (REPORT) {
        // eslint-disable-next-line no-console
        console.log(
          JSON.stringify({
            shard: SHARD,
            generateRuns: runs,
            slowestRunMs: Number(slowestMs.toFixed(2)),
            slowestShape,
          }),
        );
      }

      expect(failures).toEqual([]);
    },
  );
});
