import { fieldElementIds } from '@codaco/fresco-ui/form/Field/fieldElements';
import { resolveFieldPath } from '@codaco/fresco-ui/form/FieldNamespace';
import type { FieldState } from '@codaco/fresco-ui/form/store/types';
import type { ObjectPath } from '@codaco/fresco-ui/form/utils/objectPath';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';

import type { SectionKey } from '../sections/sectionKeys.ts';
import type { StageSectionStatus } from '../stage-editor-contract.ts';
import {
  type SchemaProblem,
  schemaProblemSentence,
  unattributedProblemSentence,
} from './schemaProblems.ts';

/**
 * Why a section is not asking for input.
 *
 * `switchedOff` is the researcher's decision — an optional capability they
 * turned off. `unavailable` is the stage's own state: something the section
 * depends on has not been chosen yet. They are not interchangeable, and
 * neither of them describes a session that is merely read-only, where every
 * section still has real progress worth reporting.
 */
export type SectionAvailability = 'available' | 'switchedOff' | 'unavailable';

export type OutlineFieldRegistration = Readonly<{
  name: string;
  /** What the field calls itself — the name a host's problem panel uses. */
  label: string;
  /** Whether this field must hold a value for its section to be complete. */
  required: boolean;
  /**
   * Whether anything the field renders is currently marked invalid.
   *
   * Read off the page rather than from the form, because the form is not the
   * only thing that can mark a control invalid: a control that resolves its
   * own value against the rest of the protocol — a skip destination whose
   * stage has gone, a disease mapping whose attribute a collaborator deleted —
   * reports the problem itself, beside its value. The protocol refuses such a
   * value as well, so the editor's check refuses the save for it; this flag is
   * what the outline reads while the control is showing it. Without this the
   * outline told a researcher that section was finished while the control
   * inside it was showing them why it is not.
   */
  invalid: boolean;
}>;

/**
 * A problem the STAGE'S OWN SCHEMA found, addressed by its path inside the
 * stage document rather than by a form field name.
 *
 * These are the refusals a form field cannot see: a reference to a resource
 * the protocol does not have, a subject naming a type a collaborator deleted,
 * a rule the schema states about the stage as a whole. The path is what makes
 * one attributable — the section that registered a field at, above or below it
 * is the section the researcher has to go to.
 */
export type SectionValidationIssue = SchemaProblem &
  Readonly<{
    /** Relative to the stage document: `['prompts', 0, 'variable']`. */
    path: readonly (string | number)[];
    /**
     * The innermost protocol object below the stage that the problem is
     * inside, and where that object was when the problem was found. A list
     * can be reordered before the next save, so the problem follows the
     * object's id to wherever it is now (see `setObjectLocator`).
     */
    object?: Readonly<{ id: string; path: readonly (string | number)[] }>;
  }>;

/** Where the object holding `id` is in the stage draft now, if anywhere. */
export type ObjectLocator = (
  id: string,
) => readonly (string | number)[] | undefined;

/**
 * One session problem a section has to answer for, and the field that answers.
 *
 * The field is carried rather than dropped because it decides whether the
 * sentence is worth reading out: a control already showing a message beside
 * itself has said what is wrong in the vocabulary of the thing being edited,
 * and the outline saying it again underneath is two accounts of one fault. Any
 * OTHER field of the section being wrong says nothing about this problem — see
 * `stageSections.ts`, which decides this per problem rather than per section.
 */
export type OutlineSectionIssue = Readonly<{
  /** The registered name of the field that claimed this problem. */
  fieldName: string;
  /** The whole sentence, as the outline would read it out. */
  sentence: string;
}>;

export type OutlineSection = Readonly<{
  id: string;
  /** The section's stable name; see `SectionKey`. */
  sectionKey: SectionKey;
  title: string;
  availability: SectionAvailability;
  fields: readonly OutlineFieldRegistration[];
  /** Session validation problems this section's fields answer for. */
  issues: readonly OutlineSectionIssue[];
}>;

type SectionRecord = {
  id: string;
  sectionKey: SectionKey;
  title: string;
  availability: SectionAvailability;
  element: HTMLElement | null;
};

const EMPTY_SECTIONS: readonly OutlineSection[] = Object.freeze([]);
const NO_SENTENCES: readonly string[] = Object.freeze([]);
const NO_ISSUES: readonly SectionValidationIssue[] = Object.freeze([]);
const NO_FIELDS: readonly OutlineFieldRegistration[] = Object.freeze([]);

/**
 * The suffixes a field's own elements are named with, from the module that
 * owns them, so the outline cannot end up looking for a name Fresco has
 * stopped using.
 */
const FIELD_ELEMENT = fieldElementIds('');

/**
 * The fields a section has on screen, read off the section itself.
 *
 * The outline reports what the researcher can see and hear, so it asks the
 * page rather than keeping a register every field has to remember to sign: a
 * field's path, its name, and whether it must be answered are all already in
 * the markup, because a screen reader needs them too. A field that renders
 * nothing has nothing to report about, and this reports nothing about it.
 *
 * Connected fields only. `data-field-path` is written by the form, so a
 * control standing outside it — a codebook dialog's own editor, mounted over
 * the stage — belongs to no section here, which is right: the stage's own
 * validation says nothing about it.
 */
function fieldsInside(
  element: HTMLElement | null,
): readonly OutlineFieldRegistration[] {
  if (element === null) return NO_FIELDS;
  const fields: OutlineFieldRegistration[] = [];
  for (const container of element.querySelectorAll('[data-field-path]')) {
    const name = container.getAttribute('data-field-path');
    if (name === null || name === '') continue;
    fields.push({
      name,
      label: labelText(
        container.querySelector(`[id$="${FIELD_ELEMENT.label}"]`),
      ),
      required:
        container.querySelector(`[id$="${FIELD_ELEMENT.required}"]`) !== null,
      invalid: container.querySelector('[aria-invalid="true"]') !== null,
    });
  }
  return fields;
}

function labelText(label: Element | null): string {
  if (label === null) return '';
  let text = '';
  for (const node of label.childNodes) {
    if (
      node instanceof Element &&
      node.getAttribute('aria-hidden') === 'true'
    ) {
      continue;
    }
    text += node.textContent ?? '';
  }
  return text.trim();
}

const sameField = (
  field: OutlineFieldRegistration,
  other: OutlineFieldRegistration | undefined,
): boolean =>
  other !== undefined &&
  field.name === other.name &&
  field.label === other.label &&
  field.required === other.required &&
  field.invalid === other.invalid;

/**
 * A registered field's name, read back as the path it is filed under.
 *
 * Canonical parsing rather than legacy, because that is what
 * `formatObjectPath` produced when the field registered: a protocol-authored
 * key containing a dot is one segment, not a route.
 */
function fieldPath(name: string): ObjectPath | null {
  try {
    return resolveFieldPath([], name, 'path');
  } catch {
    return null;
  }
}

function sharedPrefixLength(
  a: readonly (string | number)[],
  b: readonly (string | number)[],
): number {
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) {
    shared += 1;
  }
  return shared;
}

const samePath = (
  a: readonly (string | number)[],
  b: readonly (string | number)[],
): boolean => a.length === b.length && sharedPrefixLength(a, b) === a.length;

function sameIssues(
  a: readonly SectionValidationIssue[],
  b: readonly SectionValidationIssue[],
): boolean {
  return (
    a.length === b.length &&
    a.every((issue, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        issue.message === other.message &&
        issue.code === other.code &&
        issue.absent === other.absent &&
        issue.language?.locale === other.language?.locale &&
        issue.language?.name === other.language?.name &&
        samePath(issue.path, other.path) &&
        issue.object?.id === other.object?.id &&
        samePath(issue.object?.path ?? [], other.object?.path ?? [])
      );
    })
  );
}

/**
 * The issue moved to where its object is now: the object's current path,
 * followed by the part of the issue's path that was inside the object.
 * Undefined when the object is no longer in the draft, since a problem with
 * an object that has been deleted went with it.
 */
function relocated(
  issue: SectionValidationIssue,
  findObject: ObjectLocator,
): SectionValidationIssue | undefined {
  const { object } = issue;
  if (object === undefined) return issue;
  const now = findObject(object.id);
  if (now === undefined) return undefined;
  if (samePath(now, object.path)) return issue;
  return {
    ...issue,
    path: [...now, ...issue.path.slice(object.path.length)],
    object: { id: object.id, path: now },
  };
}

/**
 * The sections and fields currently mounted in one stage editor, in the order
 * they appear on the page.
 *
 * An external store rather than React state: every field registers itself as
 * it mounts, and a stage editor mounts dozens of them. Routing that through
 * component state would re-render the whole form once per field, while the
 * only thing that actually needs the list is the outline.
 */
export class SectionOutlineStore {
  private readonly listeners = new Set<() => void>();
  private readonly sections = new Map<string, SectionRecord>();
  /** The fields the last snapshot was built from, one list per section. */
  private cachedFields: readonly (readonly OutlineFieldRegistration[])[] = [];
  /** The sections' order and fields as `revalidate` last read them. */
  private revalidatedOrder: readonly string[] = [];
  private revalidatedFields: readonly (readonly OutlineFieldRegistration[])[] =
    [];
  /**
   * The schema's problems with the stage, as paths into its document.
   * Kept whole rather than filed under a section: a field registering later
   * can be the one that claims an issue that arrived before it.
   */
  private validationIssues: readonly SectionValidationIssue[] = NO_ISSUES;
  private locateObject: ObjectLocator | undefined;
  /** `validationIssues` as `currentIssues` last placed them. */
  private placedIssues: readonly SectionValidationIssue[] = NO_ISSUES;
  private cachedSnapshot: readonly OutlineSection[] = EMPTY_SECTIONS;
  /** The refusals the last snapshot could pin on no section, as sentences. */
  private cachedUnattributed: readonly string[] = NO_SENTENCES;
  private cachedVersion = -1;
  private version = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): readonly OutlineSection[] => {
    const ordered = this.orderedRecords();
    const fields = ordered.map((record) => fieldsInside(record.element));
    // Order and fields are re-derived on every read, and only the SNAPSHOT is
    // cached. Sections can be reordered, and fields can come and go, without
    // any section registering, being renamed, or changing availability —
    // nothing would bump the version — and a cache keyed on the version alone
    // would keep serving a page that has moved on.
    const placed = this.placedIssues;
    const issues = this.currentIssues();
    if (
      this.cachedVersion === this.version &&
      this.sameOrder(ordered) &&
      this.sameFields(fields) &&
      issues === placed
    ) {
      return this.cachedSnapshot;
    }
    this.cachedVersion = this.version;
    this.cachedFields = fields;
    const { bySection: issuesBySection, unattributed } = this.attributeIssues(
      ordered,
      fields,
      issues,
    );
    // Identity kept when the sentences have not moved: a host reads this with
    // `useSyncExternalStore`, which re-renders on every change of reference.
    this.cachedUnattributed = sameSentences(
      this.cachedUnattributed,
      unattributed,
    )
      ? this.cachedUnattributed
      : Object.freeze(unattributed);
    this.cachedSnapshot = Object.freeze(
      ordered.map((record, index) =>
        Object.freeze({
          id: record.id,
          sectionKey: record.sectionKey,
          title: record.title,
          availability: record.availability,
          fields: Object.freeze(fields[index] ?? []),
          issues: Object.freeze(issuesBySection.get(record.id) ?? []),
        }),
      ),
    );
    return this.cachedSnapshot;
  };

  /** Server rendering has no DOM to order by, so the outline starts empty. */
  getServerSnapshot = (): readonly OutlineSection[] => EMPTY_SECTIONS;

  /**
   * What the protocol refused about this stage that no section on screen
   * answers for, as sentences a host can read out. Derived by the same pass
   * that files the rest under their sections, so a refusal is in exactly one
   * of the two lists.
   */
  getUnattributedSnapshot = (): readonly string[] => {
    // Asking for the sections is what re-reads the page and re-attributes.
    this.getSnapshot();
    return this.cachedUnattributed;
  };

  /**
   * What the schema last found wrong with the stage, by path, whether or not
   * a field on screen answers for it: what a part of a section that mounts
   * its fields only while it is open reads to open itself over a problem
   * inside it. Kept by identity until the problems change, for
   * `useSyncExternalStore`.
   */
  getValidationIssues = (): readonly SectionValidationIssue[] =>
    this.currentIssues();

  /**
   * How the store finds an object in the stage draft as it stands. Issues
   * carrying an `object` are placed by it each time they are read.
   */
  setObjectLocator(locator: ObjectLocator | undefined): void {
    if (this.locateObject === locator) return;
    this.locateObject = locator;
    this.changed();
  }

  registerSection(
    section: Readonly<{ id: string; sectionKey: SectionKey; title: string }>,
  ): () => void {
    const existing = this.sections.get(section.id);
    if (existing) {
      // A section re-registering keeps the fields already inside it: in
      // StrictMode the effect runs twice around one mount, and the fields
      // beneath it do not remount in between.
      existing.title = section.title;
      existing.sectionKey = section.sectionKey;
    } else {
      this.sections.set(section.id, {
        id: section.id,
        sectionKey: section.sectionKey,
        title: section.title,
        availability: 'available',
        element: null,
      });
    }
    this.changed();
    return () => {
      this.sections.delete(section.id);
      this.changed();
    };
  }

  /**
   * Re-reads where the sections sit, and tells subscribers if they have moved.
   *
   * Re-deriving the order inside `getSnapshot` is not enough on its own:
   * `useSyncExternalStore` only calls it when something notifies or the
   * component re-renders, and a nested component reordering its own sections
   * does neither to the outline beside it.
   */
  revalidate(): void {
    const ordered = this.orderedRecords();
    const fields = ordered.map((record) => fieldsInside(record.element));
    const placed = this.placedIssues;
    // Measured against what this last read off the page, and not against the
    // last snapshot: any reader can take a snapshot, and one taken between
    // two changes (a field marked invalid while the protocol was still being
    // read, then cleared) would hide the second from every other subscriber,
    // which would go on reporting the first.
    const order = ordered.map((record) => record.id);
    const moved =
      !sameIds(order, this.revalidatedOrder) ||
      !sameFieldLists(fields, this.revalidatedFields);
    this.revalidatedOrder = order;
    this.revalidatedFields = fields;
    if (
      moved ||
      !this.sameOrder(ordered) ||
      !this.sameFields(fields) ||
      this.currentIssues() !== placed
    ) {
      this.changed();
    }
  }

  setSectionTitle(id: string, title: string): void {
    const record = this.sections.get(id);
    if (!record || record.title === title) return;
    record.title = title;
    this.changed();
  }

  setSectionAvailability(id: string, availability: SectionAvailability): void {
    const record = this.sections.get(id);
    if (!record || record.availability === availability) return;
    record.availability = availability;
    this.changed();
  }

  /**
   * Replaces everything currently known to be wrong with the stage.
   *
   * The whole set at once, because that is what "cleared" means here: an issue
   * stops being reported by not being in the next set, and a section holding a
   * stale one would go on refusing to say it is finished.
   */
  setValidationIssues(issues: readonly SectionValidationIssue[]): void {
    const next = Object.freeze([...issues]);
    if (sameIssues(this.validationIssues, next)) return;
    this.validationIssues = next;
    this.changed();
  }

  /**
   * Which section answers for each session issue, by the fields mounted in it.
   *
   * A field claims an issue when one of the two paths runs through the other —
   * the field registered AT the path the schema complained about, at a leaf
   * inside it (a capability whose container is wrong, reported by the controls
   * that make it up), or at a container around it (one compound control owning
   * a whole sub-document). The deepest such field wins, so the section that
   * edits the exact value is preferred over one that merely encloses it, and
   * ties go to whichever section comes first on the page.
   *
   * An issue no mounted field reaches goes to the stage-level list
   * `getUnattributedSnapshot` publishes, where a host reads it beside the
   * sections. Dropping it was the same as accepting it: the save is refused
   * either way, with nothing on screen to say why.
   *
   * The field that claims an issue also decides whether it is a problem at all.
   * A schema that refuses a stage because a value is MISSING is saying what a
   * required field says when it is empty, so where the claiming field is
   * required, that is all it is: the issue is dropped here and the field's own
   * required state answers for it — the section reads "Not finished", and the
   * control asks for the value in the same words it uses when the researcher
   * empties it themselves. A researcher who resets a stage, or whose
   * collaborator unsets a key, otherwise meets the validator's own account of
   * a missing string, once per key, in a list beside a section title.
   *
   * That stands only where the issue is AT the field's own path. A required
   * control saying "this needs a value" answers for its own emptiness and for
   * nothing inside it: a rule set holding a rule is not empty, whatever is
   * missing from the rule, and dropping an issue raised deep inside it would
   * leave the researcher with a stage the save refuses and an outline that
   * mentions nothing at all.
   *
   * A missing value NO required field claims stays a problem, because nothing
   * else on the page would say anything about it and the save is still refused.
   *
   * Repeats are dropped per claiming FIELD rather than per section, because
   * that is what the repetition is: one compound control owning a sub-document
   * claims every refusal inside it, and its one sentence said again is not more
   * information. Two different controls that happen to be described by the same
   * sentence — which a `custom` message, naming a thing rather than a control,
   * easily is — are two problems, and a section reporting one of them would
   * send the researcher to fix half of what is wrong.
   */
  private attributeIssues(
    ordered: readonly SectionRecord[],
    fieldsBySection: readonly (readonly OutlineFieldRegistration[])[],
    issues: readonly SectionValidationIssue[],
  ): Readonly<{
    bySection: Map<string, OutlineSectionIssue[]>;
    unattributed: string[];
  }> {
    const bySection = new Map<string, OutlineSectionIssue[]>();
    const unattributed: string[] = [];
    if (issues.length === 0) return { bySection, unattributed };

    const registered = ordered.flatMap((record, index) =>
      (fieldsBySection[index] ?? []).flatMap((field) => {
        const path = fieldPath(field.name);
        return path === null ? [] : [{ sectionId: record.id, path, field }];
      }),
    );

    const saidByField = new Set<string>();
    for (const issue of issues) {
      let owner: (typeof registered)[number] | undefined;
      let depth = 0;
      for (const field of registered) {
        const shared = sharedPrefixLength(field.path, issue.path);
        if (shared === 0) continue;
        // One path has to run through the other: a field at `subject.type` and
        // an issue at `subject.entity` share a segment without either being
        // about the other.
        if (shared !== Math.min(field.path.length, issue.path.length)) continue;
        if (shared <= depth) continue;
        depth = shared;
        owner = field;
      }
      if (owner === undefined) {
        unattributed.push(unattributedProblemSentence(issue));
        continue;
      }
      if (
        issue.absent &&
        owner.field.required &&
        owner.path.length === issue.path.length
      ) {
        continue;
      }
      const sentence = schemaProblemSentence(issue, owner.field.label);
      // Serialised rather than joined: a section id or a field name may
      // legally contain whatever separator a join would pick.
      const said = JSON.stringify([
        owner.sectionId,
        owner.field.name,
        sentence,
      ]);
      if (saidByField.has(said)) continue;
      saidByField.add(said);
      const problem = Object.freeze({
        fieldName: owner.field.name,
        sentence,
      });
      const claimed = bySection.get(owner.sectionId);
      if (claimed === undefined) bySection.set(owner.sectionId, [problem]);
      else claimed.push(problem);
    }
    return { bySection, unattributed };
  }

  /**
   * The issues with each one carrying an object placed where that object is
   * now. Kept by identity while the placement has not changed, for
   * `useSyncExternalStore` and for the snapshot cache.
   */
  private currentIssues(): readonly SectionValidationIssue[] {
    const locator = this.locateObject;
    const next =
      locator === undefined
        ? this.validationIssues
        : this.validationIssues.flatMap((issue) => {
            const placed = relocated(issue, locator);
            return placed === undefined ? [] : [placed];
          });
    if (!sameIssues(this.placedIssues, next)) {
      this.placedIssues = Object.freeze([...next]);
    }
    return this.placedIssues;
  }

  private sameFields(
    fields: readonly (readonly OutlineFieldRegistration[])[],
  ): boolean {
    return sameFieldLists(fields, this.cachedFields);
  }

  private sameOrder(ordered: readonly SectionRecord[]): boolean {
    return (
      ordered.length === this.cachedSnapshot.length &&
      ordered.every(
        (record, index) => record.id === this.cachedSnapshot[index]?.id,
      )
    );
  }

  private orderedRecords(): SectionRecord[] {
    const records = [...this.sections.values()];
    for (const record of records) locate(record);
    return records.toSorted(compareByDocumentPosition);
  }

  private changed(): void {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function sameFieldLists(
  fields: readonly (readonly OutlineFieldRegistration[])[],
  other: readonly (readonly OutlineFieldRegistration[])[],
): boolean {
  return (
    fields.length === other.length &&
    fields.every((section, index) => {
      const cached = other[index] ?? [];
      return (
        section.length === cached.length &&
        section.every((field, position) => sameField(field, cached[position]))
      );
    })
  );
}

function locate(record: SectionRecord): void {
  if (record.element?.isConnected === true) return;
  record.element = document.getElementById(record.id);
}

/**
 * Sections are ordered by where they actually sit on the page, not by the
 * order they happened to register in: a section revealed later — an optional
 * capability switched on — must take its place in the reading order rather
 * than being appended to the end of the outline.
 */
function compareByDocumentPosition(a: SectionRecord, b: SectionRecord): number {
  if (a.element === null || b.element === null) {
    // An unmeasured section sorts after measured ones instead of jumping to
    // the top, which would make the outline reorder for one frame.
    return a.element === b.element ? 0 : a.element === null ? 1 : -1;
  }
  const relation = a.element.compareDocumentPosition(b.element);
  if ((relation & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) return -1;
  if ((relation & Node.DOCUMENT_POSITION_PRECEDING) !== 0) return 1;
  return 0;
}

export type SectionFieldReader = Readonly<{
  getFieldState: (name: string) => FieldState | undefined;
  getFieldErrors: (name: string) => string[] | null;
}>;

export function sectionOutlineStatus(
  section: OutlineSection,
  reader: SectionFieldReader,
): StageSectionStatus {
  // Availability still comes first. A section the researcher cannot type into
  // is not one they can fix anything in, and a stage waiting on a subject has
  // a problem at almost every path it will eventually own — reporting all of
  // them would bury the one choice that unlocks the rest.
  if (section.availability !== 'available') return section.availability;
  // A problem only the schema can see outranks the fields, which by
  // definition cannot see it: a dangling resource reference and a deleted
  // codebook type are both values a control accepts and a protocol refuses.
  if (section.issues.length > 0) return 'error';

  let incomplete = false;
  for (const field of section.fields) {
    // A control marked invalid, whether the form said so or the control worked
    // it out against the rest of the protocol for itself.
    if (field.invalid) return 'error';
    const errors = reader.getFieldErrors(field.name);
    if (errors !== null && errors.length > 0) return 'error';
    if (
      field.required &&
      isUnanswered(reader.getFieldState(field.name)?.value)
    ) {
      incomplete = true;
    }
  }

  return incomplete ? 'incomplete' : 'complete';
}

function sameSentences(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}
