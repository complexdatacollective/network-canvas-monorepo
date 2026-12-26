import { readOwnProperty } from '@codaco/shared-consts';

import {
  type DefinitionOwner,
  definitionOwnersOf,
  ownerDefinitionOf,
  ownerPath,
} from './codebook/owners.ts';
import type {
  ValuesCodebook,
  ValuesOwner,
  ValuesVariable,
} from './codebook/values-codebook.ts';
import type { Condition, Conditions } from './conditions.ts';
import { valueNamesIn } from './definition-names.ts';
import {
  type AttributeDynamicValueRole,
  type DynamicValueRole,
  dynamicValueNameFor,
  ownDynamicAttributeName,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import type { FilterRule } from './filters/filter.ts';
import {
  findAttributeCandidates,
  functionInputs,
  type Functions,
} from './functions.ts';
import { ruleTargetOf } from './rule-attributes.ts';

/**
 * Where text that names values is written, which decides what its names
 * name:
 * - `stage`, text outside the codebook (a stage's), with the conditions and
 *   functions declared beside it. A name of a role's attribute or dynamic
 *   attribute names that of whichever entity type is on screen in the role:
 *   one of the types that `typesOf` gives, or any type of that kind where
 *   `typesOf` is absent or gives none. The label of each node on screen is
 *   given by what shows the node (`LogicEntities.labels` in network-query),
 *   so `<role>_label` here reads nothing of the codebook. Each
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
  | (Readonly<{ kind: 'codebook' }> & DefinitionOwner);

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
  self: DefinitionOwner['entity'];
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

/** The owner `owner` as the walk reads it, or none where the codebook has none. */
const ownersAt = (
  codebook: ValuesCodebook | undefined,
  owner: DefinitionOwner,
): readonly Owner[] => {
  const definition = ownerDefinitionOf(codebook, owner);
  return definition === undefined
    ? NO_OWNERS
    : [{ key: ownerPath(owner).join(' '), self: owner.entity, definition }];
};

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
        if (role === 'ego') return ownersAt(codebook, { entity: 'ego' });
        const entity = role === 'edge' ? 'edge' : 'node';
        const types = typesOf?.(role) ?? Object.keys(codebook?.[entity] ?? {});
        return types.flatMap((type) => ownersAt(codebook, { entity, type }));
      },
      startRoleOf: (role) => role,
      ownRole: undefined,
      labelsGiven: true,
    };
  }
  if (place.entity === 'interview') {
    return ownerPlace(interviewOwner(codebook), undefined);
  }
  const [owner] = ownersAt(codebook, place);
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
 * What one rule of a condition reads: an attribute, or a function, dynamic
 * attribute or contextual attribute by its name. A rule about an edge in a condition about a node asks
 * about the edges of that node, which are in no role.
 */
const ruleReads = (
  rule: FilterRule,
  condition: Condition,
  place: Place,
  codebook: ValuesCodebook | undefined,
): Readonly<{ pending?: Omit<Pending, 'presenceOnly'>; read?: AttributeRead }> &
  Readonly<{ presenceOnly: boolean }> => {
  const target = ruleTargetOf(codebook, rule);
  const { presenceOnly } = target;
  if (target.kind === 'entity') return { presenceOnly };
  if (target.kind === 'contextual') {
    return { pending: { name: target.name, place }, presenceOnly };
  }
  const { id } = target;
  if (target.kind === 'function') {
    const name = dynamicValueNameFor({ kind: 'function', id });
    return { pending: { name, place }, presenceOnly };
  }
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
  const owners =
    target.owner === undefined ? NO_OWNERS : ownersAt(codebook, target.owner);
  if (target.kind === 'dynamicAttribute') {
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
    .map(({ definition }) => readOwnProperty(definition.variables, id))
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
    return findAttributeCandidates(search, variables).map((variableId) => {
      const variable = readOwnProperty(variables, variableId);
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
        const condition = readOwnProperty(place.conditions, parsed.conditionId);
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
        const use = readOwnProperty(place.functions, parsed.id);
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
          .map(({ definition }) =>
            readOwnProperty(definition.variables, variableId),
          )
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
          const definition = readOwnProperty(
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
        const definition = readOwnProperty(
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
      // Network Canvas supplies both: they read no answer.
      case 'contextualAttribute':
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
 * type's Label, read so too. Every decision of what to supply text with, or
 * of what it depends on, follows names through it. What the codebook's
 * definitions read, with the path of each read, is another walk
 * (`definition-graph.ts`).
 *
 * Each value is listed once for each place that reads it, in the order it
 * is reached; the names of dynamic attributes and Labels that are followed
 * are listed too. A name that names nothing declared reads nothing more. A
 * definition that reads itself is followed once.
 */
export const textReads = (
  starts: readonly TextReadStart[],
  codebook: ValuesCodebook | undefined,
): readonly TextRead[] => {
  const listed = new Set<string>();
  return walk(starts, codebook).reached.flatMap(({ read, place }) => {
    const key = JSON.stringify([place.key, read.name, read.role]);
    if (listed.has(key)) return [];
    listed.add(key);
    return [read];
  });
};

/** What values read of the network besides their entities' own answers. */
type NetworkReads = Readonly<{
  /**
   * Whether the edges of a node are read: a condition asks about them, or
   * Number of edges counts them.
   */
  edges: boolean;
  /** Whether a node's position among the nodes of its type is read. */
  nodeOrder: boolean;
  /** The node types whose number of nodes is read, each once. */
  countedTypes: readonly string[];
  /**
   * The edge types whose number of edges is read, each once; `undefined` is a
   * count of the edges of every type.
   */
  countedEdgeTypes: readonly (string | undefined)[];
}>;

/**
 * What the values `reads` (`textReads`) read of the network: the edges that
 * the conditions among them ask about, and the edges, node order and counts
 * that the functions and contextual attributes among them read. `textReads` lists every condition, function and
 * dynamic attribute that is reached, so each is looked at here on its own.
 */
export const networkReadThrough = (
  reads: readonly TextRead[],
): NetworkReads => {
  let edges = false;
  let nodeOrder = false;
  const countedTypes = new Set<string>();
  const countedEdgeTypes = new Set<string | undefined>();
  for (const { parsed, conditions, functions } of reads) {
    if (parsed.kind === 'condition') {
      const condition = readOwnProperty(conditions, parsed.conditionId);
      // A condition about an edge compares that edge's own answers.
      edges ||=
        condition !== undefined &&
        condition.about !== 'edge' &&
        condition.rules.some((rule) => rule.type === 'edge');
    }
    if (parsed.kind === 'contextualAttribute') {
      nodeOrder ||= parsed.attribute === 'nodeNumber';
    }
    if (parsed.kind === 'function') {
      const use = readOwnProperty(functions, parsed.id);
      nodeOrder ||= use?.function === 'nodeNumber';
      if (use?.function === 'numberOfNodes') countedTypes.add(use.nodeType);
      if (use?.function === 'numberOfEdges') {
        edges = true;
        countedEdgeTypes.add(use.edgeType);
      }
    }
  }
  return {
    edges,
    nodeOrder,
    countedTypes: [...countedTypes],
    countedEdgeTypes: [...countedEdgeTypes],
  };
};

/**
 * Every attribute that the values named by `starts` come from or depend on, at
 * any depth (see `textReads`), each once for each role that it is read by:
 * - each attribute that is named, that a parameter of a function reads, or
 *   that a rule compares;
 * - each attribute that Find attribute looks at, in each entity type that its
 *   node may be of, not `certain` (`findAttributeCandidates`).
 *
 * A layout that a rule names is listed as an attribute without a `variable`.
 * Number of nodes, Number of edges and the contextual attributes read none. Every check of
 * which answers text and rules depend on starts here: whether a form's
 * conditional sections read the form's own fields, and whether a rule reads an
 * encrypted answer.
 */
export const attributesReadBy = (
  starts: readonly TextReadStart[],
  codebook: ValuesCodebook | undefined,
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
 * An encrypted attribute whose answer the value `name`, written at `place`,
 * reads or may read, at any depth, or undefined where it reads none. A value
 * that only tests whether there is an answer does not read it.
 */
export const encryptedAnswerReadBy = (
  name: string,
  place: TextReadPlace,
  codebook: ValuesCodebook | undefined,
): (AttributeRead & Readonly<{ variable: ValuesVariable }>) | undefined => {
  for (const read of attributesReadBy([{ name, place }], codebook)) {
    const { variable, presenceOnly } = read;
    if (variable?.encrypted === true && !presenceOnly) {
      return { ...read, variable };
    }
  }
  return undefined;
};

/**
 * Where every dynamic attribute of the codebook is read, as `textReads`
 * starts: each by the role of its own entity, or as a value of the interview,
 * among its owner's definitions. The Labels of node types are not among them:
 * a node shows its Label wherever it is, read on its own.
 */
export const codebookDynamicAttributeStarts = (
  codebook: ValuesCodebook | undefined,
): TextReadStart[] =>
  definitionOwnersOf(codebook).flatMap((owner) =>
    Object.keys(
      ownerDefinitionOf(codebook, owner)?.dynamicAttributes ?? {},
    ).map((id) => ({
      name: ownDynamicAttributeName(owner.entity, id),
      place: { kind: 'codebook', ...owner },
    })),
  );
