/**
 * Sets the value at `path` in `root`, a draft that may be changed in place.
 * `undefined` removes the key, so that no key is stored with no value.
 */
export const setAtPath = (
  root: unknown,
  path: readonly (string | number)[],
  value: unknown,
) => {
  const key = path.at(-1);
  let parent: unknown = root;
  for (const segment of path.slice(0, -1)) {
    parent =
      typeof parent === 'object' && parent !== null
        ? Reflect.get(parent, segment)
        : undefined;
  }
  if (
    key === undefined ||
    typeof parent !== 'object' ||
    parent === null ||
    !(value === undefined
      ? Reflect.deleteProperty(parent, key)
      : Reflect.set(parent, key, value))
  ) {
    throw new Error(
      `The protocol has no place for a value at ${path.join('.')}.`,
    );
  }
};
