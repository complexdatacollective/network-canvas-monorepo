import { isEqual } from 'es-toolkit';

import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import { NODE_TYPE_SORT_KEY } from '@codaco/protocol-validation';

/**
 * Everything a stage keeps when its subject changes.
 *
 * Every other key is configuration ABOUT the subject — prompts naming its
 * variables, panels filtering its type, forms listing its attributes — and
 * carrying any of it across to a different type leaves the stage referring to
 * variables that type does not have. The list is the one Architect has always
 * used, so a protocol edited in either tool loses and keeps the same things:
 * the stage's identity and name, the notes for the interviewer, and a
 * roster's panel title, which is prose about the task
 * rather than about the type. The words a stage shows participants
 * (`minNodesNotice`, `outsideAreasLabel`, a Family Pedigree's `wording` and
 * the rest) are prose the same way, and Network Canvas seeds them on every new
 * stage: a seeded message is not configuration, so choosing a type must not
 * ask to discard it.
 */
export const SUBJECT_INDEPENDENT_FIELDS: readonly string[] = Object.freeze([
  'id',
  'type',
  'label',
  'interviewScript',
  'panelTitle',
  'subject',
  'allAddedNotice',
  'maxNodesNotice',
  'minNodesNotice',
  'unnamedLabel',
  'addNamePlaceholder',
  'unplacedNodesNotice',
  'outsideAreasLabel',
  // The words a canvas shows its participant: the headings of its panels.
  // Prose about the canvas, which a subject change keeps, the same as a
  // roster's panel title.
  'groupsHeading',
  'attributesHeading',
  'linksHeading',
  'conditionText',
  'wording',
]);

/**
 * Prose a stage keeps INSIDE a key that otherwise describes the subject, by
 * that key: the Family Pedigree's name question sits beside the attributes
 * its `nodeConfiguration` binds. It is about the task, like the keys above,
 * so a subject change keeps it while the attributes around it go.
 */
export const SUBJECT_INDEPENDENT_PARTS: Readonly<
  Record<string, readonly string[]>
> = Object.freeze({ nodeConfiguration: ['nameField'] });

const isRecord = (value: unknown): value is Record<string, FieldValue> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The subject-independent parts `held` has under `key`, if any. */
const keptPartsOf = (
  key: string,
  held: unknown,
): Record<string, FieldValue> | undefined => {
  const parts = SUBJECT_INDEPENDENT_PARTS[key];
  if (parts === undefined || !isRecord(held)) return undefined;
  const kept = Object.fromEntries(
    parts.flatMap((part) =>
      held[part] === undefined ? [] : [[part, held[part]]],
    ),
  );
  return Object.keys(kept).length === 0 ? undefined : kept;
};

/**
 * What each subject-dependent key becomes: the interface's own default for it,
 * or nothing at all.
 *
 * `undefined` means the key is REMOVED rather than emptied. Absence is how the
 * protocol schema spells "this stage does not do this"; an empty object or an
 * empty list is a configured capability with its contents missing, and the
 * schema refuses those.
 */
export type SubjectReset = Readonly<{
  key: string;
  value: FieldValue | undefined;
}>;

/**
 * Every key a subject change invalidates, from all four places one can be
 * hiding.
 *
 * The form's own values cover what is on screen. The committed draft covers a
 * section the researcher has never opened — a collapsed capability contributes
 * nothing to the form's values while still holding configuration that belongs
 * to the old subject. The form's PARKED values cover a key that is in neither:
 * a control the researcher answered in this session and that has since
 * unmounted is not a registered field any more and was never committed, and
 * the submission replays it on purpose. The template covers a key none of them
 * has yet, which the interface nevertheless expects a stage of this type to
 * carry.
 *
 * The caller supplies the first three; see `useResetStageOnSubjectChange`,
 * which is where a parked path is reduced to the stage key it belongs to.
 * `heldAt` reads what the stage holds at a key, so that the parts of it a
 * subject change keeps (`SUBJECT_INDEPENDENT_PARTS`) are carried into its
 * reset value.
 */
export function subjectDependentResets(
  presentKeys: Iterable<string>,
  template: Readonly<Record<string, FieldValue>>,
  heldAt: (key: string) => unknown = () => undefined,
): SubjectReset[] {
  const keys = new Set<string>([...presentKeys, ...Object.keys(template)]);
  return [...keys]
    .filter((key) => !SUBJECT_INDEPENDENT_FIELDS.includes(key))
    .toSorted()
    .map((key) => {
      const kept = keptPartsOf(key, heldAt(key));
      if (kept === undefined) return { key, value: template[key] };
      const fallback = template[key];
      return {
        key,
        value: { ...(isRecord(fallback) ? fallback : {}), ...kept },
      };
    });
}

/**
 * The paths a subject change would lose under `key`: the key itself, or,
 * where it holds subject-independent parts (`SUBJECT_INDEPENDENT_PARTS`),
 * each of its other parts.
 */
export function subjectDependentPaths(key: string, held: unknown): string[] {
  const parts = SUBJECT_INDEPENDENT_PARTS[key];
  if (parts === undefined) return [key];
  if (!isRecord(held)) return [];
  return Object.keys(held)
    .filter((part) => !parts.includes(part))
    .map((part) => `${key}.${part}`);
}

/** Whether `row` is about a type in `types`, by its own `type`. */
const isAboutOneOf = (row: unknown, types: readonly string[]): boolean =>
  isRecord(row) && typeof row.type === 'string' && types.includes(row.type);

/**
 * One highlight entry or sort rule once the node types in `removed` are no
 * longer shown and the stage shows `after`. An entry or rule about a removed
 * type goes. A rule that sorts by node type loses each removed type from its
 * order, and goes when its order is left empty or when the stage is left
 * showing one type.
 */
const fitRow = (
  row: unknown,
  removed: readonly string[],
  after: readonly string[] | undefined,
): unknown[] => {
  if (isAboutOneOf(row, removed)) return [];
  if (
    !isRecord(row) ||
    row.property !== NODE_TYPE_SORT_KEY ||
    !Array.isArray(row.order)
  ) {
    return [row];
  }
  const order = row.order.filter(
    (type) => typeof type !== 'string' || !removed.includes(type),
  );
  if (order.length === 0 || (after !== undefined && after.length <= 1)) {
    return [];
  }
  return order.length === row.order.length ? [row] : [{ ...row, order }];
};

const isString = (value: unknown): value is string => typeof value === 'string';

/**
 * Sort rules once the node types in `removed` are no longer among the types
 * that they sort and the types left are `after` (see `fitRow`), or
 * `undefined` when nothing changes.
 */
export const fitSortRulesToNodeTypes = (
  rows: unknown,
  removed: readonly string[],
  after: readonly string[],
): Record<string, FieldValue>[] | undefined => {
  if (!Array.isArray(rows)) return undefined;
  const kept = rows
    .flatMap((row) => fitRow(row, removed, after))
    .filter(isRecord);
  return isEqual(kept, rows) ? undefined : kept;
};

/** The keys of a One-to-Many Dyad Census prompt that list node types. */
type OneToManyTypeKey = 'focalTypes' | 'listedTypes';
const ONE_TO_MANY_TYPE_KEYS: readonly OneToManyTypeKey[] = [
  'focalTypes',
  'listedTypes',
];

/**
 * A stage's prompts once the node types in `removed` are no longer shown and
 * the stage shows `after`: the highlight entries and sort rules about a
 * removed type removed, and each removed type taken out of a rule that sorts
 * by node type (see `fitRow`). A type that is added is not put into such a
 * rule, because a type that the rule does not list sorts after the types that
 * it lists. A list left empty goes, because absence is how the schema spells
 * "none". A removed type is also taken out of the focal and the listed node
 * types of a One-to-Many Dyad Census prompt, and an added type is not put
 * into them.
 *
 * `undefined` when nothing in the prompts changes, so a caller writes nothing.
 */
export function fitPromptsToNodeTypes(
  prompts: unknown,
  removed: readonly string[],
  after?: readonly string[],
): Record<string, FieldValue>[] | undefined {
  if (!Array.isArray(prompts)) return undefined;
  const records = prompts.filter(isRecord);
  // A list holding anything but prompts is not one this can rewrite safely.
  if (records.length !== prompts.length) return undefined;
  let changed = false;
  const fitted = records.map((prompt) => {
    const next: Record<string, FieldValue> = { ...prompt };
    for (const key of [
      'highlight',
      'sortOrder',
      'bucketSortOrder',
      'binSortOrder',
    ]) {
      const rows = prompt[key];
      if (!Array.isArray(rows)) continue;
      const kept = rows.flatMap((row) => fitRow(row, removed, after));
      if (isEqual(kept, rows)) continue;
      changed = true;
      if (kept.length === 0) delete next[key];
      else next[key] = kept;
    }
    for (const key of ONE_TO_MANY_TYPE_KEYS) {
      const types = prompt[key];
      if (!Array.isArray(types)) continue;
      const kept = types.filter(
        (type) => !isString(type) || !removed.includes(type),
      );
      if (kept.length === types.length) continue;
      changed = true;
      next[key] = kept;
    }
    return next;
  });
  return changed ? fitted : undefined;
}

/**
 * A Narrative stage's presets once the node types in `removed` are no longer
 * shown and the stage shows `after`: each highlight entry loses its attributes
 * about a removed type, an entry left with none goes, and a highlight list
 * left empty goes. A grouping attribute goes once the stage shows several
 * types, because groups are drawn from one type's attribute. An added type
 * needs nothing stored: the preset editor offers each entry an empty picker
 * for every type the stage shows.
 *
 * `undefined` when nothing in the presets changes, so a caller writes nothing.
 */
export function fitPresetsToNodeTypes(
  presets: unknown,
  removed: readonly string[],
  after: readonly string[],
): Record<string, FieldValue>[] | undefined {
  if (!Array.isArray(presets)) return undefined;
  const records = presets.filter(isRecord);
  if (records.length !== presets.length) return undefined;
  let changed = false;
  const fitted = records.map((preset) => {
    const next: Record<string, FieldValue> = { ...preset };
    if (after.length > 1 && 'groupVariable' in preset) {
      changed = true;
      delete next.groupVariable;
    }
    const entries = preset.highlight;
    if (!Array.isArray(entries)) return next;
    const kept = entries.flatMap((entry) => {
      if (!isRecord(entry) || !Array.isArray(entry.attributes)) return [entry];
      const attributes = entry.attributes.filter(
        (attribute) => !isAboutOneOf(attribute, removed),
      );
      if (attributes.length === entry.attributes.length) return [entry];
      changed = true;
      return attributes.length === 0 ? [] : [{ ...entry, attributes }];
    });
    if (kept.length === 0) delete next.highlight;
    else next.highlight = kept;
    return next;
  });
  return changed ? fitted : undefined;
}

/** Whether the presets say anything about `type` that removing it would lose. */
export const presetsDescribeNodeType = (
  presets: unknown,
  type: string,
): boolean =>
  Array.isArray(presets) &&
  presets.some(
    (preset) =>
      isRecord(preset) &&
      Array.isArray(preset.highlight) &&
      preset.highlight.some(
        (entry) =>
          isRecord(entry) &&
          Array.isArray(entry.attributes) &&
          entry.attributes.some((attribute) => isAboutOneOf(attribute, [type])),
      ),
  );

/** Whether the prompts say anything about `type` that removing it would lose. */
export const promptsDescribeNodeType = (
  prompts: unknown,
  type: string,
): boolean => fitPromptsToNodeTypes(prompts, [type]) !== undefined;

/**
 * Whether a prompt names `type` as one of its focal or its listed node types.
 */
export const promptsNameOneToManyType = (
  prompts: unknown,
  type: string,
): boolean =>
  Array.isArray(prompts) &&
  prompts.some(
    (prompt) =>
      isRecord(prompt) &&
      ONE_TO_MANY_TYPE_KEYS.some((key) => {
        const types = prompt[key];
        return Array.isArray(types) && types.includes(type);
      }),
  );

/**
 * The focal and the listed node types of a One-to-Many Dyad Census prompt
 * that its edge type leaves with nothing at the other end.
 */
type OneToManyTypesWithoutPartner = (
  prompt: Readonly<{
    edgeType: string;
    focalTypes: readonly string[];
    listedTypes: readonly string[];
    focalRole: 'source' | 'target';
  }>,
) => Readonly<{ focal: readonly string[]; listed: readonly string[] }>;

/**
 * Whether removing `type` from a One-to-Many Dyad Census stage leaves
 * `prompt`, which creates `edgeType`, with no focal or no listed node types,
 * or with a focal or listed node type that could be connected to a type at
 * the other end before the removal and cannot after it.
 */
const removalBreaksOneToManyTypes = (
  prompt: Record<string, FieldValue>,
  edgeType: string,
  type: string,
  withoutPartner: OneToManyTypesWithoutPartner,
): boolean => {
  const typesAt = (key: OneToManyTypeKey) => {
    const types = prompt[key];
    return Array.isArray(types) ? types.filter(isString) : [];
  };
  const before: Parameters<OneToManyTypesWithoutPartner>[0] = {
    edgeType,
    focalTypes: typesAt('focalTypes'),
    listedTypes: typesAt('listedTypes'),
    focalRole: prompt.focalRole === 'target' ? 'target' : 'source',
  };
  const after = {
    ...before,
    focalTypes: before.focalTypes.filter((focal) => focal !== type),
    listedTypes: before.listedTypes.filter((listed) => listed !== type),
  };
  if (after.focalTypes.length === 0 || after.listedTypes.length === 0) {
    return true;
  }
  const broken = withoutPartner(before);
  const left = withoutPartner(after);
  return (
    left.focal.some((focal) => !broken.focal.includes(focal)) ||
    left.listed.some((listed) => !broken.listed.includes(listed))
  );
};

/**
 * The prompts, by position from 1, that removing `type` would leave unable to
 * do their task: a prompt that highlights only that type, and a prompt that
 * connects nodes, or a census prompt, whose edge type cannot join any pair of
 * the `remaining` types. On a One-to-Many Dyad Census stage, for which
 * `oneToManyTypesWithoutPartner` is given, also a prompt that would be left
 * with no focal or no listed node types, or with a type that has nothing to
 * be connected to (see `removalBreaksOneToManyTypes`).
 * Pruning cannot repair any of these, so the removal is refused until the
 * researcher changes those prompts.
 */
export function promptsNeedingNodeType(
  prompts: unknown,
  type: string,
  remaining: readonly string[],
  edgeTypeAllowsAnyPair: (
    edgeType: string,
    types: readonly string[],
  ) => boolean,
  oneToManyTypesWithoutPartner?: OneToManyTypesWithoutPartner,
): Readonly<{ highlight: number[]; connect: number[]; focal: number[] }> {
  const highlight: number[] = [];
  const connect: number[] = [];
  const focal: number[] = [];
  if (!Array.isArray(prompts)) return { highlight, connect, focal };
  prompts.forEach((prompt: unknown, index) => {
    if (!isRecord(prompt)) return;
    const rows = prompt.highlight;
    if (
      Array.isArray(rows) &&
      rows.length > 0 &&
      rows.every((row) => isAboutOneOf(row, [type]))
    ) {
      highlight.push(index + 1);
    }
    const edges = prompt.edges;
    // A Sociogram prompt that connects nodes names its edge type under
    // `edges`; a census prompt names it as `createEdge`.
    const create = isRecord(edges) ? edges.create : prompt.createEdge;
    if (typeof create !== 'string' || remaining.length === 0) return;
    if (!edgeTypeAllowsAnyPair(create, remaining)) {
      connect.push(index + 1);
    } else if (
      oneToManyTypesWithoutPartner !== undefined &&
      removalBreaksOneToManyTypes(
        prompt,
        create,
        type,
        oneToManyTypesWithoutPartner,
      )
    ) {
      focal.push(index + 1);
    }
  });
  return { highlight, connect, focal };
}
