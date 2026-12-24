import { isEqual } from 'es-toolkit';

import { createProtocolObjectId } from '@codaco/protocol-validation';
import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { setAtPath } from '../operations/setAtPath.ts';
import type { SectionDoc } from '../sections/apply.ts';
import type { SectionIssue } from '../sections/validation.ts';

type Path = SectionIssue['path'];
type IssuesOf = (document: SectionDoc) => SectionIssue[];

const keyOf = ({ path, message }: SectionIssue) =>
  JSON.stringify([path, message]);

/**
 * The faults that the stored section has once its malformed parts are
 * repaired. The check of a whole list or section does not run while a part of
 * it is malformed, so a write that repairs the part can reveal a fault that
 * was there before.
 *
 * A malformed part is repaired with its value in `after`, but the values that
 * this brings in are then left out or replaced by values that nothing else
 * has. A fault that depends on one of them, such as a second field for an
 * attribute, is a fault of the write, and is not reported here.
 */
export function issuesOfRepaired(
  before: SectionDoc,
  after: SectionDoc,
  issuesOf: IssuesOf,
): { document: SectionDoc; issues: SectionIssue[] } {
  const reported = new Set(issuesOf(before).map(keyOf));
  const handled = new Set<string>();
  let document = before;
  for (;;) {
    const issues = issuesOf(document);
    const issue = issues.find(
      (each) =>
        each.path.length > 0 &&
        !handled.has(keyOf(each)) &&
        // A revealed fault of a whole object is about how its parts relate.
        (reported.has(keyOf(each)) ||
          !isContainer(valueAtPath(document, each.path))),
    );
    if (issue === undefined) return { document, issues };
    const { path, isWhole } = counterpartOf(document, issue.path, after);
    if (isWhole) {
      handled.add(keyOf(issue));
      document = withRepairedPart(
        document,
        issue.path,
        valueAtPath(after, path),
        issuesOf,
      );
      continue;
    }
    const item = issue.path.slice(0, path.length);
    const list = item.slice(0, -1);
    const shorter = changed(document, (draft) => {
      const items = valueAtPath(draft, list);
      if (Array.isArray(items)) items.splice(Number(item.at(-1)), 1);
    });
    const addsFaultOfList = issuesOf(shorter).some(
      (each) =>
        isEqual(each.path, list) &&
        !issues.some((was) => keyOf(was) === keyOf(each)),
    );
    if (addsFaultOfList) handled.add(keyOf(issue));
    else document = shorter;
  }
}

/**
 * Where `to` has the value that `from` has at `path`. An item of a list is
 * found by its id if it has one. `isWhole` is false if `to` does not have an
 * item on the way, and `path` then ends at that item.
 */
export function counterpartOf(
  from: SectionDoc,
  path: Path,
  to: SectionDoc,
): { path: Path; isWhole: boolean } {
  const found: Path = [];
  for (const [depth, part] of path.entries()) {
    const list = valueAtPath(to, found);
    if (typeof part !== 'number' || !Array.isArray(list)) {
      found.push(part);
      continue;
    }
    const item = valueAtPath(from, path.slice(0, depth + 1));
    const id = isRecord(item) ? item.id : undefined;
    const index =
      typeof id === 'string' && path[depth + 1] !== 'id'
        ? list.findIndex((each) => isRecord(each) && each.id === id)
        : part;
    if (index === -1 || index >= list.length) {
      return { path: [...found, part], isWhole: false };
    }
    found.push(index);
  }
  return { path: found, isWhole: true };
}

export const isContainer = (value: unknown) =>
  isRecord(value) || Array.isArray(value);

const changed = (
  document: SectionDoc,
  change: (draft: SectionDoc) => void,
): SectionDoc => {
  const draft = structuredClone(document);
  change(draft);
  return draft;
};

function withRepairedPart(
  document: SectionDoc,
  path: Path,
  value: unknown,
  issuesOf: IssuesOf,
): SectionDoc {
  const previous = valueAtPath(document, path);
  if (isEqual(previous, value)) return document;
  let repaired = changed(document, (draft) =>
    setAtPath(draft, path, structuredClone(value)),
  );
  for (const leaf of leavesOf(value)) {
    if (isEqual(valueAtPath(previous, leaf.path), leaf.value)) continue;
    const place = [...path, ...leaf.path];
    const allowed = new Set(issuesOf(repaired).map(keyOf));
    const current = repaired;
    repaired =
      substitutesFor(leaf.value, typeof place.at(-1) === 'number')
        .map((substitute) =>
          changed(current, (draft) => setAtPath(draft, place, substitute)),
        )
        .find((candidate) =>
          issuesOf(candidate).every((issue) => allowed.has(keyOf(issue))),
        ) ?? current;
  }
  return repaired;
}

const leavesOf = (
  value: unknown,
  path: Path = [],
): { path: Path; value: unknown }[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => leavesOf(item, [...path, index]));
  }
  if (isRecord(value)) {
    return Object.entries(value).flatMap(([key, item]) =>
      leavesOf(item, [...path, key]),
    );
  }
  return value === undefined ? [] : [{ path, value }];
};

const substitutesFor = (value: unknown, isListItem: boolean): unknown[] => [
  ...(isListItem ? [] : [undefined]),
  ...(typeof value === 'string' ? [createProtocolObjectId()] : []),
  ...(typeof value === 'number' ? [value + 1_000_003] : []),
];
