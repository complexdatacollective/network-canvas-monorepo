import { isEqual } from 'es-toolkit';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { valueAtPath } from '@codaco/shared-consts';

import type { SectionDoc } from '../sections/apply.ts';
import { withPlaceholderAssetKeyEntries } from '../sections/protocolDocument.ts';
import { ASSETS_SECTION } from '../sections/protocolSections.ts';
import type { ProtocolSectionId } from '../sections/taxonomy.ts';
import {
  type SectionIssue,
  sectionShapeIssues,
} from '../sections/validation.ts';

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
 * - The check of a whole section does not run while a part of it is
 *   malformed. When a write repairs that part, a fault that is reported for
 *   the first time in a value that the write did not change is therefore
 *   taken to be an earlier one.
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
  const without = (
    remaining: readonly SectionIssue[],
    isSame: (was: SectionIssue, is: SectionIssue) => boolean,
  ) =>
    remaining.filter((issue) => {
      const found = earlier.findIndex((was) => isSame(was, issue));
      if (found === -1) return true;
      earlier.splice(found, 1);
      return false;
    });
  const unchanged = (was: Path, is: Path) =>
    isEqual(valueAtPath(before, was), valueAtPath(after, is));

  const elsewhere = without(
    issues,
    (was, is) => was.message === is.message && isEqual(was.path, is.path),
  );
  const added = without(
    elsewhere,
    (was, is) =>
      was.message === is.message &&
      was.objectId === is.objectId &&
      isMovedPath(was.path, is.path, locales) &&
      unchanged(was.path, is.path),
  );
  return earlier.length === 0
    ? added
    : added.filter(({ path }) => !unchanged(path, path));
}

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
