import { isRecord } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import type {
  ValuesCodebook,
  ValuesOwner,
} from './codebook/values-codebook.ts';
import type { ResolvedSubject } from './common/subjects.ts';
import { type ConditionRule, isEdgeCountRule } from './conditions.ts';
import { DYNAMIC_ATTRIBUTE_TYPES } from './dynamic-attributes.ts';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import { type FilterRule, TypeLevelOperators } from './filters/filter.ts';
import { findAttributeCandidates, functionInputs } from './functions.ts';
import { heldTranslations } from './localized-string.ts';
import { resolveRuleAttribute } from './rule-attributes.ts';

/**
 * What the codebook's definitions read: its dynamic attributes, its functions
 * and the Labels of its node types. The one walk of it, from which every check
 * of cycles, of encrypted answers and of what depends on a value is made.
 *
 * A definition reads the values that it names, and what the rules of the
 * conditions that it names compare. The conditions and functions are those of
 * the definition's owner.
 */

type Path = readonly (string | number)[];

/** Who has a set of definitions, with the conditions and functions they use. */
export type DefinitionOwner =
  | Readonly<{ entity: 'node' | 'edge'; type: string }>
  | Readonly<{ entity: 'ego' | 'interview' }>;

/**
 * One definition: a dynamic attribute or a function of `owner`, by its id, or
 * the Label of a node type, whose id is `label` (`labelRef`).
 */
export type DefinitionRef = Readonly<{
  owner: DefinitionOwner;
  kind: 'dynamicAttribute' | 'function' | 'label';
  id: string;
}>;

/** The Label of the node type `type`, as a definition. */
export const labelRef = (type: string): DefinitionRef => ({
  owner: { entity: 'node', type },
  kind: 'label',
  id: 'label',
});

/**
 * One value that a definition reads:
 * - `attribute`, an attribute (or a layout, which a rule names in the same
 *   way) of an entity of `subject`;
 * - `definition`, another dynamic attribute, function or Label;
 * - `nodeNumber`, the position of a node among the nodes of its type;
 * - `nodeCount`, how many nodes of a type there are;
 * - `edges`, which edges of `type`, or of any type, a node has;
 * - `today`, today's date, read by both `today` and `yearsSince`.
 *
 * `path` is where it is read, from the codebook: in the definition itself, or
 * in a condition of its owner. `presenceOnly`: the read is made by an EXISTS or
 * NOT_EXISTS rule, so the answer itself is not read.
 */
export type DefinitionRead = Readonly<{ path: Path; presenceOnly: boolean }> &
  (
    | Readonly<{ kind: 'attribute'; subject: ResolvedSubject; id: string }>
    | Readonly<{ kind: 'definition'; ref: DefinitionRef }>
    | Readonly<{ kind: 'nodeNumber'; type: string }>
    | Readonly<{ kind: 'nodeCount'; type: string }>
    | Readonly<{ kind: 'edges'; type?: string }>
    | Readonly<{ kind: 'today' }>
  );

const entryOf = <T>(
  record: Readonly<Record<string, T>> | undefined,
  key: string,
): T | undefined =>
  record !== undefined && Object.hasOwn(record, key) ? record[key] : undefined;

/** Where an owner is in the codebook. */
export const ownerPath = (owner: DefinitionOwner): Path =>
  'type' in owner ? [owner.entity, owner.type] : [owner.entity];

/** What the codebook has of an owner, or undefined where it has none. */
export const ownerDefinitionOf = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
): ValuesOwner | undefined =>
  'type' in owner
    ? entryOf<ValuesOwner>(codebook[owner.entity], owner.type)
    : codebook[owner.entity];

/** Every owner that the codebook declares: node types, edge types, the participant, the interview. */
export const definitionOwnersOf = (
  codebook: ValuesCodebook,
): DefinitionOwner[] => [
  ...(['node', 'edge'] as const).flatMap((entity) =>
    Object.keys(codebook[entity] ?? {}).map((type) => ({ entity, type })),
  ),
  ...(['ego', 'interview'] as const).flatMap((entity) =>
    codebook[entity] === undefined ? [] : [{ entity }],
  ),
];

/** A name that a definition writes, with where in the definition it is. */
type WrittenName = Readonly<{ name: string; path: Path }>;

const conditionName = (conditionId: unknown, path: Path): WrittenName[] =>
  typeof conditionId === 'string'
    ? [{ name: dynamicValueNameFor({ kind: 'condition', conditionId }), path }]
    : [];

/** The name in `{ value: <name> }`; a fixed value and an option have none. */
const namedValue = (value: unknown, path: Path): WrittenName[] =>
  isRecord(value) && typeof value.value === 'string' && value.value !== ''
    ? [{ name: value.value, path: [...path, 'value'] }]
    : [];

const isDynamicAttribute = (
  definition: Readonly<Record<string, unknown>>,
): boolean =>
  Object.hasOwn(definition, 'type') &&
  DYNAMIC_ATTRIBUTE_TYPES.some((type) => type === definition.type);

/**
 * The names that a definition writes, in the order in which it writes them. A
 * definition that is still being edited may lack any part of it.
 */
const writtenNames = (definition: unknown): WrittenName[] => {
  if (!isRecord(definition)) return [];
  if (!isDynamicAttribute(definition)) {
    return Object.entries(heldTranslations(definition)).flatMap(
      ([locale, message]) =>
        dynamicValueNamesIn(message).map((name) => ({ name, path: [locale] })),
    );
  }
  if (definition.type === 'boolean') {
    return conditionName(definition.conditionId, ['conditionId']);
  }
  const { value } = definition;
  if (!isRecord(value)) return [];
  if (!('cases' in value)) return namedValue(value, ['value']);
  const cases: readonly unknown[] = Array.isArray(value.cases)
    ? value.cases
    : [];
  return [
    ...cases.flatMap((each, index) => {
      if (!isRecord(each)) return [];
      const path = ['value', 'cases', index];
      return [
        ...conditionName(each.conditionId, [...path, 'conditionId']),
        ...namedValue(each.value, [...path, 'value']),
      ];
    }),
    ...namedValue(value.otherwise, ['value', 'otherwise']),
  ];
};

/**
 * The names that one stored definition (a `CodebookDynamicAttribute` or a
 * `Label`) writes, each once: the names of values,
 * and `condition_<id>` for each condition that decides a case or a version.
 * Read leniently, as a definition that is still being edited has it.
 */
export const valueNamesIn = (definition: unknown): readonly string[] => [
  ...new Set(writtenNames(definition).map(({ name }) => name)),
];

/** The functions of `owner` that a rule or a name reads, as a definition. */
const functionRef = (owner: DefinitionOwner, id: string): DefinitionRef => ({
  owner,
  kind: 'function',
  id,
});

/** The owner of what a rule about a node, an edge, the participant or the interview names. */
const ruleOwnerOf = (rule: FilterRule): DefinitionOwner | undefined => {
  if (rule.type === 'ego' || rule.type === 'interview') {
    return { entity: rule.type };
  }
  if (rule.type === 'function') return undefined;
  const type = rule.options.type;
  return type === undefined ? undefined : { entity: rule.type, type };
};

/** What one rule of a condition of `owner` reads, at `path`. */
const ruleReads = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
  rule: ConditionRule,
  path: Path,
): DefinitionRead[] => {
  if (isEdgeCountRule(rule)) {
    const { type } = rule.options;
    return [
      {
        kind: 'edges',
        path,
        presenceOnly: false,
        ...(type !== undefined && { type }),
      },
    ];
  }
  const presenceOnly = TypeLevelOperators.safeParse(
    rule.options.operator,
  ).success;
  if (rule.type === 'function') {
    const ref = functionRef(owner, rule.options.function);
    return [{ kind: 'definition', ref, path, presenceOnly }];
  }
  const ruleOwner = ruleOwnerOf(rule);
  // An edge type's own rules compare the edge itself; any other rule about an
  // edge first looks for the edges of a node.
  const edges: DefinitionRead[] =
    rule.type === 'edge' && owner.entity !== 'edge'
      ? [
          {
            kind: 'edges',
            path,
            presenceOnly,
            ...(rule.options.type !== undefined && { type: rule.options.type }),
          },
        ]
      : [];
  const id = 'attribute' in rule.options ? rule.options.attribute : undefined;
  if (ruleOwner === undefined || id === undefined) return edges;
  if (
    ruleOwner.entity === 'interview' ||
    resolveRuleAttribute(codebook, rule)?.kind === 'dynamicAttribute'
  ) {
    const ref: DefinitionRef = {
      owner: ruleOwner,
      kind: 'dynamicAttribute',
      id,
    };
    return [...edges, { kind: 'definition', ref, path, presenceOnly }];
  }
  const subject = subjectOf(ruleOwner);
  return subject === undefined
    ? edges
    : [...edges, { kind: 'attribute', subject, id, path, presenceOnly }];
};

/** The entity that an owner's attributes belong to; the interview has none. */
const subjectOf = (owner: DefinitionOwner): ResolvedSubject | undefined => {
  if ('type' in owner) return { entity: owner.entity, type: owner.type };
  return owner.entity === 'ego' ? { entity: 'ego' } : undefined;
};

/**
 * What the name `name` reads where a definition of `owner` writes it, at
 * `path`. A definition names its own entity by the role of its kind (`node`,
 * `edge`, `ego`), so the name of a value of any other role reads nothing here;
 * it is refused where the definition is checked.
 */
const nameReads = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
  name: string,
  path: Path,
): DefinitionRead[] => {
  const parsed = parseDynamicValueName(name);
  if (parsed === undefined) return [];
  const read = { path, presenceOnly: false };
  switch (parsed.kind) {
    case 'attribute': {
      const subject = subjectOf(owner);
      return subject?.entity === parsed.role
        ? [{ ...read, kind: 'attribute', subject, id: parsed.variableId }]
        : [];
    }
    case 'dynamicAttribute':
      return owner.entity === parsed.role
        ? [
            {
              ...read,
              kind: 'definition',
              ref: { owner, kind: 'dynamicAttribute', id: parsed.id },
            },
          ]
        : [];
    case 'interviewDynamicAttribute':
      return [
        {
          ...read,
          kind: 'definition',
          ref: {
            owner: { entity: 'interview' },
            kind: 'dynamicAttribute',
            id: parsed.id,
          },
        },
      ];
    case 'function':
      return [
        { ...read, kind: 'definition', ref: functionRef(owner, parsed.id) },
      ];
    case 'label':
      return owner.entity === 'node' && parsed.role === 'node'
        ? [{ ...read, kind: 'definition', ref: labelRef(owner.type) }]
        : [];
    case 'condition': {
      const condition = entryOf(
        ownerDefinitionOf(codebook, owner)?.conditions,
        parsed.conditionId,
      );
      return (condition?.rules ?? []).flatMap((rule, index) =>
        ruleReads(codebook, owner, rule, [
          ...ownerPath(owner),
          'conditions',
          parsed.conditionId,
          'rules',
          index,
        ]),
      );
    }
    case 'intrinsic':
    case 'contextual':
    default:
      return [];
  }
};

/** What the use of a function `id` of `owner` reads. */
const functionReads = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
  id: string,
): DefinitionRead[] => {
  const definition = ownerDefinitionOf(codebook, owner);
  const use = entryOf(definition?.functions, id);
  if (use === undefined) return [];
  const path = [...ownerPath(owner), 'functions', id];
  const read = { path, presenceOnly: false };
  const reads: DefinitionRead[] = functionInputs(use).flatMap((input) =>
    nameReads(codebook, owner, input.name, [...path, ...input.path, 'value']),
  );
  const nodeType = owner.entity === 'node' ? owner.type : undefined;
  switch (use.function) {
    case 'findAttribute': {
      if (nodeType === undefined) break;
      const variables = entryOf(codebook.node, nodeType)?.variables ?? {};
      const { search } = use;
      // The answer that a search is taken from decides which attribute it
      // finds, so any text attribute may be read.
      const looked =
        'value' in search
          ? Object.keys(variables).filter(
              (variableId) => variables[variableId]?.type === 'text',
            )
          : findAttributeCandidates(search, variables);
      const subject = { entity: 'node', type: nodeType } as const;
      for (const variableId of looked) {
        reads.push({ ...read, kind: 'attribute', subject, id: variableId });
      }
      break;
    }
    case 'nodeNumber':
      if (nodeType !== undefined) {
        reads.push({ ...read, kind: 'nodeNumber', type: nodeType });
      }
      break;
    case 'numberOfNodes':
      reads.push({ ...read, kind: 'nodeCount', type: use.nodeType });
      break;
    case 'today':
    case 'yearsSince':
      reads.push({ ...read, kind: 'today' });
      break;
    case 'firstLetters':
    case 'initials':
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
    case 'average':
      break;
  }
  return reads;
};

/**
 * What one definition reads directly, in the order in which it is written: the
 * values that it names, and what the rules of the conditions that it names
 * compare. A definition that does not exist reads nothing.
 */
export const definitionReads = (
  codebook: ValuesCodebook,
  { owner, kind, id }: DefinitionRef,
): readonly DefinitionRead[] => {
  if (kind === 'function') return functionReads(codebook, owner, id);
  const definition = ownerDefinitionOf(codebook, owner);
  const [stored, path] =
    kind === 'label'
      ? [definition?.label, [...ownerPath(owner), 'label']]
      : [
          entryOf(definition?.dynamicAttributes, id),
          [...ownerPath(owner), 'dynamicAttributes', id],
        ];
  return writtenNames(stored).flatMap((written) =>
    nameReads(codebook, owner, written.name, [...path, ...written.path]),
  );
};

const refKey = ({ owner, kind, id }: DefinitionRef): string =>
  JSON.stringify([...ownerPath(owner), kind, id]);

/** What a read reads, wherever and however it does so. */
const readKey = (read: DefinitionRead): string => {
  switch (read.kind) {
    case 'attribute': {
      const { subject } = read;
      return JSON.stringify([
        read.kind,
        subject.entity,
        subject.entity === 'ego' ? null : subject.type,
        read.id,
      ]);
    }
    case 'definition':
      return JSON.stringify([read.kind, refKey(read.ref)]);
    case 'nodeNumber':
    case 'nodeCount':
    case 'edges':
      return JSON.stringify([read.kind, read.type]);
    case 'today':
    default:
      return JSON.stringify([read.kind]);
  }
};

/**
 * Every read of `start`, followed through the definitions that it names, at
 * any depth. Each value is listed once, in the order in which it is reached.
 * Everything below a presence-only read is presence-only; a value reached both
 * ways is listed as one read that is not.
 */
export const readsReachedFrom = (
  codebook: ValuesCodebook,
  start: readonly DefinitionRead[],
): readonly DefinitionRead[] => {
  const reached = new Map<string, DefinitionRead>();
  const pending = [...start];
  for (let read = pending.shift(); read !== undefined; read = pending.shift()) {
    const key = readKey(read);
    const known = reached.get(key);
    // A value that was reached only by a test of its presence is followed
    // again once something reads the value itself.
    if (known !== undefined && (read.presenceOnly || !known.presenceOnly)) {
      continue;
    }
    reached.set(key, read);
    if (read.kind !== 'definition') continue;
    const { presenceOnly } = read;
    for (const next of definitionReads(codebook, read.ref)) {
      pending.push(presenceOnly ? { ...next, presenceOnly } : next);
    }
  }
  return [...reached.values()];
};

/** Everything that a definition reads, directly or through others. */
const readsOf = (codebook: ValuesCodebook, ref: DefinitionRef) =>
  readsReachedFrom(codebook, definitionReads(codebook, ref));

const reachesDefinition = (
  codebook: ValuesCodebook,
  from: DefinitionRef,
  to: DefinitionRef,
): boolean => {
  const key = refKey(to);
  return readsOf(codebook, from).some(
    (read) => read.kind === 'definition' && refKey(read.ref) === key,
  );
};

/**
 * Whether the definition `from` may read `to` without reading itself: `to` is
 * not `from`, and does not read it, directly or through others.
 */
export const definitionMayRead = (
  codebook: ValuesCodebook,
  from: DefinitionRef,
  to: DefinitionRef,
): boolean =>
  refKey(from) !== refKey(to) && !reachesDefinition(codebook, to, from);

/** Every dynamic attribute, in the order of the codebook's owners. */
const dynamicAttributesOf = (codebook: ValuesCodebook) =>
  definitionOwnersOf(codebook).flatMap((owner) =>
    Object.entries(
      ownerDefinitionOf(codebook, owner)?.dynamicAttributes ?? {},
    ).map(([id, { name }]) => ({ owner, id, name })),
  );

/**
 * The dynamic attributes that make a read for which `reads` is true, directly
 * or through others.
 */
export const dynamicAttributesReading = (
  codebook: ValuesCodebook,
  reads: (read: DefinitionRead) => boolean,
): readonly Readonly<{ owner: DefinitionOwner; id: string; name: string }>[] =>
  dynamicAttributesOf(codebook).filter(({ owner, id }) =>
    readsOf(codebook, { owner, kind: 'dynamicAttribute', id }).some(reads),
  );

const isEncryptedAttribute = (
  codebook: ValuesCodebook,
  subject: ResolvedSubject,
  id: string,
): boolean => {
  const owner =
    subject.entity === 'ego'
      ? codebook.ego
      : entryOf<ValuesOwner>(codebook[subject.entity], subject.type);
  const variable = entryOf(owner?.variables, id);
  return variable?.encrypted === true;
};

/**
 * Whether a definition reads the answer to an encrypted attribute, directly or
 * through others. One that only tests whether there is an answer does not read
 * the answer.
 */
export const dynamicAttributeReadsEncrypted = (
  codebook: ValuesCodebook,
  ref: DefinitionRef,
): boolean =>
  readsOf(codebook, ref).some(
    (read) =>
      read.kind === 'attribute' &&
      !read.presenceOnly &&
      isEncryptedAttribute(codebook, read.subject, read.id),
  );

/**
 * Whether the attribute that a rule names (`resolveRuleAttribute`) is
 * encrypted, or is a dynamic attribute that reads the answer to an encrypted
 * one. A rule can then only test whether it has an answer.
 */
export const ruleAttributeEncrypted = (
  codebook: ValuesCodebook,
  rule: Pick<FilterRule, 'type' | 'options'>,
): boolean => {
  const attribute = resolveRuleAttribute(codebook, rule);
  if (attribute === undefined || attribute.kind === 'layout') return false;
  const entity = rule.type;
  if (entity === 'function') return false;
  const type = 'type' in rule.options ? rule.options.type : undefined;
  const owner: DefinitionOwner | undefined =
    entity === 'ego' || entity === 'interview'
      ? { entity }
      : type === undefined
        ? undefined
        : { entity, type };
  if (owner === undefined) return false;
  if (attribute.kind === 'dynamicAttribute') {
    const ref = { owner, kind: 'dynamicAttribute', id: attribute.id } as const;
    return dynamicAttributeReadsEncrypted(codebook, ref);
  }
  const subject = subjectOf(owner);
  return (
    subject !== undefined &&
    isEncryptedAttribute(codebook, subject, attribute.id)
  );
};

/**
 * How `ref` reads itself, by one of the shortest ways: the definitions through
 * which it does, from the first that it reads to the last, and where it reads
 * the first of them (`at`). Undefined when it does not read itself.
 */
const wayBackTo = (
  codebook: ValuesCodebook,
  ref: DefinitionRef,
): Readonly<{ at: Path; way: readonly DefinitionRef[] }> | undefined => {
  const target = refKey(ref);
  const visited = new Set<string>();
  const pending: {
    from: DefinitionRef;
    at?: Path;
    way: readonly DefinitionRef[];
  }[] = [{ from: ref, way: [] }];
  for (let next = pending.shift(); next; next = pending.shift()) {
    for (const read of definitionReads(codebook, next.from)) {
      if (read.kind !== 'definition') continue;
      const key = refKey(read.ref);
      const at = next.at ?? read.path;
      if (key === target) return { at, way: next.way };
      if (visited.has(key)) continue;
      visited.add(key);
      pending.push({ from: read.ref, at, way: [...next.way, read.ref] });
    }
  }
  return undefined;
};

/** What a cycle calls each dynamic attribute and Label; a function has no name. */
const calledInCycle = (
  codebook: ValuesCodebook,
  { owner, kind, id }: DefinitionRef,
): string | undefined => {
  const definition = ownerDefinitionOf(codebook, owner);
  if (kind === 'label') {
    return `the label of the node type "${definition?.name ?? ('type' in owner ? owner.type : '')}"`;
  }
  const name =
    kind === 'dynamicAttribute'
      ? entryOf(definition?.dynamicAttributes, id)?.name
      : undefined;
  return name === undefined ? undefined : `"${name}"`;
};

/**
 * The cycle through which a dynamic attribute or a Label reads itself, directly
 * or through others: the message, and where the definition reads the first of
 * them (`at`, from the codebook). Undefined when it does not read itself.
 */
export const definitionCycleOf = (
  codebook: ValuesCodebook,
  ref: DefinitionRef,
): Readonly<{ at: Path; message: string }> | undefined => {
  const found = wayBackTo(codebook, ref);
  if (found === undefined) return undefined;
  const name = calledInCycle(codebook, ref) ?? '';
  const through = found.way
    .map((each) => calledInCycle(codebook, each))
    .find((each) => each !== undefined);
  return {
    at: found.at,
    message: `${
      ref.kind === 'label'
        ? `T${name.slice(1)}`
        : `The dynamic attribute ${name}`
    } reads itself${through === undefined ? '' : ` through ${through}`}.`,
  };
};

/**
 * Every dynamic attribute or Label that reads itself, directly or through
 * others, with its path in the codebook. Definitions that read each other are
 * reported once, at the first dynamic attribute among them, or at the Label
 * where there is none. Functions that read only each other are not reported
 * here: they are problems of those functions.
 */
export const findDefinitionCycles = (
  codebook: ValuesCodebook,
): readonly Readonly<{ path: Path; message: string }>[] => {
  const refs: DefinitionRef[] = [
    ...dynamicAttributesOf(codebook).map(
      ({ owner, id }) => ({ owner, kind: 'dynamicAttribute', id }) as const,
    ),
    ...Object.entries(codebook.node ?? {}).flatMap(([type, definition]) =>
      definition.label === undefined ? [] : [labelRef(type)],
    ),
  ];
  const reported: DefinitionRef[] = [];
  return refs.flatMap((ref) => {
    const cycle = definitionCycleOf(codebook, ref);
    if (
      cycle === undefined ||
      reported.some(
        (other) =>
          reachesDefinition(codebook, ref, other) &&
          reachesDefinition(codebook, other, ref),
      )
    ) {
      return [];
    }
    reported.push(ref);
    return [
      {
        path: [
          ...ownerPath(ref.owner),
          ...(ref.kind === 'label' ? ['label'] : ['dynamicAttributes', ref.id]),
        ],
        message: cycle.message,
      },
    ];
  });
};
