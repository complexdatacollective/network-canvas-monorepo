import { entityAttributesProperty } from '@codaco/shared-consts';

import {
  isIsoDate,
  isValidDateAtResolution,
} from '../schemas/9/variables/date-resolution.ts';
import { readRosterCsv } from './readRosterCsv.ts';

type DataFileKind = 'csv' | 'json';

/** A data file whose content cannot be read as its kind of file. */
export class DataFileColumnsError extends Error {
  readonly kind: DataFileKind;

  constructor(kind: DataFileKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'DataFileColumnsError';
    this.kind = kind;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The type that an attribute created for a column of a data file is given,
 * inferred from the column's values (`inferColumnType`). A date is stored at
 * the resolution of the column's values: a whole date (YYYY-MM-DD), or a
 * month (YYYY-MM).
 */
export type InferredColumnType =
  | Readonly<{ type: 'text' }>
  | Readonly<{ type: 'number' }>
  | Readonly<{ type: 'datetime'; resolution: 'full' | 'month' }>;

/**
 * One column of a data file: its heading, the type of its values, and the
 * first few of its values that are not empty (`sampleValues`), which help a
 * researcher recognise the column. The values come from the file, so they
 * may identify participants: a host that carries them treats them as it
 * treats the file's content.
 */
export type DataFileColumn = Readonly<{
  heading: string;
  inferredType: InferredColumnType;
  sampleValues: readonly string[];
}>;

/** How many of a column's values `DataFileColumn.sampleValues` gives. */
const SAMPLE_VALUE_COUNT = 3;

const TEXT: InferredColumnType = Object.freeze({ type: 'text' });
const NUMBER: InferredColumnType = Object.freeze({ type: 'number' });

// A decimal number written out in full: digits with an optional sign, decimal
// point and exponent. Not hexadecimal, not `Infinity`, and nothing before or
// after it.
const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

const isEmptyValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '');

/**
 * Whether a value of a column is a number: a JSON number, or, in a CSV file,
 * whose values are all text, text that is a whole decimal number such as
 * `42`, `-3.5` or `1e3`. The interview reads such text with `Number` when it
 * is stored in a number attribute. A value too large to be finite is not a
 * number.
 */
const isNumberValue = (value: unknown, kind: DataFileKind): boolean => {
  if (typeof value === 'number') return Number.isFinite(value);
  return (
    kind === 'csv' &&
    typeof value === 'string' &&
    DECIMAL_NUMBER.test(value.trim()) &&
    Number.isFinite(Number(value))
  );
};

/**
 * The resolution of a value that is a date as a datetime attribute stores it,
 * or `undefined` for any other value.
 */
const dateResolutionOf = (value: unknown): 'full' | 'month' | undefined => {
  if (typeof value !== 'string') return undefined;
  if (isIsoDate(value)) return 'full';
  if (isValidDateAtResolution(value, 'month')) return 'month';
  return undefined;
};

/**
 * The type of a new attribute for a column of a data file, from the column's
 * values (`kind` is the kind of file that they were read from).
 *
 * Empty values (an empty string, only spaces, or no value) are ignored. If
 * every value that is not empty is a number (`isNumberValue`), the type is
 * number; if every such value is a date that a datetime attribute stores,
 * all at the same resolution (YYYY-MM-DD, or YYYY-MM), the type is datetime
 * at that resolution; otherwise the type is text. A column with no values but empty
 * ones is text. A year on its own (YYYY) is a number.
 */
export const inferColumnType = (
  values: readonly unknown[],
  kind: DataFileKind,
): InferredColumnType => {
  const present = values.filter((value) => !isEmptyValue(value));
  if (present.length === 0) return TEXT;
  if (present.every((value) => isNumberValue(value, kind))) return NUMBER;

  const resolutions = new Set(present.map(dateResolutionOf));
  const [resolution] = resolutions;
  if (resolutions.size === 1 && resolution !== undefined) {
    return { type: 'datetime', resolution };
  }
  return TEXT;
};

/** A value of a data file as text: a JSON value that is not text as JSON. */
const sampleText = (value: unknown): string =>
  typeof value === 'string' ? value : JSON.stringify(value);

/**
 * The first `SAMPLE_VALUE_COUNT` values of a column that are not empty, in
 * file order, as text.
 */
const sampleValuesOf = (values: readonly unknown[]): string[] => {
  const samples: string[] = [];
  for (const value of values) {
    if (samples.length === SAMPLE_VALUE_COUNT) break;
    if (!isEmptyValue(value)) samples.push(sampleText(value));
  }
  return samples;
};

/**
 * Each column of `columns`, with the type inferred from its values and the
 * first of its values that are not empty.
 */
const typedColumns = (
  columns: Iterable<string>,
  valuesOf: (column: string) => readonly unknown[],
  kind: DataFileKind,
): DataFileColumn[] =>
  Array.from(columns, (heading) => {
    const values = valuesOf(heading);
    return {
      heading,
      inferredType: inferColumnType(values, kind),
      sampleValues: sampleValuesOf(values),
    };
  });

/**
 * The kind of data file a file name names, by its extension, or `undefined`
 * for a file that is not a data file.
 */
export const dataFileKindOf = (name: string): DataFileKind | undefined => {
  const dot = name.lastIndexOf('.');
  if (dot === -1) return undefined;
  const extension = name.slice(dot + 1).toLowerCase();
  return extension === 'csv' || extension === 'json' ? extension : undefined;
};

const notANetwork = (message: string, cause?: unknown) =>
  new DataFileColumnsError(
    'json',
    message,
    cause === undefined ? undefined : { cause },
  );

/**
 * The attribute names of a JSON network's nodes, in the order in which they
 * first appear, each with the type inferred from the values that the nodes
 * have for it. Read as the interview reads the file: only `nodes`, and only
 * each node's attributes. Edge attributes never reach a node, so they are not
 * columns.
 *
 * Within one node the names come in the order that `Object.keys` gives, so a
 * name that is a whole number comes before the others, as it does whenever
 * the interview reads the node.
 */
const readJsonNetworkColumns = (content: string): DataFileColumn[] => {
  let network: unknown;
  try {
    network = JSON.parse(content);
  } catch (cause) {
    throw notANetwork('The data file is not valid JSON.', cause);
  }
  if (!isRecord(network)) {
    throw notANetwork('The data file is not a network.');
  }

  const { nodes } = network;
  if (nodes === undefined || nodes === null) return [];
  if (!Array.isArray(nodes)) {
    throw notANetwork("The data file's nodes are not a list.");
  }

  const valuesByColumn = new Map<string, unknown[]>();
  for (const node of nodes) {
    if (!isRecord(node)) {
      throw notANetwork('A node in the data file is not an object.');
    }
    const attributes = node[entityAttributesProperty];
    if (attributes === undefined) continue;
    if (!isRecord(attributes)) {
      throw notANetwork(
        'The attributes of a node in the data file are not an object.',
      );
    }
    for (const [name, value] of Object.entries(attributes)) {
      // A blank name cannot be a column of a mapping, so it is not a column.
      if (name === '') continue;
      const values = valuesByColumn.get(name);
      if (values === undefined) valuesByColumn.set(name, [value]);
      else values.push(value);
    }
  }
  return typedColumns(
    valuesByColumn.keys(),
    (column) => valuesByColumn.get(column) ?? [],
    'json',
  );
};

/**
 * The columns of a data file: the headings of a CSV file, in file order, or
 * the attribute names of a JSON network's nodes, in the order in which they
 * first appear. Each column is spelled exactly as the interview reads it, so
 * a column mapping stores it as returned here.
 *
 * Each column is given once. A CSV heading that is repeated is one column, in
 * the place where it first appears, because the interview keeps one value
 * for it in each row (the last one); a JSON attribute with a blank name is
 * left out.
 *
 * Each column comes with the type that an attribute created for it is given
 * (`inferColumnType`), inferred from the values that the interview reads for
 * the column, and with its first three values that are not empty.
 *
 * Rejects with a `DataFileColumnsError` when the content cannot be read as
 * its kind of file.
 */
export const readDataFileColumns = async ({
  content,
  kind,
}: {
  content: string;
  kind: DataFileKind;
}): Promise<readonly DataFileColumn[]> => {
  if (kind === 'json') return readJsonNetworkColumns(content);

  try {
    const { columns, rows } = await readRosterCsv(content);
    return typedColumns(
      new Set(columns),
      (column) =>
        rows.map(({ values }) =>
          Object.hasOwn(values, column) ? values[column] : undefined,
        ),
      'csv',
    );
  } catch (cause) {
    throw new DataFileColumnsError(
      'csv',
      'The data file could not be read as CSV.',
      { cause },
    );
  }
};

/**
 * The ids of the assets that a stage creates nodes from: a roster stage's
 * data file, and the data file of each side panel that does not show the
 * interview network. Reads a schema 8 or schema 9 document, which name these
 * in the same places.
 */
export const dataFileAssetIds = (protocol: unknown): string[] => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return [];

  const ids = new Set<string>();
  for (const stage of stages) {
    if (!isRecord(stage)) continue;
    if (
      stage.type === 'NameGeneratorRoster' &&
      typeof stage.dataSource === 'string'
    ) {
      ids.add(stage.dataSource);
    }
    if (!Array.isArray(stage.panels)) continue;
    for (const panel of stage.panels) {
      if (
        isRecord(panel) &&
        typeof panel.dataSource === 'string' &&
        panel.dataSource !== 'existing'
      ) {
        ids.add(panel.dataSource);
      }
    }
  }
  return Array.from(ids);
};

type DataFileAsset = Readonly<{
  id: string;
  name: string;
  data: Blob | string;
}>;

const stringField = (
  record: Record<string, unknown> | undefined,
  key: string,
): string | undefined => {
  const value = record?.[key];
  return typeof value === 'string' ? value : undefined;
};

/**
 * The columns of every data file that a stage of the protocol creates nodes
 * from, by asset id (the id that the stage names), each with the type
 * inferred from its values (`readDataFileColumns`).
 *
 * `assets` are the protocol's files as `extractProtocol` gives them: each has
 * its manifest id and its manifest name. An asset is found by its id only: a
 * manifest name need not be unique, so finding a missing file by its name
 * could read another resource's file. Its kind comes from the file name in the
 * manifest (`source`), or else from its name.
 *
 * An asset that is missing, is not a data file or cannot be read is left out,
 * so the caller can tell which files gave no columns.
 */
export const collectDataFileColumns = async (
  protocol: unknown,
  assets: readonly DataFileAsset[],
): Promise<Record<string, readonly DataFileColumn[]>> => {
  const manifest =
    isRecord(protocol) && isRecord(protocol.assetManifest)
      ? protocol.assetManifest
      : {};

  const read = await Promise.all(
    dataFileAssetIds(protocol).map(
      async (assetId): Promise<[string, readonly DataFileColumn[]][]> => {
        const definition = Object.hasOwn(manifest, assetId)
          ? manifest[assetId]
          : undefined;
        const entry = isRecord(definition) ? definition : undefined;
        const asset = assets.find((candidate) => candidate.id === assetId);
        if (!asset) return [];

        const source = stringField(entry, 'source');
        const kind =
          (source === undefined ? undefined : dataFileKindOf(source)) ??
          dataFileKindOf(asset.name);
        if (kind === undefined) return [];

        try {
          const content =
            typeof asset.data === 'string'
              ? asset.data
              : await asset.data.text();
          return [[assetId, await readDataFileColumns({ content, kind })]];
        } catch {
          return [];
        }
      },
    ),
  );

  return Object.fromEntries(read.flat());
};

/**
 * Which attribute each column of a data file matches, by column: a column
 * spelled exactly as an attribute's id matches that attribute; otherwise a
 * column whose heading is an attribute's name, compared in NFC, matches it.
 * Nothing else matches: a `<name>_x` or `<name>_<option>` heading is an
 * ordinary heading.
 *
 * Each attribute is matched by one column at most, so the result is a valid
 * column mapping. Matches by id are made first; then matches by name, in
 * column order.
 *
 * Compares as the interview has always paired a column with an attribute
 * (`getParentKeyByNameValue`), without its rules for parts of a location or
 * categorical attribute.
 */
export const matchColumnsToVariables = (
  columns: readonly string[],
  variables: Readonly<Record<string, Readonly<{ name: string }>>>,
): Record<string, string> => {
  const matched = new Map<string, string>();
  const taken = new Set<string>();

  for (const column of columns) {
    if (
      !matched.has(column) &&
      !taken.has(column) &&
      Object.hasOwn(variables, column)
    ) {
      matched.set(column, column);
      taken.add(column);
    }
  }

  const idsByName = new Map<string, string>();
  for (const [id, variable] of Object.entries(variables)) {
    const name = variable.name.normalize('NFC');
    if (!idsByName.has(name)) idsByName.set(name, id);
  }

  for (const column of columns) {
    if (matched.has(column)) continue;
    const id = idsByName.get(column.normalize('NFC'));
    if (id === undefined || taken.has(id)) continue;
    matched.set(column, id);
    taken.add(id);
  }

  // Built with Object.fromEntries, which defines own properties, so a column
  // called `__proto__` is just a column.
  return Object.fromEntries(
    columns.flatMap((column) => {
      const id = matched.get(column);
      return id === undefined ? [] : [[column, id]];
    }),
  );
};
