const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

type Path = readonly (string | number)[];

const valueAt = (container: unknown, path: Path): unknown =>
  path.reduce<unknown>(
    (held, key) =>
      isRecord(held) || Array.isArray(held)
        ? Reflect.get(held, key)
        : undefined,
    container,
  );

/**
 * `container` with `value` written at `path`, copying what it passes through.
 */
const withValueAt = (
  container: unknown,
  path: Path,
  value: unknown,
): unknown => {
  const [head, ...rest] = path;
  if (head === undefined) return value;
  if (typeof head === 'number') {
    const list = Array.isArray(container) ? [...container] : [];
    list[head] = withValueAt(list[head], rest, value);
    return list;
  }
  const record = isRecord(container) ? { ...container } : {};
  record[head] = withValueAt(record[head], rest, value);
  return record;
};

/**
 * `stage` with the row that a dialog has open (`EditedRowContext`) in the list
 * at `listPath`, and the row's place there: in place of the copy that the
 * stage has of it, found by its id, or at the end. With `keepsSaved`, that
 * copy stays too, for a reader to which both count: a save leaves the one,
 * and a cancel leaves the other.
 */
export const withRowInStage = (
  stage: Readonly<Record<string, unknown>>,
  listPath: readonly [string, ...(string | number)[]],
  row: Readonly<Record<string, unknown>>,
  { keepsSaved = false }: Readonly<{ keepsSaved?: boolean }> = {},
): Readonly<{ stage: Record<string, unknown>; index: number }> => {
  const list = valueAt(stage, listPath);
  const rows: unknown[] = Array.isArray(list) ? [...list] : [];
  const saved = keepsSaved
    ? -1
    : rows.findIndex((each) => isRecord(each) && each.id === row.id);
  const index = saved === -1 ? rows.length : saved;
  rows[index] = row;
  const [root, ...rest] = listPath;
  return {
    stage: { ...stage, [root]: withValueAt(stage[root], rest, rows) },
    index,
  };
};
