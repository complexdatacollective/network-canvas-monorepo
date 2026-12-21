import { entityAttributesProperty } from '@codaco/shared-consts';

import {
  dataFileColumnValues,
  type DataFileColumnValues,
  dataFileDateResolution,
  type DataFileKind,
  dataFileOptionValue,
  isDataFileList,
  isDataFileNumber,
  isEmptyDataFileValue,
} from './dataFileAnswers.ts';
import { readRosterCsv } from './readRosterCsv.ts';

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
 * One column of a data file: its heading, the type of its values, the first
 * few of its values that are not empty (`sampleValues`), which help a
 * researcher recognise the column, and what its values can be stored in
 * (`storableTypes`, `optionValues` and `optionGroups`, from
 * `dataFileColumnValues`), so that
 * it is mapped only to an attribute that can store them. The values come from
 * the file, so they may identify participants: a host that carries them
 * treats them as it treats the file's content.
 *
 * `containsLists` is `true` when at least one of the column's values is a
 * list (`isDataFileList`), and missing when none is. Schema 8 read a
 * categorical attribute's value from a list as the list and from any other
 * value as that single value, which its rules compared differently, so the
 * 8→9 migration reads it (`keepDataFileOptionRules`).
 */
export type DataFileColumn = Readonly<
  {
    heading: string;
    inferredType: InferredColumnType;
    sampleValues: readonly string[];
    containsLists?: true;
  } & DataFileColumnValues
>;

/** How many of a column's values `DataFileColumn.sampleValues` gives. */
const SAMPLE_VALUE_COUNT = 3;

const TEXT: InferredColumnType = Object.freeze({ type: 'text' });
const NUMBER: InferredColumnType = Object.freeze({ type: 'number' });

/**
 * The type of a new attribute for a column of a data file, from the column's
 * values (`kind` is the kind of file that they were read from).
 *
 * Empty values (an empty string, only spaces, or no value) are ignored. If
 * every value that is not empty is a number (`isDataFileNumber`), the type is
 * number; if every such value is a date that a datetime attribute stores,
 * all at the same resolution (YYYY-MM-DD, or YYYY-MM), the type is datetime
 * at that resolution; otherwise the type is text. A column with no values but empty
 * ones is text. A year on its own (YYYY) is a number.
 */
export const inferColumnType = (
  values: readonly unknown[],
  kind: DataFileKind,
): InferredColumnType => {
  const present = values.filter((value) => !isEmptyDataFileValue(value));
  if (present.length === 0) return TEXT;
  if (present.every((value) => isDataFileNumber(value, kind))) return NUMBER;

  // A year on its own is a number, so only whole dates and months are left.
  const resolutions = new Set(present.map(dataFileDateResolution));
  const [resolution] = resolutions;
  if (
    resolutions.size === 1 &&
    resolution !== undefined &&
    resolution !== 'year'
  ) {
    return { type: 'datetime', resolution };
  }
  return TEXT;
};

/**
 * The type that `inferColumnType` gives the values of two columns together,
 * from the type that it gives each column: that type when both columns have
 * it, and text otherwise. A number and a date, or a whole date and a month,
 * give text, as they do in one column. This is exact when both columns have a
 * value that is not empty. A column with only empty values is inferred as
 * text, so it makes the result text, which still stores every value.
 */
export const commonColumnType = (
  first: InferredColumnType,
  second: InferredColumnType,
): InferredColumnType => {
  if (first.type !== second.type) return TEXT;
  if (first.type === 'datetime' && second.type === 'datetime') {
    return first.resolution === second.resolution ? first : TEXT;
  }
  return first;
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
    if (!isEmptyDataFileValue(value)) samples.push(sampleText(value));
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
      ...dataFileColumnValues(values, kind),
      ...(values.some((value) => isDataFileList(value, kind))
        ? { containsLists: true as const }
        : {}),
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
 * The stage types whose stage creates nodes from a data file (`dataSource`):
 * the Name Generator Roster, and the two roster name generators that the 5→6
 * migration turns into one, without their side panels.
 */
const ROSTER_STAGE_TYPES = new Set([
  'NameGeneratorRoster',
  'NameGeneratorList',
  'NameGeneratorAutoComplete',
]);
const LEGACY_ROSTER_STAGE_TYPES = new Set([
  'NameGeneratorList',
  'NameGeneratorAutoComplete',
]);

/**
 * The ids of the assets that a stage creates nodes from: a roster stage's
 * data file, and the data file of each side panel that does not show the
 * interview network. Reads a document of any schema version, as a host reads
 * the files of a protocol before migrating it: schemas 1 to 5 had two roster
 * stage types, which name their data file in the same place, and whose side
 * panels the 5→6 migration removes.
 */
export const dataFileAssetIds = (protocol: unknown): string[] => {
  const stages = isRecord(protocol) ? protocol.stages : undefined;
  if (!Array.isArray(stages)) return [];

  const ids = new Set<string>();
  for (const stage of stages) {
    if (!isRecord(stage)) continue;
    if (
      typeof stage.type === 'string' &&
      ROSTER_STAGE_TYPES.has(stage.type) &&
      typeof stage.dataSource === 'string'
    ) {
      ids.add(stage.dataSource);
    }
    if (
      (typeof stage.type === 'string' &&
        LEGACY_ROSTER_STAGE_TYPES.has(stage.type)) ||
      !Array.isArray(stage.panels)
    ) {
      continue;
    }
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
 * Why the columns of a data file that a stage creates nodes from could not be
 * read: the protocol does not include the file (`missing`), or the file
 * cannot be read as a CSV file or a JSON network (`unreadable`).
 */
export type DataFileReadFailure = Readonly<{
  failure: 'missing' | 'unreadable';
}>;

/**
 * The columns of every data file that a stage of the protocol creates nodes
 * from, by asset id (the id that the stage names), each with the type
 * inferred from its values (`readDataFileColumns`), or why they could not be
 * read (`DataFileReadFailure`). Every data file that a stage reads has an
 * entry, so the 8→9 migration, which is given these, can say which file it
 * could not read and why.
 *
 * `assets` are the protocol's files as `extractProtocol` gives them: each has
 * its manifest id and its manifest name. An asset is found by its id only: a
 * manifest name need not be unique, so finding a missing file by its name
 * could read another resource's file. Its kind comes from the file name in the
 * manifest (`source`), or else from its name.
 *
 * A file that `assets` does not include is `missing`. A file that is not a
 * CSV file or a JSON network, or whose content cannot be read as its kind of
 * file, is `unreadable`.
 */
export const collectDataFileColumns = async (
  protocol: unknown,
  assets: readonly DataFileAsset[],
): Promise<Record<string, readonly DataFileColumn[] | DataFileReadFailure>> => {
  const manifest =
    isRecord(protocol) && isRecord(protocol.assetManifest)
      ? protocol.assetManifest
      : {};
  const missing: DataFileReadFailure = { failure: 'missing' };
  const unreadable: DataFileReadFailure = { failure: 'unreadable' };

  const read = await Promise.all(
    dataFileAssetIds(protocol).map(
      async (
        assetId,
      ): Promise<[string, readonly DataFileColumn[] | DataFileReadFailure]> => {
        const definition = Object.hasOwn(manifest, assetId)
          ? manifest[assetId]
          : undefined;
        const entry = isRecord(definition) ? definition : undefined;
        const asset = assets.find((candidate) => candidate.id === assetId);
        if (!asset) return [assetId, missing];

        const source = stringField(entry, 'source');
        const kind =
          (source === undefined ? undefined : dataFileKindOf(source)) ??
          dataFileKindOf(asset.name);
        if (kind === undefined) return [assetId, unreadable];

        try {
          const content =
            typeof asset.data === 'string'
              ? asset.data
              : await asset.data.text();
          return [assetId, await readDataFileColumns({ content, kind })];
        } catch {
          return [assetId, unreadable];
        }
      },
    ),
  );

  return Object.fromEntries(read);
};

/**
 * What a host knows about the files of a protocol that it is about to migrate:
 * the ids of the protocol's resources whose files it has
 * (`suppliedAssetIds`), and the columns of each data file that a stage
 * creates nodes from (`dataFileColumns`). These are dependencies of the 8→9
 * migration, which refuses a protocol whose resources list a file that the
 * host does not have (`MigrationResourceError`). Spread into the
 * dependencies that `migrateProtocol` is given.
 */
export type MigrationResources = Readonly<{
  suppliedAssetIds: readonly string[];
  dataFileColumns: Record<
    string,
    readonly DataFileColumn[] | DataFileReadFailure
  >;
}>;

/**
 * What the 8→9 migration is told about the files of `protocol`
 * (`MigrationResources`), from the files that the host has.
 *
 * `files` are the protocol's files as `extractProtocol` gives them (`assets`),
 * by manifest id. A host that has a file but does not read it, such as a host
 * that keeps the files of a protocol on a server and downloads only its data
 * files, gives the ids of all the files that it has as `supplied`; a file in
 * `files` is supplied in either case. The columns of each data file are read
 * from `files` (`collectDataFileColumns`).
 */
export const collectMigrationResources = async (
  protocol: unknown,
  files: readonly DataFileAsset[],
  supplied: Iterable<string> = [],
): Promise<MigrationResources> => ({
  suppliedAssetIds: Array.from(
    new Set([...files.map(({ id }) => id), ...supplied]),
  ),
  dataFileColumns: await collectDataFileColumns(protocol, files),
});

/** Whether a heading is a name, compared in NFC. */
const headingIsName = (heading: string, name: string): boolean =>
  name.normalize('NFC') === heading.normalize('NFC');

/**
 * Whether the heading of a column of a data file names the attribute whose id
 * is `id`: the heading is spelled exactly as the id, or it is the attribute's
 * name, compared in NFC.
 */
export const headingNamesVariable = (
  heading: string,
  id: string,
  variable: Readonly<{ name: string }> | undefined,
): boolean =>
  id === heading ||
  (variable !== undefined && headingIsName(heading, variable.name));

/** An attribute whose options a heading of a data file can name. */
type OptionColumnVariable = Readonly<{
  name?: string | undefined;
  options?: readonly Readonly<{ value: string | number | boolean }>[];
}>;

/** The option of an attribute that the heading of a column names. */
export type OptionColumnTarget = Readonly<{
  variable: string;
  option: string | number;
}>;

/**
 * The option that the heading of a column of a data file names, or
 * `undefined` when it names none: a heading `<name>_<value>` or
 * `<id>_<value>`, where `<name>` is the name of one of `variables`, compared
 * in NFC, `<id>` is its id, and `<value>` names one of its options
 * (`dataFileOptionValue`). This is the heading that the network exporter
 * writes for each option of a categorical attribute
 * (`categoricalOptionColumn`), whose column is true or false for the option.
 *
 * A name, an id and an option value may each contain an underscore, so every
 * underscore of the heading is tried as the end of the name, from left to
 * right, and then as the end of the id. The first attribute that the start of
 * the heading names and that has an option that the rest names is the
 * result. Only the attributes in `variables` that have options are
 * considered, whatever their type, so the caller decides which attributes a
 * heading can name. A Boolean option value is never named.
 */
export const optionColumnTarget = (
  heading: string,
  variables: Readonly<Record<string, OptionColumnVariable>>,
): OptionColumnTarget | undefined => {
  const withOptions = Object.entries(variables).filter(
    ([, variable]) => (variable.options?.length ?? 0) > 0,
  );
  const splits: [prefix: string, rest: string][] = [];
  for (
    let index = heading.indexOf('_');
    index !== -1;
    index = heading.indexOf('_', index + 1)
  ) {
    const prefix = heading.slice(0, index);
    const rest = heading.slice(index + 1);
    if (prefix !== '' && rest !== '') splits.push([prefix, rest]);
  }
  const optionOf = (
    id: string,
    variable: OptionColumnVariable,
    rest: string,
  ): OptionColumnTarget | undefined => {
    const option = dataFileOptionValue(
      variable.options ?? [],
      rest.normalize('NFC'),
    );
    return option === undefined || typeof option === 'boolean'
      ? undefined
      : { variable: id, option };
  };

  for (const [prefix, rest] of splits) {
    for (const [id, variable] of withOptions) {
      if (variable.name === undefined || !headingIsName(prefix, variable.name))
        continue;
      const target = optionOf(id, variable, rest);
      if (target !== undefined) return target;
    }
  }
  for (const [prefix, rest] of splits) {
    const match = withOptions.find(([id]) => id === prefix);
    if (match === undefined) continue;
    const target = optionOf(match[0], match[1], rest);
    if (target !== undefined) return target;
  }
  return undefined;
};

/**
 * Which attribute each column of a data file matches whole, by column
 * (`headingNamesVariable`): a column spelled exactly as an attribute's id
 * matches that attribute; otherwise a column whose heading is an attribute's
 * name, compared in NFC, matches it. A heading such as `Category_friend`
 * matches only an attribute with that whole id or name; the option that it
 * names is read by `optionColumnTarget`.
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

  const entries = Object.entries(variables);
  for (const column of columns) {
    if (matched.has(column)) continue;
    // The first attribute with the name, even when a column is already
    // mapped to it: a later attribute with the same name is not tried.
    const id = entries.find(([, variable]) =>
      headingIsName(column, variable.name),
    )?.[0];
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
