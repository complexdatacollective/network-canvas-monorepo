import { isEqual } from 'es-toolkit';
import { createContext, useContext, useSyncExternalStore } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { isEmptyInterviewSection } from '@codaco/protocol-builder-core/sections/protocol-document';
import {
  parseSectionId,
  sectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';

import { optionsShapeFor } from '../codebook/variableOptions.ts';
import { parameterShapeFor } from '../codebook/variableParameters.ts';

/**
 * One codebook section as a stage edit has changed it.
 *
 * `edited` is the section as the researcher left it; `base` is the section it
 * was edited from — what the protocol held when the edit was last laid over
 * it — or `null` for a section the edit brought into being (a type the
 * researcher invented, or the ego's first attribute). The pair is what makes
 * the edit an edit rather than a copy: what changed is the difference between
 * them, and only that difference is laid over the section when the stage is
 * saved (`mergeEdit`), so whatever a collaborator changed in the meantime
 * survives.
 */
export type StagedSection = Readonly<{
  base: SectionDoc | null;
  edited: SectionDoc;
  /**
   * The values that the editor wrote on its own, where the section had none,
   * rather than values that the researcher chose (`SectionFill`): a value at
   * one of these paths fills the section only while the section has no value
   * there, and a value that a collaborator writes there meanwhile stands.
   */
  fills?: readonly SectionFill[];
}>;

/** A path to a value in a section, such as `['variables', id, 'component']`. */
export type SectionPath = readonly string[];

/**
 * A value that the editor writes on its own initiative, where the section has
 * none, at `path`: an attribute's input control, written as its default.
 * Where a collaborator writes another value at `path` meanwhile, theirs
 * stands, and with a control, so do the values written for it
 * (`CONTROL_SHAPES`).
 */
export type SectionFill = Readonly<{ path: SectionPath }>;

/** Every codebook section a stage edit has changed, by section id. */
export type StagedCodebook = Readonly<Record<string, StagedSection>>;

export const NOTHING_STAGED: StagedCodebook = Object.freeze({});

const isRecord = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * The records whose parts only mean something together, by their path in a
 * section, which a merge keeps whole. Merged key by key, one person's parts
 * and the other's would make a record neither of them wrote: the mapping a
 * type's shape is drawn from, whose attribute, kind and map go together.
 *
 * An attribute's rules are not among them. Each rule is one the researcher
 * switched on, off or changed, so they are merged rule by rule: a rule a
 * collaborator added meanwhile is kept beside the researcher's, as the editor
 * showed it to them (and a pair that no longer fits is refused when the stage
 * is saved, as a clash).
 */
const WHOLE_VALUES: readonly (readonly string[])[] = [['shape', 'dynamic']];

/**
 * The records some of whose parts are written for another part of the same
 * record, by their path in a section, with the part they are written for:
 *
 * - an attribute's control settings, whose dates are written at a date
 *   picker's resolution (`type`, which is the full date when absent; no other
 *   control has one). Settings written for another control altogether are
 *   not merged at all (`CONTROL_SHAPES`);
 * - a text pattern rule, whose hint and error message describe its regular
 *   expression.
 *
 * Their other parts are independent of one another (a Visual Analog Scale's
 * two labels, each label's languages), so they are merged key by key, and a
 * collaborator's change to a part that the researcher did not change stays.
 * Where the two sides hold different values of the part that the others are
 * written for, the parts of one side do not fit the other's, and the edit's
 * record is kept whole.
 */
const WRITTEN_FOR: readonly Readonly<{
  path: readonly string[];
  part: (record: Readonly<Record<string, unknown>>) => unknown;
}>[] = [
  {
    path: ['variables', '*', 'parameters'],
    part: (parameters) => parameters.type ?? 'full',
  },
  {
    path: ['variables', '*', 'validation', 'pattern'],
    part: (rule) => rule.regex,
  },
];

/**
 * An attribute's values that are written for its input control, by key, with
 * what gives each its shape: the control's settings (a date picker's dates
 * are not a relative date picker's days), and its options, which are a
 * boolean's two answers for a Boolean Choice, nothing at all for a Toggle,
 * and the same list for every control of a categorical or ordinal attribute.
 *
 * Where the controls of the two sides give one of these values a different
 * shape, one side's value does not fit the other's control, so it is not
 * merged: the side whose control the merged attribute has gives it whole, or
 * its absence (`controlShapedKeys`).
 */
const CONTROL_SHAPES: Readonly<
  Record<string, (type: unknown, component: unknown) => unknown>
> = {
  parameters: parameterShapeFor,
  options: optionsShapeFor,
};

/** The path of an attribute in a section. */
const ATTRIBUTE: readonly (readonly string[])[] = [['variables', '*']];

/**
 * Of an attribute at `path`, the values that the edit's control and the
 * protocol's control give different shapes (`CONTROL_SHAPES`), and the side
 * that gives them: the side whose control the merged attribute has. That is
 * the edit, where the researcher changed the control, and otherwise the
 * protocol, whose control stands (unchanged by the edit, or written over the
 * editor's default: `standing`). Null where the two controls give every value
 * the same shape.
 */
const controlShapedKeys = (
  path: readonly string[],
  from: Readonly<Record<string, unknown>>,
  edited: Readonly<Record<string, unknown>>,
  current: Readonly<Record<string, unknown>>,
  standing: readonly SectionPath[],
): Readonly<{
  keys: ReadonlySet<string>;
  side: Readonly<Record<string, unknown>>;
}> | null => {
  if (!matchesAny(ATTRIBUTE, path)) return null;
  const keys = Object.entries(CONTROL_SHAPES)
    .filter(
      ([, shapeFor]) =>
        !isEqual(
          shapeFor(edited.type, edited.component),
          shapeFor(current.type, current.component),
        ),
    )
    .map(([key]) => key);
  if (keys.length === 0) return null;
  const editChoseControl =
    !matchesAny(standing, [...path, 'component']) &&
    !isEqual(from.component, edited.component);
  return { keys: new Set(keys), side: editChoseControl ? edited : current };
};

/**
 * The records whose entries are each a change of their own, which the editor
 * writes without the record once their last entry is cleared: an attribute's
 * rules (an attribute whose last rule was switched off is written without
 * `validation`) and its control's settings (a date picker whose only date was
 * cleared is written without `parameters`). Removing one of these whole
 * removes the entries it held, not the record: a rule or a setting that a
 * collaborator added meanwhile is one the researcher never cleared, and
 * stays. What stays of the settings is merged as `WRITTEN_FOR` says, so
 * dates written at another resolution than the researcher's do not.
 */
const ENTRY_BY_ENTRY: readonly (readonly string[])[] = [
  ['variables', '*', 'validation'],
  ['variables', '*', 'parameters'],
];

const matchesAny = (
  patterns: readonly (readonly string[])[],
  path: readonly string[],
): boolean =>
  patterns.some(
    (pattern) =>
      pattern.length === path.length &&
      pattern.every((part, index) => part === '*' || part === path[index]),
  );

/**
 * Whether `edited` and `current`, at `path`, are a record of `WRITTEN_FOR`
 * with different values of the part that the others are written for.
 */
const writtenForDifferentParts = (
  path: readonly string[],
  edited: Readonly<Record<string, unknown>>,
  current: Readonly<Record<string, unknown>>,
): boolean =>
  WRITTEN_FOR.some(
    ({ path: pattern, part }) =>
      matchesAny([pattern], path) && !isEqual(part(edited), part(current)),
  );

/**
 * `edited`'s changes from `base`, laid over `current`.
 *
 * A three-way merge over plain records, key by key: a key the edit did not
 * change takes whatever `current` holds for it (including its absence), a key
 * the edit removed is removed (of an attribute's rules and of its control's
 * settings, only the entries it held: `ENTRY_BY_ENTRY`), and a key the edit changed takes the edit's
 * value — merged again where all three are records, so an attribute whose
 * name the researcher changed keeps the options a collaborator gave it. A key
 * a collaborator removed after the edit was made stays removed, edited or not:
 * an attribute or type somebody deleted is not brought back by a change made
 * to it. Anything that is not a record (a list, a string, a number), the
 * records whose parts only mean something together (`WHOLE_VALUES`), and a
 * record whose parts are written for a part that the two sides hold
 * differently (`WRITTEN_FOR`), is a value of its own, and the edit's wins
 * where both sides changed it. An attribute's values that are written for
 * controls of different shapes on the two sides come whole from the side
 * whose control the attribute keeps (`CONTROL_SHAPES`).
 *
 * At each of `standing`, `current`'s value stands, or its absence: the values
 * that a collaborator's value stands at, in place of one that the editor
 * wrote on its own initiative (`standingIn`).
 *
 * This is the rule every codebook write from a stage editor was written to:
 * each lays its change over the section "as the host holds it at the moment
 * the lock is granted" rather than over the copy it was looking at, so a
 * collaborator's change to something else is never written back out.
 */
export function mergeEdit(
  base: unknown,
  edited: unknown,
  current: unknown,
  path: readonly string[] = [],
  standing: readonly SectionPath[] = [],
): unknown {
  if (isEqual(base, edited)) return current;
  if (
    matchesAny(WHOLE_VALUES, path) ||
    !isRecord(edited) ||
    !isRecord(current) ||
    writtenForDifferentParts(path, edited, current)
  ) {
    return edited;
  }
  const from = isRecord(base) ? base : {};
  const merged: Record<string, unknown> = {};
  const keys = new Set([
    ...Object.keys(current),
    ...Object.keys(edited),
    ...Object.keys(from),
  ]);
  const controlShaped = controlShapedKeys(
    path,
    from,
    edited,
    current,
    standing,
  );
  for (const key of keys) {
    const inBase = Object.hasOwn(from, key);
    const inEdited = Object.hasOwn(edited, key);
    const inCurrent = Object.hasOwn(current, key);
    if (matchesAny(standing, [...path, key])) {
      // Written by the editor where the section had nothing, or with what it
      // wrote: what the section has now stands.
      if (inCurrent) merged[key] = current[key];
      continue;
    }
    if (controlShaped?.keys.has(key)) {
      // Written for a control that the other side's value does not fit: the
      // side whose control the attribute keeps gives it, or its absence.
      if (Object.hasOwn(controlShaped.side, key)) {
        merged[key] = controlShaped.side[key];
      }
      continue;
    }
    if (!inEdited) {
      // Never there and left alone by the edit: whatever the protocol holds.
      if (!inBase) {
        if (inCurrent) merged[key] = current[key];
        continue;
      }
      // Removed by the edit: gone, unless what it removed is a record of
      // entries (`ENTRY_BY_ENTRY`), of which only those it held go.
      const entryPath = [...path, key];
      if (inCurrent && matchesAny(ENTRY_BY_ENTRY, entryPath)) {
        const left = mergeEdit(from[key], {}, current[key], entryPath);
        if (isRecord(left) && Object.keys(left).length > 0) merged[key] = left;
      }
      continue;
    }
    if (inBase && !inCurrent) {
      // Removed by somebody else since the edit was made, changed by it or
      // not: their removal stands.
      continue;
    }
    if (inBase && isEqual(from[key], edited[key])) {
      // Unchanged by the edit: the protocol's own value stands.
      merged[key] = current[key];
      continue;
    }
    merged[key] = inCurrent
      ? mergeEdit(
          inBase ? from[key] : undefined,
          edited[key],
          current[key],
          [...path, key],
          standing,
        )
      : edited[key];
  }
  return merged;
}

/**
 * A staged section as the editor sees it now: its edit laid over what the
 * protocol currently holds.
 *
 * `undefined` for a section the edit changed and the protocol no longer
 * holds — a type a collaborator deleted takes the edits made to it with it,
 * which is what the write that was refused for the missing section did before
 * edits were staged.
 */
export function overlaySection(
  staged: StagedSection,
  current: SectionDoc | undefined,
): SectionDoc | undefined {
  if (current === undefined) {
    return staged.base === null ? staged.edited : undefined;
  }
  return mergeSection(staged, current);
}

/**
 * Where `current`'s values stand over the edit's, of `fills`: at each fill
 * where `current` has a value.
 */
const standingIn = (
  fills: readonly SectionFill[],
  current: SectionDoc,
): readonly SectionPath[] =>
  fills
    .filter(({ path }) => valueAt(current, path) !== undefined)
    .map(({ path }) => path);

/** A staged section's edit laid over a section the protocol holds (`mergeEdit`). */
export function mergeSection(
  staged: StagedSection,
  current: SectionDoc,
): SectionDoc {
  const merged = mergeEdit(
    staged.base ?? {},
    staged.edited,
    current,
    [],
    standingIn(staged.fills ?? [], current),
  );
  return isRecord(merged) ? merged : current;
}

const INTERVIEW = sectionId({ kind: 'codebookInterview' });

/**
 * The section that a staged change is laid over: `current`, the section as the
 * protocol holds it. The interview always exists, and its section is only
 * absent while it is empty, so a change to it is never one to a section that
 * is gone: every definition that the edit was made to has been deleted, and
 * what the edit added stays.
 */
export const sectionUnderEdit = (
  id: string,
  staged: StagedSection,
  current: SectionDoc | undefined,
): SectionDoc | undefined =>
  current ??
  (id === INTERVIEW && staged.base !== null
    ? Object.fromEntries(Object.keys(staged.base).map((key) => [key, {}]))
    : undefined);

/** Every section with the stage's codebook edits laid over it. */
export function overlaySections(
  staged: StagedCodebook,
  sections: Readonly<Record<string, SectionDoc>>,
): Readonly<Record<string, SectionDoc>> {
  const ids = Object.keys(staged);
  if (ids.length === 0) return sections;
  const overlaid: Record<string, SectionDoc> = { ...sections };
  for (const id of ids) {
    const entry = staged[id];
    if (entry === undefined) continue;
    const document = overlaySection(
      entry,
      sectionUnderEdit(id, entry, sections[id]),
    );
    if (document === undefined) delete overlaid[id];
    else overlaid[id] = document;
  }
  return overlaid;
}

/**
 * A codebook as its sections are kept: node and edge types and layouts by id,
 * ego, and the interview.
 */
type CodebookOfSections = Readonly<{
  node?: Readonly<Record<string, SectionDoc>>;
  edge?: Readonly<Record<string, SectionDoc>>;
  ego?: SectionDoc;
  interview?: SectionDoc;
  layouts?: Readonly<Record<string, SectionDoc>>;
}>;

/**
 * `codebook` with a stage's codebook changes laid over it, section by
 * section, as a save would leave it: what a host previewing or validating the
 * stage on screen builds its protocol with.
 *
 * Only the codebook's sections change; anything else it holds is kept as it
 * is. The result is not checked against the schema, so a reader validates the
 * protocol built from it before relying on it.
 */
export function codebookWithStaged<Codebook extends CodebookOfSections>(
  codebook: Codebook,
  staged: StagedCodebook,
): Codebook {
  if (Object.keys(staged).length === 0) return codebook;
  const sections: Record<string, SectionDoc> = {};
  for (const [typeId, definition] of Object.entries(codebook.node ?? {})) {
    sections[sectionId({ kind: 'codebookNode', typeId })] = definition;
  }
  for (const [typeId, definition] of Object.entries(codebook.edge ?? {})) {
    sections[sectionId({ kind: 'codebookEdge', typeId })] = definition;
  }
  if (codebook.ego !== undefined) {
    sections[sectionId({ kind: 'codebookEgo' })] = codebook.ego;
  }
  if (codebook.interview !== undefined) {
    sections[sectionId({ kind: 'codebookInterview' })] = codebook.interview;
  }
  for (const [layoutId, definition] of Object.entries(codebook.layouts ?? {})) {
    sections[sectionId({ kind: 'codebookLayout', layoutId })] = definition;
  }
  const node: Record<string, SectionDoc> = {};
  const edge: Record<string, SectionDoc> = {};
  const layouts: Record<string, SectionDoc> = {};
  let ego: SectionDoc | undefined;
  let interview: SectionDoc | undefined;
  for (const [id, document] of Object.entries(
    overlaySections(staged, sections),
  )) {
    const ref = parseSectionId(id);
    if (ref.kind === 'codebookNode') node[ref.typeId] = document;
    else if (ref.kind === 'codebookEdge') edge[ref.typeId] = document;
    else if (ref.kind === 'codebookEgo') ego = document;
    else if (ref.kind === 'codebookInterview') interview = document;
    else if (ref.kind === 'codebookLayout') layouts[ref.layoutId] = document;
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the codebook with sections replaced by documents the editor built; see the doc comment
  return {
    ...codebook,
    node,
    edge,
    ego,
    interview:
      interview === undefined || isEmptyInterviewSection(interview)
        ? undefined
        : interview,
    ...(codebook.layouts === undefined && Object.keys(layouts).length === 0
      ? {}
      : { layouts }),
  } as Codebook;
}

/** Why a staged write was not made. */
type StagingRefusal = 'gone' | 'readOnly';

/**
 * Lays one more change over a section the stage has (or has not yet) changed.
 *
 * The change is made to the section as the editor sees it — the protocol's
 * current section with the stage's earlier edits over it — and the result is
 * kept against the protocol's current section, so every edit the stage has
 * made to it, this one included, is the difference between the two. A change
 * that leaves the section exactly as the protocol holds it is no edit at all,
 * and the section stops being staged: a researcher who switches a rule on and
 * back off has nothing left to save or to lose.
 *
 * `missing` is the section a change to one the protocol does not hold starts
 * from, when the caller may bring it into being; without one, a missing
 * section refuses the change as `gone`. `update` may throw, which is the
 * caller's refusal and leaves the stage's edits as they were.
 *
 * `fills` are the values that this change writes on the editor's own
 * initiative, where the section has none (`StagedSection.fills`). They stay
 * fills through later changes, until a change made by the researcher writes
 * something else at one of their paths.
 */
export function stageSectionChange(
  staged: StagedCodebook,
  id: ProtocolSectionId,
  current: SectionDoc | undefined,
  update: (document: SectionDoc) => SectionDoc,
  missing?: SectionDoc,
  fills: readonly SectionFill[] = [],
): StagedCodebook | 'gone' {
  const entry = staged[id];
  const seen =
    entry === undefined
      ? current
      : overlaySection(entry, sectionUnderEdit(id, entry, current));
  const from = seen ?? missing;
  if (from === undefined) return 'gone';
  const edited = update(from);
  const { [id]: _replaced, ...rest } = staged;
  if (current !== undefined && isEqual(edited, current)) return rest;
  // The interview's section is absent while it is empty.
  if (
    current === undefined &&
    id === INTERVIEW &&
    isEmptyInterviewSection(edited)
  ) {
    return rest;
  }
  const declared = (fill: SectionFill) =>
    fills.some(({ path }) => isEqual(path, fill.path));
  const kept = [
    ...(entry?.fills ?? []).filter(
      (fill) =>
        !declared(fill) &&
        isEqual(valueAt(edited, fill.path), valueAt(from, fill.path)),
    ),
    ...fills,
  ];
  return {
    ...rest,
    [id]: {
      base: current ?? null,
      edited,
      ...(kept.length > 0 && { fills: kept }),
    },
  };
}

/** The value at `path` in `document`, or `undefined` where it has none. */
const valueAt = (document: unknown, path: SectionPath): unknown =>
  path.reduce<unknown>(
    (value, key) =>
      isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined,
    document,
  );

/**
 * What a stage editor holds of the codebook while it is open.
 *
 * Every codebook change made inside a stage editor — from the stage's own
 * sections or from a dialog opened over them — is part of the researcher's
 * edit of the stage: it is kept here rather than written, everything inside
 * the editor reads the codebook with it laid over, saving the stage writes it
 * with the stage in one revision, and cancelling the stage throws it away.
 *
 * A dialog opened inside the editor (a row of a list, an attribute's own
 * editor) changes the same store, so everything behind it — the checks its
 * save runs among them — sees what it changed; it takes a checkpoint when it
 * opens and puts it back if it is cancelled (`useStagedCodebookCheckpoint`).
 *
 * Provided by the stage editor's shell. Outside a stage editor there is none,
 * and a codebook change is written at once, as the codebook's own surfaces
 * write it.
 */
export type StagedCodebookStore = Readonly<{
  /** What the stage has changed, against the protocol as last read. */
  read: () => StagedCodebook;
  subscribe: (listener: () => void) => () => void;
  /** Whether a change may be kept: the stage is this editor's to change. */
  writable: boolean;
  /** What to say of a change that is refused as `readOnly`. */
  writeRefusal: string;
  /**
   * Lays a change over a section (see `stageSectionChange`). Refused as
   * `readOnly` while the stage is not this editor's to change.
   */
  stage: (
    id: ProtocolSectionId,
    update: (document: SectionDoc) => SectionDoc,
    missing?: SectionDoc,
    /** The values that the change fills on the editor's own initiative. */
    fills?: readonly SectionFill[],
  ) => StagingRefusal | undefined;
  /**
   * Puts back what an earlier `read` answered — a cancelled dialog's undo —
   * or `NOTHING_STAGED` once a save has written the changes.
   */
  restore: (checkpoint: StagedCodebook) => void;
}>;

export const StagedCodebookContext = createContext<
  StagedCodebookStore | undefined
>(undefined);

/** The open stage editor's codebook store, or `undefined` outside one. */
export function useStagedCodebookStore(): StagedCodebookStore | undefined {
  return useContext(StagedCodebookContext);
}

const noSubscription = () => () => undefined;
const readNothing = () => NOTHING_STAGED;

/**
 * The codebook changes the open stage editor is holding, subscribed;
 * nothing outside a stage editor.
 */
export function useStagedCodebook(): StagedCodebook {
  const store = useContext(StagedCodebookContext);
  return useSyncExternalStore(
    store?.subscribe ?? noSubscription,
    store?.read ?? readNothing,
  );
}
