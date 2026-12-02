import type { Conditions } from './conditions.ts';
import {
  nodeLabelDefinition,
  defaultNodeLabelValueNames,
} from './default-node-label.ts';
import {
  codebookDefinitionsOf,
  dynamicAttributeValueNames,
  type Label,
} from './dynamic-attributes.ts';
import {
  type DynamicValueRole,
  dynamicValueNameFor,
  type ParsedDynamicValuePath,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import { functionInputs, type Functions } from './functions.ts';

/**
 * What of a codebook entity type its text is read from: its Label (a node
 * type's), its other dynamic attributes, read leniently, and the conditions
 * and functions that their text names.
 */
export type TextReadsDefinition = Readonly<{
  label?: Label | undefined;
  dynamicAttributes?: unknown;
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
}>;

/** The codebook entity types whose text a walk of what text reads enters. */
export type TextReadsCodebook = Readonly<{
  ego?: TextReadsDefinition | undefined;
  node?: Readonly<Record<string, TextReadsDefinition>> | undefined;
  edge?: Readonly<Record<string, TextReadsDefinition>> | undefined;
}>;

/**
 * Where text that names values is written, which decides what its names
 * name:
 * - `stage`, text outside the codebook (a stage's), with the conditions and
 *   functions declared beside it. A name of a role's dynamic attribute names
 *   that dynamic attribute of whichever entity type is on screen in the role,
 *   so of any type of that kind. The label of each node on screen is given by
 *   what shows the node (`DynamicValueEntities.labels` in the interview), so
 *   `<role>_label` here reads nothing of the codebook. Each `stage` object
 *   that starts name is a place of its own, so give one object for each
 *   stage: the ids of conditions and functions are unique only within their
 *   owner.
 * - `codebook`, the text of a codebook entity type's Label or other dynamic
 *   attribute, which reads only its own entity (by the role `self`), and the
 *   conditions and functions that the entity type declares.
 */
export type TextReadPlace =
  | Readonly<{
      kind: 'stage';
      conditions?: Conditions | undefined;
      functions?: Functions | undefined;
    }>
  | Readonly<{ kind: 'codebook'; entity: 'ego' }>
  | Readonly<{ kind: 'codebook'; entity: 'node' | 'edge'; type: string }>;

/** A name that text reads, with where it is read. */
export type TextReadStart = Readonly<{ name: string; place: TextReadPlace }>;

/**
 * One value that text reads: its name, as the text that names it writes it,
 * and the conditions and functions of the place that names it, which a
 * condition or function it names is one of.
 */
export type TextRead = Readonly<{
  name: string;
  parsed: ParsedDynamicValuePath;
  conditions: Conditions;
  functions: Functions;
}>;

type Owner = Readonly<{
  key: string;
  self: 'ego' | 'node' | 'edge';
  definition: TextReadsDefinition;
}>;

/** A place as the walk reads names in it. */
type Place = Readonly<{
  key: string;
  conditions: Conditions;
  functions: Functions;
  /** The entity types whose definitions a name of `role` names here. */
  ownersOf: (role: DynamicValueRole) => readonly Owner[];
  /** Whether `<role>_label` here is given rather than read from the codebook. */
  labelsGiven: boolean;
}>;

const NO_CONDITIONS: Conditions = {};
const NO_FUNCTIONS: Functions = {};
const NO_OWNERS: readonly Owner[] = [];

const ownersOfKind = (
  codebook: TextReadsCodebook | undefined,
  entity: 'node' | 'edge',
): readonly Owner[] =>
  Object.entries(codebook?.[entity] ?? {}).map(([type, definition]) => ({
    key: `${entity} ${type}`,
    self: entity,
    definition,
  }));

const ownerPlace = (
  owner: Owner,
  conditions: Conditions | undefined,
  functions: Functions | undefined,
  key: string = owner.key,
): Place => ({
  key,
  conditions: conditions ?? NO_CONDITIONS,
  functions: functions ?? NO_FUNCTIONS,
  ownersOf: (role) => (role === owner.self ? [owner] : NO_OWNERS),
  labelsGiven: false,
});

const placeOf = (
  place: TextReadPlace,
  codebook: TextReadsCodebook | undefined,
  stageKey: string,
): Place | undefined => {
  if (place.kind === 'stage') {
    const ego: readonly Owner[] =
      codebook?.ego === undefined
        ? NO_OWNERS
        : [{ key: 'ego', self: 'ego', definition: codebook.ego }];
    const nodes = ownersOfKind(codebook, 'node');
    const edges = ownersOfKind(codebook, 'edge');
    return {
      key: stageKey,
      conditions: place.conditions ?? NO_CONDITIONS,
      functions: place.functions ?? NO_FUNCTIONS,
      ownersOf: (role) =>
        role === 'ego' ? ego : role === 'edge' ? edges : nodes,
      labelsGiven: true,
    };
  }
  const definition =
    place.entity === 'ego'
      ? codebook?.ego
      : codebook?.[place.entity]?.[place.type];
  if (definition === undefined) return undefined;
  const owner: Owner =
    place.entity === 'ego'
      ? { key: 'ego', self: 'ego', definition }
      : {
          key: `${place.entity} ${place.type}`,
          self: place.entity,
          definition,
        };
  return ownerPlace(owner, definition.conditions, definition.functions);
};

/**
 * Everything that text reads, starting from the names in `starts`, each
 * read where it is written, and following each the way the interview reads
 * it: a condition through the functions its rules compare; a function
 * through every value that its parameters read; a dynamic attribute through its
 * text, in every language, read where its entity type's text is; and a
 * node's Label through its node type's Label (`nodeLabelDefinition`), which
 * is the type's own text, read so too, or the default Label, which reads its
 * fixed definitions (Find attribute (name) and (label), the conditions on
 * them, and Node number). The one walk of what text reads: every decision
 * of what to supply text with, or of what it depends on, follows names
 * through it.
 *
 * Each value is listed once for each place that reads it, in the order it
 * is reached; the names of dynamic attributes and Labels that are followed
 * are listed too. A name that names nothing declared reads nothing more. A
 * codebook entity type's own Label or dynamic attribute that shows itself is
 * followed once.
 */
export const textReads = (
  starts: readonly TextReadStart[],
  codebook: TextReadsCodebook | undefined,
): readonly TextRead[] => {
  const reads: TextRead[] = [];
  const visited = new Set<string>();
  const pending: { name: string; place: Place }[] = [];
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
    if (resolved !== undefined) pending.push({ name, place: resolved });
  }
  while (pending.length > 0) {
    const next = pending.shift();
    if (next === undefined) continue;
    const { name, place } = next;
    const key = `${place.key}\u0000${name}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const parsed = parseDynamicValueName(name);
    if (parsed === undefined) continue;
    reads.push({
      name,
      parsed,
      conditions: place.conditions,
      functions: place.functions,
    });
    const read = (names: readonly string[], where: Place) => {
      for (const shown of names) pending.push({ name: shown, place: where });
    };
    switch (parsed.kind) {
      case 'condition': {
        const condition = Object.hasOwn(place.conditions, parsed.conditionId)
          ? place.conditions[parsed.conditionId]
          : undefined;
        for (const rule of condition?.rules ?? []) {
          if (rule.type !== 'function') continue;
          read(
            [
              dynamicValueNameFor({
                kind: 'function',
                id: rule.options.function,
              }),
            ],
            place,
          );
        }
        break;
      }
      case 'function': {
        const use = Object.hasOwn(place.functions, parsed.id)
          ? place.functions[parsed.id]
          : undefined;
        if (use !== undefined) {
          read(
            functionInputs(use).map((input) => input.name),
            place,
          );
        }
        break;
      }
      case 'dynamicAttribute': {
        for (const owner of place.ownersOf(parsed.role)) {
          const definitions = codebookDefinitionsOf(owner.definition);
          if (!Object.hasOwn(definitions, parsed.id)) continue;
          read(
            dynamicAttributeValueNames(definitions[parsed.id]),
            ownerPlace(
              owner,
              owner.definition.conditions,
              owner.definition.functions,
            ),
          );
        }
        break;
      }
      case 'label': {
        if (place.labelsGiven) break;
        for (const owner of place.ownersOf(parsed.role)) {
          if (owner.self !== 'node') continue;
          const label = nodeLabelDefinition(owner.definition);
          if (label.kind === 'default') {
            read(
              defaultNodeLabelValueNames(),
              ownerPlace(
                owner,
                label.conditions,
                label.functions,
                `${owner.key} default label`,
              ),
            );
          } else {
            read(
              dynamicAttributeValueNames(label.text),
              ownerPlace(owner, label.conditions, label.functions),
            );
          }
        }
        break;
      }
      case 'attribute':
      case 'intrinsic':
      // Network Canvas supplies a contextual value: it reads nothing.
      case 'contextual':
        break;
    }
  }
  return reads;
};

/**
 * Where the definitions of every codebook entity type's dynamic attributes
 * are read, as `textReads` starts: each by the role of its own entity, in
 * its entity type's text. Its node types' Labels are not among them: a node
 * shows its Label wherever it is, read on its own.
 */
export const codebookDynamicAttributeStarts = (
  codebook: TextReadsCodebook | undefined,
): TextReadStart[] => {
  const starts: TextReadStart[] = [];
  const add = (
    self: 'ego' | 'node' | 'edge',
    definition: TextReadsDefinition | undefined,
    place: TextReadPlace,
  ) => {
    if (definition === undefined) return;
    const definitions = codebookDefinitionsOf({
      dynamicAttributes: definition.dynamicAttributes,
    });
    for (const id of Object.keys(definitions)) {
      starts.push({
        name: dynamicValueNameFor({ kind: 'dynamicAttribute', role: self, id }),
        place,
      });
    }
  };
  add('ego', codebook?.ego, { kind: 'codebook', entity: 'ego' });
  for (const entity of ['node', 'edge'] as const) {
    for (const [type, definition] of Object.entries(codebook?.[entity] ?? {})) {
      add(entity, definition, { kind: 'codebook', entity, type });
    }
  }
  return starts;
};
