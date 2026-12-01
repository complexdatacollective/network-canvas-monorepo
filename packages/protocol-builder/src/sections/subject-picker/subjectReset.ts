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
 * The focal node types of a One-to-Many Dyad Census prompt once the node
 * types in `removed` are no longer shown and the stage shows `after`, or
 * `undefined` for a prompt that names none. A removed type goes, and the list
 * goes when the stage is left showing one type, because the editor stores
 * focal types only on a stage that shows several. A list left empty stays, so
 * that the prompt shows an error rather than making every type focal.
 *
 * `focalTypesBefore` is given for a One-to-Many Dyad Census stage: the types
 * it showed before. A prompt that names no focal types made each of them
 * focal, so when a type is added it is given those types, which keeps the
 * added type from becoming focal.
 */
const fitFocalTypes = (
  focalTypes: FieldValue | undefined,
  removed: readonly string[],
  after: readonly string[] | undefined,
  focalTypesBefore: readonly string[] | undefined,
): FieldValue | undefined => {
  if (after !== undefined && after.length <= 1) return undefined;
  if (Array.isArray(focalTypes)) {
    const kept = focalTypes.filter(
      (type) => !isString(type) || !removed.includes(type),
    );
    return kept.length === focalTypes.length ? focalTypes : kept;
  }
  if (
    focalTypesBefore === undefined ||
    after === undefined ||
    after.every((type) => focalTypesBefore.includes(type))
  ) {
    return focalTypes;
  }
  return focalTypesBefore.filter((type) => after.includes(type));
};

/**
 * A stage's prompts once the node types in `removed` are no longer shown and
 * the stage shows `after`: the highlight entries and sort rules about a
 * removed type removed, and each removed type taken out of a rule that sorts
 * by node type (see `fitRow`). A type that is added is not put into such a
 * rule, because a type that the rule does not list sorts after the types that
 * it lists. A list left empty goes, because absence is how the schema spells
 * "none". The focal node types of a One-to-Many Dyad Census prompt are
 * fitted by `fitFocalTypes`, which `focalTypesBefore` is passed to.
 *
 * `undefined` when nothing in the prompts changes, so a caller writes nothing.
 */
export function fitPromptsToNodeTypes(
  prompts: unknown,
  removed: readonly string[],
  after?: readonly string[],
  focalTypesBefore?: readonly string[],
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
    const focalTypes = fitFocalTypes(
      prompt.focalTypes,
      removed,
      after,
      focalTypesBefore,
    );
    if (!isEqual(focalTypes, prompt.focalTypes)) {
      changed = true;
      if (focalTypes === undefined) delete next.focalTypes;
      else next.focalTypes = focalTypes;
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

/** Whether a prompt names `type` as one of its focal node types. */
export const promptsNameFocalType = (prompts: unknown, type: string): boolean =>
  Array.isArray(prompts) &&
  prompts.some(
    (prompt) =>
      isRecord(prompt) &&
      Array.isArray(prompt.focalTypes) &&
      prompt.focalTypes.includes(type),
  );

/**
 * Whether a focal node of `focalType` on a One-to-Many Dyad Census prompt
 * creating `edgeType` has a node type of `types` to be asked about, with the
 * focal node at the `focalRole` end of each edge.
 */
type FocalTypeIsAskedAbout = (
  edgeType: string,
  focalType: string,
  focalRole: 'source' | 'target',
  types: readonly string[],
) => boolean;

/**
 * Whether removing `type` from a One-to-Many Dyad Census stage leaves
 * `prompt`, which creates `edgeType`, with no focal node types, or with a
 * focal node type that had a node type to be asked about before the removal
 * and has none after it. A prompt that names no focal types makes every type
 * of the stage focal.
 */
const removalBreaksFocalTypes = (
  prompt: Record<string, FieldValue>,
  edgeType: string,
  type: string,
  remaining: readonly string[],
  isAskedAbout: FocalTypeIsAskedAbout,
): boolean => {
  const before = [...remaining, type];
  const focalRole = prompt.focalRole === 'target' ? 'target' : 'source';
  const focalTypes = Array.isArray(prompt.focalTypes)
    ? prompt.focalTypes.filter(isString)
    : before;
  const focalTypesLeft = focalTypes.filter((focal) => focal !== type);
  return (
    focalTypesLeft.length === 0 ||
    focalTypesLeft.some(
      (focal) =>
        remaining.includes(focal) &&
        isAskedAbout(edgeType, focal, focalRole, before) &&
        !isAskedAbout(edgeType, focal, focalRole, remaining),
    )
  );
};

/**
 * The prompts, by position from 1, that removing `type` would leave unable to
 * do their task: a prompt that highlights only that type, and a prompt that
 * connects nodes, or a census prompt, whose edge type cannot join any pair of
 * the `remaining` types. On a One-to-Many Dyad Census stage, for which
 * `focalTypeIsAskedAbout` is given, also a prompt that would be left with no
 * focal node types, or with a focal node type that has nobody to be asked
 * about (see `removalBreaksFocalTypes`).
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
  focalTypeIsAskedAbout?: FocalTypeIsAskedAbout,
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
      focalTypeIsAskedAbout !== undefined &&
      removalBreaksFocalTypes(
        prompt,
        create,
        type,
        remaining,
        focalTypeIsAskedAbout,
      )
    ) {
      focal.push(index + 1);
    }
  });
  return { highlight, connect, focal };
}
