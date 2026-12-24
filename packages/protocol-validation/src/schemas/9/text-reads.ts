import type {
  ValuesCodebook,
  ValuesOwner,
  ValuesVariable,
} from './codebook/values-codebook.ts';
import {
  type Condition,
  type ConditionRule,
  type Conditions,
  isEdgeCountRule,
} from './conditions.ts';
import { valueNamesIn } from './definition-graph.ts';
import {
  type AttributeDynamicValueRole,
  type DynamicValueRole,
  dynamicValueNameFor,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import { TypeLevelOperators } from './filters/filter.ts';
import {
  findAttributeCandidates,
  functionInputs,
  type Functions,
} from './functions.ts';
import { resolveRuleAttribute } from './rule-attributes.ts';

/** What of a codebook owner its text and definitions are read from. */
export type TextReadsDefinition = ValuesOwner;

/** The codebook whose definitions a walk of what text reads enters. */
export type TextReadsCodebook = ValuesCodebook;

/**
 * Where text that names values is written, which decides what its names
 * name:
 * - `stage`, text outside the codebook (a stage's), with the conditions and
 *   functions declared beside it. A name of a role's attribute or dynamic
 *   attribute names that of whichever entity type is on screen in the role:
 *   one of the types that `typesOf` gives, or any type of that kind where
 *   `typesOf` is absent or gives none. The label of each node on screen is
 *   given by what shows the node (`DynamicValueEntities.labels` in the
 *   interview), so `<role>_label` here reads nothing of the codebook. Each
 *   `stage` object that starts name is a place of its own, so give one object
 *   for each stage: the ids of conditions and functions are unique only within
 *   their owner.
 * - `codebook`, a definition of a codebook owner, which reads only its own
 *   entity (by the role `self`), the interview's dynamic attributes, and the
 *   conditions and functions that the owner declares. Interface text is read
 *   as a definition of the interview is.
 */
export type TextReadPlace =
  | Readonly<{
      kind: 'stage';
      conditions?: Conditions | undefined;
      functions?: Functions | undefined;
      typesOf?: (role: DynamicValueRole) => readonly string[] | undefined;
    }>
  | Readonly<{ kind: 'codebook'; entity: 'ego' | 'interview' }>
  | Readonly<{ kind: 'codebook'; entity: 'node' | 'edge'; type: string }>;

/** A name that text reads, with where it is read. */
export type TextReadStart = Readonly<{ name: string; place: TextReadPlace }>;

/**
 * One value that text reads: its name, as what names it writes it, and the
 * conditions and functions of the place that names it, which a condition or
 * function that it names is one of. `role` is the role, where the walk
 * started, of the entity whose value it is: a dynamic attribute of the first
 * node of a pair reads `node_<id>`, by the role `dyadSource`. It is undefined
 * for a value of the interview, for a value of an edge that a node is joined
 * by, and for a condition or function of a stage, which may read several.
 */
export type TextRead = Readonly<{
  name: string;
  parsed: ParsedDynamicValuePath;
  role: DynamicValueRole | undefined;
  conditions: Conditions;
  functions: Functions;
}>;

/**
 * An attribute that a value comes from or depends on (`attributesReadBy`).
 */
export type AttributeRead = Readonly<{
  /** The role of its entity where the walk started (see `TextRead`). */
  role: DynamicValueRole | undefined;
  variableId: string;
  /** Absent where no entity type that its entity may be of has it. */
  variable?: ValuesVariable;
  /**
   * False for an attribute that Find attribute looks at, whose result comes
   * from it only when it is the first of those to have an answer.
   */
  certain: boolean;
  /** Whether nothing reads the answer itself, only whether there is one. */
  presenceOnly: boolean;
}>;

type Owner = Readonly<{
  key: string;
  self: 'ego' | 'node' | 'edge' | 'interview';
  definition: ValuesOwner;
}>;

/** A place as the walk reads names in it. */
type Place = Readonly<{
  key: string;
  conditions: Conditions;
  functions: Functions;
  /** The owners whose definitions and attributes a name of `role` names here. */
  ownersOf: (role: DynamicValueRole) => readonly Owner[];
  /** The role, where the walk started, of the entity that `role` is here. */
  startRoleOf: (role: DynamicValueRole) => DynamicValueRole | undefined;
  /** The same of a codebook owner's own entity; undefined on a stage. */
  ownRole: DynamicValueRole | undefined;
  /** Whether `<role>_label` here is given rather than read from the codebook. */
  labelsGiven: boolean;
}>;

const NO_CONDITIONS: Conditions = {};
const NO_FUNCTIONS: Functions = {};
const NO_OWNERS: readonly Owner[] = [];

const entryOf = <T>(
  record: Readonly<Record<string, T>> | undefined,
  key: string,
): T | undefined =>
  record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;

const ownerOfType = (
  codebook: ValuesCodebook | undefined,
  entity: 'node' | 'edge',
  type: string,
): readonly Owner[] => {
  const definition = entryOf(codebook?.[entity], type);
  return definition === undefined
    ? NO_OWNERS
    : [{ key: `${entity} ${type}`, self: entity, definition }];
};

const egoOwner = (codebook: ValuesCodebook | undefined): readonly Owner[] =>
  codebook?.ego === undefined
    ? NO_OWNERS
    : [{ key: 'ego', self: 'ego', definition: codebook.ego }];

/** The interview has no entry in a codebook that gives it no definitions. */
const interviewOwner = (codebook: ValuesCodebook | undefined): Owner => ({
  key: 'interview',
  self: 'interview',
  definition: codebook?.interview ?? {},
});

/** Where the definitions of `owner`, reached as the entity in `role`, are read. */
const ownerPlace = (
  owner: Owner,
  role: DynamicValueRole | undefined,
): Place => ({
  key: `${owner.key} ${role ?? ''}`,
  conditions: owner.definition.conditions ?? NO_CONDITIONS,
  functions: owner.definition.functions ?? NO_FUNCTIONS,
  ownersOf: (named) => (named === owner.self ? [owner] : NO_OWNERS),
  startRoleOf: (named) => (named === owner.self ? role : undefined),
  ownRole: role,
  labelsGiven: false,
});

const placeOf = (
  place: TextReadPlace,
  codebook: ValuesCodebook | undefined,
  stageKey: string,
): Place | undefined => {
  if (place.kind === 'stage') {
    const { typesOf } = place;
    return {
      key: stageKey,
      conditions: place.conditions ?? NO_CONDITIONS,
      functions: place.functions ?? NO_FUNCTIONS,
      ownersOf: (role) => {
        if (role === 'ego') return egoOwner(codebook);
        const entity = role === 'edge' ? 'edge' : 'node';
        const types = typesOf?.(role) ?? Object.keys(codebook?.[entity] ?? {});
        return types.flatMap((type) => ownerOfType(codebook, entity, type));
      },
      startRoleOf: (role) => role,
      ownRole: undefined,
      labelsGiven: true,
    };
  }
  if (place.entity === 'interview') {
    return ownerPlace(interviewOwner(codebook), undefined);
  }
  const [owner] =
    'type' in place
      ? ownerOfType(codebook, place.entity, place.type)
      : egoOwner(codebook);
  return owner === undefined ? undefined : ownerPlace(owner, place.entity);
};

/** A value that the walk reaches, and what it finds there. */
type Reached = Readonly<{
  read: TextRead;
  place: Place;
  presenceOnly: boolean;
}>;

type Pending = Readonly<{
  name: string;
  place: Place;
  presenceOnly: boolean;
  /** The owners that a rule names, where the place's roles do not say which. */
  owners?: readonly Owner[] | undefined;
  /** The role of a value that a rule names (see `ruleReads`). */
  ruleRole?: Readonly<{ role: DynamicValueRole | undefined }>;
}>;

/**
 * What one rule of a condition reads: an attribute, or a function or dynamic
 * attribute by its name. A rule about an edge in a condition about a node asks
 * about the edges of that node, which are in no role.
 */
const ruleReads = (
  rule: ConditionRule,
  condition: Condition,
  place: Place,
  codebook: ValuesCodebook | undefined,
): Readonly<{ pending?: Omit<Pending, 'presenceOnly'>; read?: AttributeRead }> &
  Readonly<{ presenceOnly: boolean }> => {
  if (isEdgeCountRule(rule)) return { presenceOnly: false };
  const presenceOnly = TypeLevelOperators.safeParse(
    rule.options.operator,
  ).success;
  if (rule.type === 'function') {
    const name = dynamicValueNameFor({
      kind: 'function',
      id: rule.options.function,
    });
    return { pending: { name, place }, presenceOnly };
  }
  const id = 'attribute' in rule.options ? rule.options.attribute : undefined;
  if (id === undefined) return { presenceOnly };
  if (rule.type === 'interview') {
    const name = dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id });
    return { pending: { name, place }, presenceOnly };
  }
  const named: AttributeDynamicValueRole | undefined =
    rule.type === 'ego'
      ? 'ego'
      : rule.type === 'edge' && condition.about !== 'edge'
        ? undefined
        : condition.about;
  const role = named === undefined ? undefined : place.startRoleOf(named);
  const attribute =
    codebook === undefined ? undefined : resolveRuleAttribute(codebook, rule);
  const owners =
    rule.type === 'ego'
      ? egoOwner(codebook)
      : ownerOfType(codebook, rule.type, rule.options.type ?? '');
  if (attribute?.kind === 'dynamicAttribute') {
    const name = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: named ?? 'edge',
      id,
    });
    return {
      pending: { name, place, owners, ruleRole: { role } },
      presenceOnly,
    };
  }
  const variable = owners
    .map(({ definition }) => entryOf(definition.variables, id))
    .find((each) => each !== undefined);
  return {
    read: {
      role,
      variableId: id,
      ...(variable !== undefined && { variable }),
      certain: true,
      presenceOnly,
    },
    presenceOnly,
  };
};

/** The attribute reads of Find attribute on a node in the role `about`. */
const foundAttributes = (
  use: Extract<Functions[string], { function: 'findAttribute' }>,
  place: Place,
  presenceOnly: boolean,
): AttributeRead[] => {
  const { about, search } = use;
  return place.ownersOf(about).flatMap(({ definition }) => {
    const variables = definition.variables ?? {};
    // The answer that a search is taken from decides which attribute it
    // finds, so any text attribute may be read.
    const looked =
      'value' in search
        ? Object.keys(variables).filter((id) => variables[id]?.type === 'text')
        : findAttributeCandidates(search, variables);
    return looked.map((variableId) => {
      const variable = entryOf(variables, variableId);
      return {
        role: place.startRoleOf(about),
        variableId,
        ...(variable !== undefined && { variable }),
        certain: false,
        presenceOnly,
      };
    });
  });
};

/**
 * The walk that `textReads` and `attributesReadBy` share: each value that is
 * reached from `starts`, with the attributes that it reads (`attributes`). A
 * value that is reached first by a test of its presence and later by a read of
 * the value itself is reached twice.
 */
const walk = (
  starts: readonly TextReadStart[],
  codebook: ValuesCodebook | undefined,
): Readonly<{ reached: Reached[]; attributes: AttributeRead[] }> => {
  const reached: Reached[] = [];
  const attributes: AttributeRead[] = [];
  const visited = new Map<string, boolean>();
  const pending: Pending[] = [];
  // Each stage place is a place of its own: the ids of conditions and
  // functions are unique only within their owner, so two stages may give
  // one id to different definitions.
  const stageKeys = new Map<TextReadPlace, string>();
  for (const { name, place } of starts) {
    let stageKey = stageKeys.get(place);
    if (stageKey === undefined) {
      stageKey = `stage ${stageKeys.size}`;
      stageKeys.set(place, stageKey);
    }
    const resolved = placeOf(place, codebook, stageKey);
    if (resolved !== undefined) {
      pending.push({ name, place: resolved, presenceOnly: false });
    }
  }
  for (let next = pending.shift(); next; next = pending.shift()) {
    const { name, place, presenceOnly, owners, ruleRole } = next;
    const key = JSON.stringify([
      place.key,
      name,
      owners?.map((owner) => owner.key),
      ruleRole?.role,
    ]);
    const known = visited.get(key);
    if (known !== undefined && (presenceOnly || !known)) continue;
    visited.set(key, presenceOnly);
    const parsed = parseDynamicValueName(name);
    if (parsed === undefined) continue;
    const role =
      ruleRole !== undefined
        ? ruleRole.role
        : 'role' in parsed
          ? place.startRoleOf(parsed.role)
          : parsed.kind === 'condition' || parsed.kind === 'function'
            ? place.ownRole
            : undefined;
    reached.push({
      read: {
        name,
        parsed,
        role,
        conditions: place.conditions,
        functions: place.functions,
      },
      place,
      presenceOnly,
    });
    const read = (names: readonly string[], where: Place) => {
      for (const each of names) {
        pending.push({ name: each, place: where, presenceOnly });
      }
    };
    switch (parsed.kind) {
      case 'condition': {
        const condition = entryOf(place.conditions, parsed.conditionId);
        if (condition === undefined) break;
        for (const rule of condition.rules) {
          const found = ruleReads(rule, condition, place, codebook);
          const onlyPresence = presenceOnly || found.presenceOnly;
          if (found.pending !== undefined) {
            pending.push({ ...found.pending, presenceOnly: onlyPresence });
          }
          if (found.read !== undefined) {
            attributes.push({ ...found.read, presenceOnly: onlyPresence });
          }
        }
        break;
      }
      case 'function': {
        const use = entryOf(place.functions, parsed.id);
        if (use === undefined) break;
        if (use.function === 'findAttribute') {
          attributes.push(...foundAttributes(use, place, presenceOnly));
        }
        read(
          functionInputs(use).map((input) => input.name),
          place,
        );
        break;
      }
      case 'attribute': {
        const { variableId } = parsed;
        const named = place.ownersOf(parsed.role);
        // A definition reads nothing by the role of another entity.
        if (!place.labelsGiven && named.length === 0) break;
        const variable = named
          .map(({ definition }) => entryOf(definition.variables, variableId))
          .find((each) => each !== undefined);
        attributes.push({
          role,
          variableId,
          ...(variable !== undefined && { variable }),
          certain: true,
          presenceOnly,
        });
        break;
      }
      case 'dynamicAttribute': {
        for (const owner of owners ?? place.ownersOf(parsed.role)) {
          const definition = entryOf(
            owner.definition.dynamicAttributes,
            parsed.id,
          );
          if (definition === undefined) continue;
          read(valueNamesIn(definition), ownerPlace(owner, role));
        }
        break;
      }
      case 'interviewDynamicAttribute': {
        const owner = interviewOwner(codebook);
        const definition = entryOf(
          owner.definition.dynamicAttributes,
          parsed.id,
        );
        if (definition !== undefined) {
          read(valueNamesIn(definition), ownerPlace(owner, undefined));
        }
        break;
      }
      case 'label': {
        if (place.labelsGiven) break;
        for (const owner of place.ownersOf(parsed.role)) {
          if (owner.self !== 'node' || owner.definition.label === undefined) {
            continue;
          }
          read(valueNamesIn(owner.definition.label), ownerPlace(owner, role));
        }
        break;
      }
      case 'intrinsic':
      // Network Canvas supplies a contextual value: it reads nothing.
      case 'contextual':
        break;
    }
  }
  return { reached, attributes };
};

/**
 * Everything that text reads, starting from the names in `starts`, each
 * read where it is written, and following each the way the interview reads
 * it: a condition through the functions and dynamic attributes that its rules
 * compare; a function through every value that its parameters read; a dynamic
 * attribute through its value, or the values and conditions of its cases, read
 * where its owner's definitions are; and a node's label through its node
 * type's Label, read so too. The one walk of what text reads: every decision
 * of what to supply text with, or of what it depends on, follows names
 * through it.
 *
 * Each value is listed once for each place that reads it, in the order it
 * is reached; the names of dynamic attributes and Labels that are followed
 * are listed too. A name that names nothing declared reads nothing more. A
 * definition that reads itself is followed once.
 */
export const textReads = (
  starts: readonly TextReadStart[],
  codebook: TextReadsCodebook | undefined,
): readonly TextRead[] => {
  const listed = new Set<string>();
  return walk(starts, codebook).reached.flatMap(({ read, place }) => {
    const key = JSON.stringify([place.key, read.name, read.role]);
    if (listed.has(key)) return [];
    listed.add(key);
    return [read];
  });
};

/**
 * Every attribute that the values named by `starts` come from or depend on, at
 * any depth (see `textReads`), each once for each role that it is read by:
 * - each attribute that is named, that a parameter of a function reads, or
 *   that a rule compares;
 * - each attribute that Find attribute looks at, in each entity type that its
 *   node may be of, not `certain`: for text or a regular expression, the ones
 *   that it finds (`findAttributeCandidates`); for a search taken from an
 *   answer, every text attribute, because the answer decides which.
 *
 * A layout that a rule names is listed as an attribute without a `variable`.
 * Number of nodes, Node number and today's date read none. Every check of
 * which answers text and rules depend on starts here: whether a form's
 * conditional sections read the form's own fields, and whether a rule reads an
 * encrypted answer.
 */
export const attributesReadBy = (
  starts: readonly TextReadStart[],
  codebook: TextReadsCodebook | undefined,
): readonly AttributeRead[] => {
  const reads = new Map<string, AttributeRead>();
  for (const read of walk(starts, codebook).attributes) {
    const key = JSON.stringify([read.role, read.variableId]);
    const known = reads.get(key);
    reads.set(
      key,
      known === undefined
        ? read
        : {
            ...known,
            ...read,
            certain: known.certain || read.certain,
            presenceOnly: known.presenceOnly && read.presenceOnly,
          },
    );
  }
  return [...reads.values()];
};

/**
 * Where every dynamic attribute of the codebook is read, as `textReads`
 * starts: each by the role of its own entity, or as a value of the interview,
 * among its owner's definitions. The Labels of node types are not among them:
 * a node shows its Label wherever it is, read on its own.
 */
export const codebookDynamicAttributeStarts = (
  codebook: TextReadsCodebook | undefined,
): TextReadStart[] => [
  ...Object.keys(codebook?.ego?.dynamicAttributes ?? {}).map((id) => ({
    name: dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'ego', id }),
    place: { kind: 'codebook', entity: 'ego' } as const,
  })),
  ...(['node', 'edge'] as const).flatMap((entity) =>
    Object.entries(codebook?.[entity] ?? {}).flatMap(([type, definition]) =>
      Object.keys(definition.dynamicAttributes ?? {}).map((id) => ({
        name: dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: entity,
          id,
        }),
        place: { kind: 'codebook', entity, type } as const,
      })),
    ),
  ),
  ...Object.keys(codebook?.interview?.dynamicAttributes ?? {}).map((id) => ({
    name: dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id }),
    place: { kind: 'codebook', entity: 'interview' } as const,
  })),
];
