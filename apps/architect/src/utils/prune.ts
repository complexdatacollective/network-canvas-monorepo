import {
  isArray,
  isEmpty,
  isNull,
  isObject,
  isUndefined,
  toPairs,
} from 'es-toolkit/compat';

type Prunable = Record<string, unknown> | unknown[];

const assignForType = (
  memo: Prunable,
  key: string,
  value: unknown,
): Prunable => {
  if (isArray(memo)) {
    return [...memo, value];
  }

  return {
    ...memo,
    [key]: value,
  };
};

type PruneOptions = {
  /**
   * Keep empty arrays rather than dropping them.
   *
   * A list that the researcher emptied is still a list, and the schema can
   * require one that may be empty: a Name Generator Roster stage, and a panel
   * whose nodes come from a data file, must each have a `columnMapping`, and an
   * empty mapping is valid. Anything that writes a stage, or builds the
   * protocol that a save would write, keeps empty arrays so that it does not
   * remove a required list. This is the rule that protocol-builder's
   * `withoutAbsentValues` uses for a submitted stage.
   */
  keepEmptyArrays?: boolean;
};

const shouldPrune = (x: unknown, { keepEmptyArrays = false }: PruneOptions) =>
  isNull(x) ||
  isUndefined(x) ||
  (isArray(x)
    ? !keepEmptyArrays && (x as unknown[]).length === 0
    : isObject(x) && isEmpty(x));

const pruneObjects = <T extends Prunable>(
  obj: T,
  options: PruneOptions = {},
): T => {
  const getNextValue = (value: unknown): unknown => {
    if (isObject(value) || isArray(value)) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- isObject/isArray narrow to object or any[]; the plain objects and arrays being pruned are the Prunable shapes (anything else, such as a Date, has no own pairs and prunes to empty)
      return pruneObjects(value as Prunable, options);
    }

    return value;
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the reduce rebuilds obj with the same container kind (an array stays an array, an object an object) minus its empty entries, which T, a generic subtype of Prunable, cannot express
  return toPairs(obj).reduce(
    (memo: Prunable, [key, value]: [string, unknown]) => {
      const nextValue = getNextValue(value);

      // Ditch nulls and empties
      if (shouldPrune(nextValue, options)) {
        return memo;
      }

      return assignForType(memo, key, nextValue);
    },
    isArray(obj) ? [] : {},
  ) as T;
};

export default pruneObjects;
