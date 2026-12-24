import { isEqual, uniqWith } from 'es-toolkit';

import { createProtocolObjectId } from '@codaco/protocol-validation';
import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { setAtPath } from '../operations/setAtPath.ts';
import type { SectionDoc } from '../sections/apply.ts';
import type { SectionIssue } from '../sections/validation.ts';

type Path = SectionIssue['path'];
type IssuesOf = (document: SectionDoc) => SectionIssue[];

const keyOf = ({ path, message }: SectionIssue) =>
  JSON.stringify([path, message]);

/** What can be asked about the kind of section that a document is. */
type SectionCheck = Readonly<{
  issuesOf: IssuesOf;
  /** The values that the schema names one by one for a place. */
  namedValuesAt: (path: Path) => unknown[];
}>;

type Repaired = Readonly<{
  document: SectionDoc;
  /** The stored section without the malformed items that the write removes. */
  stored: SectionDoc;
  /** The faults that `stored` and `document` both have. */
  kept: SectionIssue[];
  /** The other faults of `document` that do not depend on the write. */
  independent: SectionIssue[];
}>;

/**
 * The faults that the stored section has once its malformed parts are
 * repaired. The check of a whole list or section does not run while a part of
 * it is malformed, so a write that repairs the part can reveal a fault that
 * was there before.
 *
 * A malformed part is repaired with its value in `after`, which brings in
 * values of the write. A fault that depends on one of them, such as a second
 * field for an attribute, is a fault of the write, so only the faults that are
 * shown not to depend on any of them are reported here (`independentIssues`).
 */
export function issuesOfRepaired(
  before: SectionDoc,
  after: SectionDoc,
  check: SectionCheck,
): Repaired {
  const { issuesOf } = check;
  const reported = new Set(issuesOf(before).map(keyOf));
  const handled = new Set<string>();
  // `stored` loses the same items as `document`, so that a path names the same
  // place in both.
  let stored = before;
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
    if (issue === undefined) {
      const found = new Set(issues.map(keyOf));
      return {
        document,
        stored,
        kept: issuesOf(stored).filter((each) => found.has(keyOf(each))),
        independent: independentIssues(stored, document, issues, check),
      };
    }
    const { path, isWhole } = counterpartOf(document, issue.path, after);
    if (isWhole) {
      handled.add(keyOf(issue));
      document = withValueAt(document, issue.path, valueAtPath(after, path));
      continue;
    }
    const item = issue.path.slice(0, path.length);
    const shorter = withoutItem(document, item);
    const addsFaultOfList = issuesOf(shorter).some(
      (each) =>
        isEqual(each.path, item.slice(0, -1)) &&
        !issues.some((was) => keyOf(was) === keyOf(each)),
    );
    if (addsFaultOfList) {
      handled.add(keyOf(issue));
    } else {
      document = shorter;
      stored = withoutItem(stored, item);
    }
  }
}

/**
 * The most differences that are varied. Each takes several checks of the whole
 * section, so a write of thousands of values could otherwise hold up a server.
 */
const MAXIMUM_VARIED = 100;

/** The most values of other objects that are tried in the place of one. */
const MAXIMUM_BORROWED = 10;

/**
 * Those of `issues`, the faults of `repaired`, that `stored` does not report
 * and that do not depend on a difference between the two. Each value that the
 * repair brought in is varied over other values that the check accepts in its
 * place: alone, and together with all the others. A fault that one of these
 * removes depends on the value. If the check accepts no other value, nothing
 * shows that a fault is independent of it, and no fault is reported. Nor is
 * one reported if there are too many differences to vary.
 *
 * Some differences are not varied, or not only (`governs`).
 */
function independentIssues(
  stored: SectionDoc,
  repaired: SectionDoc,
  issues: SectionIssue[],
  { issuesOf, namedValuesAt }: SectionCheck,
): SectionIssue[] {
  const differences = differencesOf(stored, repaired);
  if (differences.length > MAXIMUM_VARIED) return [];

  const known = new Set(issuesOf(stored).map(keyOf));
  let independent = issues.filter((issue) => !known.has(keyOf(issue)));
  independent = independent.filter(
    ({ path }) =>
      !differences.some((difference) =>
        governs(difference, path, namedValuesAt(difference.path)),
      ),
  );

  const variantsOf = function* (from: SectionDoc, difference: Difference) {
    const parent = difference.path.slice(0, -1);
    if (!isContainer(valueAtPath(from, parent))) return;
    const allowed = new Set(issuesOf(from).map(keyOf));
    const current = valueAtPath(from, difference.path);
    const others = [
      ...otherValues(
        difference,
        enclosingObject(repaired, parent),
        namedValuesAt(difference.path),
      ),
      ...valuesOfKey(repaired, difference.path.at(-1)).slice(
        0,
        MAXIMUM_BORROWED,
      ),
    ];
    for (const other of others) {
      if (isEqual(other, current)) continue;
      const document = withValueAt(from, difference.path, other);
      const found = new Set(issuesOf(document).map(keyOf));
      if ([...found].every((key) => allowed.has(key))) {
        yield { document, found };
      }
    }
  };

  let neutral = repaired;
  for (const difference of differences) {
    if (independent.length === 0) return [];
    let isVaried = false;
    for (const { found } of variantsOf(repaired, difference)) {
      isVaried = true;
      independent = independent.filter((issue) => found.has(keyOf(issue)));
    }
    if (!isVaried && isLeaf(difference.value)) return [];
    // No other value shows what the lack of this one causes, so the faults of
    // the objects around it, and of the values beside it, are taken to be so.
    if (!isVaried && difference.value === undefined) {
      const parent = difference.path.slice(0, -1);
      independent = independent.filter(
        ({ path }) =>
          !startsWith(parent, path) && !isEqual(path.slice(0, -1), parent),
      );
    }
    for (const { document } of variantsOf(neutral, difference)) {
      neutral = document;
      break;
    }
  }
  // Two values that were brought in can each be enough for a fault, so they
  // are also varied while none of the others is there.
  for (const difference of differences) {
    if (independent.length === 0) return [];
    const remaining = new Set(issuesOf(neutral).map(keyOf));
    independent = independent.filter((issue) => remaining.has(keyOf(issue)));
    for (const { found } of variantsOf(neutral, difference)) {
      independent = independent.filter((issue) => found.has(keyOf(issue)));
    }
  }
  return independent;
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

const startsWith = (path: Path, start: Path) =>
  isEqual(path.slice(0, start.length), start);

const isLeaf = (value: unknown) => value !== undefined && !isContainer(value);

const withValueAt = (
  document: SectionDoc,
  path: Path,
  value: unknown,
): SectionDoc => {
  const draft = structuredClone(document);
  setAtPath(draft, path, structuredClone(value));
  return draft;
};

const withoutItem = (document: SectionDoc, item: Path): SectionDoc => {
  const draft = structuredClone(document);
  const items = valueAtPath(draft, item.slice(0, -1));
  if (Array.isArray(items)) items.splice(Number(item.at(-1)), 1);
  return draft;
};

/** `value` is undefined where the repair removed the `previous` value. */
type Difference = { path: Path; previous: unknown; value: unknown };

/** Every place where `is` differs, and each new container before its parts. */
const differencesOf = (
  was: unknown,
  is: unknown,
  path: Path = [],
): Difference[] => {
  if (isEqual(was, is)) return [];
  const here = { path, previous: was, value: is };
  if (Array.isArray(is)) {
    const previous: unknown[] = Array.isArray(was) ? was : [];
    const length = Math.max(previous.length, is.length);
    return [
      ...(Array.isArray(was) ? [] : [here]),
      ...Array.from({ length }, (_, index) =>
        // Only the end of the list can take an item back.
        index > is.length
          ? []
          : differencesOf(previous[index], is[index], [...path, index]),
      ).flat(),
    ];
  }
  if (isRecord(is)) {
    const previous = isRecord(was) ? was : {};
    const keys = new Set([...Object.keys(previous), ...Object.keys(is)]);
    return [
      ...(isRecord(was) ? [] : [here]),
      ...[...keys].flatMap((key) =>
        differencesOf(previous[key], is[key], [...path, key]),
      ),
    ];
  }
  return [here];
};

/**
 * Whether a fault at `fault` depends on the difference wherever that fault is
 * in the part that the difference decides.
 *
 * - Everything in a container that the write brought in is the write's.
 * - A value that the schema names, such as the type of an attribute, decides
 *   which rules its object follows. Another fault in the object can keep the
 *   check from accepting the value that would show this.
 * - A fault of a whole object can be about which keys it has, and other values
 *   for a key that was added or removed can cause the same fault.
 */
const governs = (
  { path, previous, value }: Difference,
  fault: Path,
  named: readonly unknown[],
): boolean => {
  const isKeyChange = previous === undefined || value === undefined;
  if (isKeyChange && isEqual(fault, path.slice(0, -1))) return true;
  const isNamed = named.includes(value ?? previous);
  if (!isNamed && !isContainer(value)) return false;
  const part = isNamed ? path.slice(0, -1) : path;
  return startsWith(fault, part);
};

/**
 * Values to try in the place of a difference: the stored one, none, one that
 * nothing else has, those that the schema names, and those that the object
 * around it has, such as the default language among the languages.
 */
const otherValues = (
  { path, previous, value }: Difference,
  enclosing: unknown,
  named: readonly unknown[],
): unknown[] => {
  const removed = typeof path.at(-1) === 'number' ? [] : [undefined];
  if (isContainer(value)) {
    return previous === undefined ? removed : [previous, ...removed];
  }
  if (value === undefined) {
    const unused = ['', 0, false].flatMap(unusedValues);
    return [previous, ...unused, {}, [], ...named];
  }
  const beside = isRecord(enclosing)
    ? Object.values(enclosing)
        .flat()
        .filter((each) => typeof each === typeof value && isLeaf(each))
    : [];
  return uniqWith(
    [
      ...(previous === undefined ? [] : [previous]),
      ...removed,
      ...unusedValues(value),
      ...named,
      ...beside,
    ],
    isEqual,
  );
};

/** The different values that the objects anywhere in `value` have for `key`. */
const valuesOfKey = (
  value: unknown,
  key: string | number | undefined,
): unknown[] => {
  if (typeof key !== 'string' || !isContainer(value)) return [];
  const own = isRecord(value) && Object.hasOwn(value, key) ? [value[key]] : [];
  const nested = Object.values(Object(value)).flatMap((each) =>
    valuesOfKey(each, key),
  );
  return uniqWith([...own, ...nested], isEqual);
};

const enclosingObject = (document: SectionDoc, path: Path): unknown => {
  const value = valueAtPath(document, path);
  return Array.isArray(value)
    ? enclosingObject(document, path.slice(0, -1))
    : value;
};

const unusedValues = (value: unknown): unknown[] => {
  if (typeof value === 'boolean') return [!value];
  if (typeof value === 'number') return [value + 1_000_003, value + 1, 0];
  if (typeof value !== 'string') return [];
  const id = createProtocolObjectId();
  // The second is a language tag for private use.
  return [id, `qaa-x-${id.slice(0, 8)}`];
};
