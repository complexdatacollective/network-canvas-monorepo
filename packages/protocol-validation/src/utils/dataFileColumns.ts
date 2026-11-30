import { entityAttributesProperty } from '@codaco/shared-consts';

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
 * first appear. Read as the interview reads the file: only `nodes`, and only
 * each node's attributes. Edge attributes never reach a node, so they are not
 * columns.
 *
 * Within one node the names come in the order that `Object.keys` gives, so a
 * name that is a whole number comes before the others, as it does whenever
 * the interview reads the node.
 */
const readJsonNetworkColumns = (content: string): string[] => {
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

  const columns = new Set<string>();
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
    for (const name of Object.keys(attributes)) {
      // A blank name cannot be a column of a mapping, so it is not a column.
      if (name !== '') columns.add(name);
    }
  }
  return Array.from(columns);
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
 * Rejects with a `DataFileColumnsError` when the content cannot be read as
 * its kind of file.
 */
export const readDataFileColumns = async ({
  content,
  kind,
}: {
  content: string;
  kind: DataFileKind;
}): Promise<readonly string[]> => {
  if (kind === 'json') return readJsonNetworkColumns(content);

  try {
    const { columns } = await readRosterCsv(content);
    return Array.from(new Set(columns));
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
 * from, by asset id (the id that the stage names).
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
): Promise<Record<string, readonly string[]>> => {
  const manifest =
    isRecord(protocol) && isRecord(protocol.assetManifest)
      ? protocol.assetManifest
      : {};

  const read = await Promise.all(
    dataFileAssetIds(protocol).map(
      async (assetId): Promise<[string, readonly string[]][]> => {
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
