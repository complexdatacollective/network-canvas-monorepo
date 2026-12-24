import { isEqual } from 'es-toolkit';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { valueAtPath } from '@codaco/shared-consts';

import type { SectionDoc } from '../sections/apply.ts';
import { withPlaceholderAssetKeyEntries } from '../sections/protocolDocument.ts';
import { ASSETS_SECTION } from '../sections/protocolSections.ts';
import type { ProtocolSectionId } from '../sections/taxonomy.ts';
import {
  namedValuesAt,
  type SectionIssue,
  sectionShapeIssues,
} from '../sections/validation.ts';
import {
  counterpartOf,
  isContainer,
  issuesOfRepaired,
} from './hiddenIssues.ts';

type Path = SectionIssue['path'];

const issuesOf = (id: ProtocolSectionId, document: SectionDoc) =>
  sectionShapeIssues(
    id,
    id === ASSETS_SECTION ? withPlaceholderAssetKeyEntries(document) : document,
  );

/**
 * The faults of a section that a write adds to those that the stored section
 * already had. A draft can be stored malformed, and a write that leaves its
 * faults as they were, or repairs some of them, must not be refused for them.
 *
 * - A fault that was reported before in the same place is not added.
 * - Nor is one that moved with its value: to another place in a list, or to
 *   the language that its own language became.
 * - Nor is one that the stored section already had, but that the check could
 *   not report until the write repaired another part, if it is shown not to
 *   depend on a value of the write (`issuesOfRepaired`).
 */
export function addedIssues(
  id: ProtocolSectionId,
  before: SectionDoc | undefined,
  after: SectionDoc,
  locales: ReadonlySet<string>,
): SectionIssue[] {
  const issues = issuesOf(id, after);
  if (before === undefined || issues.length === 0) return issues;
  const earlier = issuesOf(id, before);
  const elsewhere = without(
    issues,
    earlier,
    (is, was) => was.message === is.message && isEqual(was.path, is.path),
  );
  const added = without(
    elsewhere.remaining,
    elsewhere.unmatched,
    (is, was) =>
      isSameFault(was, is, locales) && isSameValue(before, was, after, is),
  );
  if (added.remaining.length === 0 || added.unmatched.length === 0) {
    return added.remaining;
  }

  const repaired = issuesOfRepaired(before, after, {
    issuesOf: (document) => issuesOf(id, document),
    namedValuesAt: (path) => namedValuesAt(id, path),
  });
  const keptButHidden = without(
    repaired.kept,
    earlier,
    (is, was) =>
      isSameFault(was, is, locales) &&
      isSameValue(before, was, repaired.stored, is),
  ).remaining;
  const revealed = [...keptButHidden, ...repaired.independent];
  return without(added.remaining, revealed, (is, was) => {
    if (!isSameFault(was, is, locales)) return false;
    const value = valueAtPath(after, is.path);
    const stored = counterpartOf(after, is.path, before);
    if (!stored.isWhole) return false;
    if (value === undefined) {
      return valueAtPath(before, stored.path) === undefined;
    }
    // The parts of an object may have been repaired, so its message decides.
    return (
      isContainer(value) ||
      isEqual(valueAtPath(repaired.document, was.path), value)
    );
  }).remaining;
}

/** `issues` without one for each of `others` that is the same. */
const without = (
  issues: readonly SectionIssue[],
  others: readonly SectionIssue[],
  isSame: (issue: SectionIssue, other: SectionIssue) => boolean,
) => {
  const unmatched = [...others];
  const remaining = issues.filter((issue) => {
    const found = unmatched.findIndex((other) => isSame(issue, other));
    if (found === -1) return true;
    unmatched.splice(found, 1);
    return false;
  });
  return { remaining, unmatched };
};

const isSameFault = (
  was: SectionIssue,
  is: SectionIssue,
  locales: ReadonlySet<string>,
) =>
  was.message === is.message &&
  was.objectId === is.objectId &&
  isMovedPath(was.path, is.path, locales);

/**
 * Whether two faults are about the same value. All missing values are equal,
 * so two of them are the same only in the same object.
 */
const isSameValue = (
  before: SectionDoc,
  was: SectionIssue,
  after: SectionDoc,
  is: SectionIssue,
) => {
  const value = valueAtPath(after, is.path);
  if (!isEqual(valueAtPath(before, was.path), value)) return false;
  return (
    value !== undefined ||
    isEqual(counterpartOf(before, was.path, after).path, is.path) ||
    isEqual(
      valueAtPath(before, was.path.slice(0, -1)),
      valueAtPath(after, is.path.slice(0, -1)),
    )
  );
};

const isMovedPath = (
  was: Path,
  is: Path,
  locales: ReadonlySet<string>,
): boolean =>
  was.length === is.length &&
  was.every((part, index) => {
    const now = is[index];
    if (part === now) return true;
    if (typeof part === 'number') return typeof now === 'number';
    return typeof now === 'string' && locales.has(part) && locales.has(now);
  });

/** Every language that a protocol declares in one state or the other. */
export const localesOfBoth = (
  before: CurrentProtocol,
  after: CurrentProtocol,
): ReadonlySet<string> =>
  new Set([...before.localization.locales, ...after.localization.locales]);
