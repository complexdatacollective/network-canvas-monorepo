import {
  CodebookNameSchema,
  normalizeCodebookName,
} from '@codaco/shared-consts';

import { labelComparisonKey } from '../../localization/duplicateLabels.ts';
import {
  MigrationResourceError,
  type MigrationResourcePlace,
} from '../../migration/errors.ts';
import {
  commonColumnType,
  type DataFileColumn,
  type DataFileReadFailure,
  type InferredColumnType,
  matchColumnsToVariables,
  optionColumnTarget,
} from '../../utils/dataFileColumns.ts';
import { deterministicVariableId } from './codebook-ids.ts';
import { canSearchRosterBy } from './common/data-file-columns.ts';
import { keepDataFileOptionRules } from './data-file-option-rules.ts';
import { removeRules } from './rule-removal.ts';

/**
 * The property by which a schema 8 sort rule sorts items in the order in which
 * they already are, rather than by an attribute. Schema 9 has the contextual
 * attribute "Existing order" instead (`existingOrderSortRules`).
 */
export const SCHEMA_8_EXISTING_ORDER = '*';

/**
 * The columns of each data file that a stage creates nodes from, by asset id,
 * each with the type inferred from its values, or why the file could not be
 * read, as `collectDataFileColumns` reads them from the protocol's files. The
 * 8→9 migration cannot read files, so a host that has them reads the columns
 * first and passes them as the migration's `dataFileColumns` dependency. The
 * migration reads only each column's heading and type, and whether it
 * contains lists, not its sample values.
 */
export type DataFileColumns = Readonly<
  Record<
    string,
    | readonly Pick<
        DataFileColumn,
        'heading' | 'inferredType' | 'containsLists'
      >[]
    | DataFileReadFailure
  >
>;

/**
 * One column of a data file and the attribute that it is stored in, or the
 * option of a categorical attribute that it is mapped to, as a column mapping
 * (`ColumnMappingSchema`) stores it before validation.
 */
type MappedColumn = {
  column: string;
  variable: string;
  option?: string | number;
};

/**
 * How the columns of a data file are mapped (`mapping`), and the attribute
 * that each column that the roster's settings can name gives
 * (`settingTargets`): each column mapped to a whole attribute, and each
 * column that the file does not have whose attribute the file gives by the
 * columns of its options. A column mapped to an option is not listed, as
 * schema 8 stored no attribute under its heading.
 */
type ColumnsMapping = Readonly<{
  mapping: MappedColumn[];
  settingTargets: ReadonlyMap<string, string>;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Each item of `items` once, in the order in which it first appears. */
const unique = (items: readonly string[]): string[] =>
  Array.from(new Set(items));

const TEXT: InferredColumnType = { type: 'text' };

/** A type that `inferColumnType` gives, read defensively. */
const asInferredType = (value: unknown): InferredColumnType | undefined => {
  if (!isRecord(value)) return undefined;
  if (value.type === 'text' || value.type === 'number') {
    return { type: value.type };
  }
  if (
    value.type === 'datetime' &&
    (value.resolution === 'full' || value.resolution === 'month')
  ) {
    return { type: 'datetime', resolution: value.resolution };
  }
  return undefined;
};

// The namespace that the ids of the attributes created for columns are named
// in. Changing it changes the id of every attribute that the migration
// creates for a column.
const createdVariableIdFor = deterministicVariableId(
  '45d52ace-b7c1-4a09-b0a7-bc6f46d4e5aa',
);

/**
 * The id of the attribute created for `column` of the data file `assetId` on
 * the node type `type`. The same file, node type and column always give the
 * same id, so one protocol migrated twice gets the same attributes, and two
 * stages that read the same file for the same node type share them.
 */
const createdVariableId = (assetId: string, type: string, column: string) =>
  createdVariableIdFor(JSON.stringify([assetId, type, column]));

/**
 * What the migration reads of a column supplied for a data file: the type
 * inferred from its values, and whether one of them is a list
 * (`DataFileColumn`).
 */
type SuppliedColumn = Readonly<{
  type: InferredColumnType;
  containsLists: boolean;
}>;

/**
 * The headings of the columns supplied for `assetId`, each with what the
 * migration reads of it (`SuppliedColumn`), or why there are none: no columns
 * were passed for the file (`missing`, as a host passes the columns of every
 * file that it has), or the host could not read the file. Read defensively,
 * as a host passes the dependency untyped. A heading given twice keeps what
 * was given for it first.
 */
const suppliedColumns = (
  dataFileColumns: unknown,
  assetId: string,
): ReadonlyMap<string, SuppliedColumn> | DataFileReadFailure['failure'] => {
  if (!isRecord(dataFileColumns) || !Object.hasOwn(dataFileColumns, assetId)) {
    return 'missing';
  }
  const columns = dataFileColumns[assetId];
  if (!Array.isArray(columns)) {
    return isRecord(columns) && columns.failure === 'missing'
      ? 'missing'
      : 'unreadable';
  }
  const byHeading = new Map<string, SuppliedColumn>();
  for (const column of columns) {
    if (!isRecord(column) || typeof column.heading !== 'string') continue;
    if (byHeading.has(column.heading)) continue;
    byHeading.set(column.heading, {
      type: asInferredType(column.inferredType) ?? TEXT,
      containsLists: column.containsLists === true,
    });
  }
  return byHeading;
};

/**
 * The type inferred for a column (`inferColumnType`), or `undefined` for a
 * column that the file does not have, which has no values.
 */
type ColumnType = InferredColumnType | undefined;

/**
 * Each attribute that the migration created, with the type inferred from the
 * values of every column mapped to it so far. Columns of several files are
 * mapped to one created attribute when their headings give it the same name.
 */
type CreatedAttributes = Map<Record<string, unknown>, ColumnType>;

/**
 * The type inferred from the values of every column mapped to an attribute,
 * from the type inferred so far and the type of one more column.
 */
const withColumnType = (current: ColumnType, column: ColumnType): ColumnType =>
  current === undefined || column === undefined
    ? (current ?? column)
    : commonColumnType(current, column);

/**
 * A new attribute called `name`, of the type inferred for its columns. A date
 * at month resolution is entered with a date picker that asks for a month.
 */
const createdVariable = (
  name: string,
  inferred: InferredColumnType,
): Record<string, unknown> => {
  if (inferred.type !== 'datetime') return { name, type: inferred.type };
  return inferred.resolution === 'month'
    ? {
        name,
        type: 'datetime',
        component: 'DatePicker',
        parameters: { type: 'month' },
      }
    : { name, type: 'datetime' };
};

/** A place in a roster stage's settings that names a column or attribute. */
type SettingSite = Readonly<{
  /** The column or attribute named there. */
  value: string;
  /** Names `variable` there instead. */
  write: (variable: string) => void;
}>;

/** The list `list` of a stage's settings `options`, or none. */
const listOf = (options: unknown, list: string): unknown[] => {
  if (!isRecord(options)) return [];
  const items = options[list];
  return Array.isArray(items) ? items : [];
};

/**
 * Every place in a roster stage's card, sort and search settings that names a
 * column of its data file or, once the stage maps its columns, an attribute.
 * In schema 8 each names a heading of the file. The sort key for the existing
 * order names neither, so it is not listed.
 */
const rosterSettingSites = (stage: Record<string, unknown>): SettingSite[] => {
  const sites: SettingSite[] = [];
  const addItems = (items: unknown[], key: string) => {
    for (const item of items) {
      if (!isRecord(item)) continue;
      const value = item[key];
      if (typeof value === 'string' && value !== SCHEMA_8_EXISTING_ORDER) {
        sites.push({
          value,
          write: (variable) => {
            item[key] = variable;
          },
        });
      }
    }
  };

  addItems(listOf(stage.cardOptions, 'additionalProperties'), 'variable');
  addItems(listOf(stage.sortOptions, 'sortableProperties'), 'variable');
  addItems(listOf(stage.sortOptions, 'sortOrder'), 'property');

  const matchProperties = listOf(stage.searchOptions, 'matchProperties');
  matchProperties.forEach((value, index) => {
    if (typeof value !== 'string') return;
    sites.push({
      value,
      write: (variable) => {
        matchProperties[index] = variable;
      },
    });
  });
  return sites;
};

/** Keeps the items of the list `list` of a stage's settings that `keep` accepts. */
const filterList = (
  options: unknown,
  list: string,
  keep: (item: unknown) => boolean,
) => {
  if (!isRecord(options) || !Array.isArray(options[list])) return;
  options[list] = options[list].filter(keep);
};

/**
 * Keeps the items of a roster stage's search setting that `keep` accepts, and
 * removes the setting when nothing is left to search, as the schema 8
 * migration removes an empty one.
 */
const keepSearchedItems = (
  stage: Record<string, unknown>,
  keep: (item: unknown) => boolean,
) => {
  filterList(stage.searchOptions, 'matchProperties', keep);
  if (
    isRecord(stage.searchOptions) &&
    Array.isArray(stage.searchOptions.matchProperties) &&
    stage.searchOptions.matchProperties.length === 0
  ) {
    delete stage.searchOptions;
  }
};

/**
 * Removes from a roster stage's search setting each attribute that a search
 * cannot match, because it is not a Text or Number attribute
 * (`canSearchRosterBy`).
 */
const dropUnsearchableAttributes = (
  stage: Record<string, unknown>,
  variables: unknown,
) =>
  keepSearchedItems(stage, (item) => {
    if (typeof item !== 'string' || !isRecord(variables)) return true;
    const variable = Object.hasOwn(variables, item)
      ? variables[item]
      : undefined;
    return !isRecord(variable) || canSearchRosterBy(variable);
  });

/**
 * Removes from a roster stage's card, sort and search settings each item that
 * names a column that `isMapped` refuses: a column whose heading matches an
 * encrypted attribute, or cannot be the name of an attribute, or a column that
 * gives a layout's position (`schema8LayoutColumn`). No attribute stores that
 * column, so the setting could name nothing. Schema 8 turned a CSV file's
 * coordinate columns into the layout's position, so a setting that named one
 * found nothing then either. The sort key for the existing order names no
 * column, so it is kept.
 */
const dropUnmappedSettings = (
  stage: Record<string, unknown>,
  isMapped: (column: string) => boolean,
) => {
  const keeps = (value: unknown) =>
    typeof value !== 'string' ||
    value === SCHEMA_8_EXISTING_ORDER ||
    isMapped(value);
  const keepsItem = (key: string) => (item: unknown) =>
    !isRecord(item) || keeps(item[key]);

  filterList(stage.cardOptions, 'additionalProperties', keepsItem('variable'));
  filterList(stage.sortOptions, 'sortableProperties', keepsItem('variable'));
  filterList(stage.sortOptions, 'sortOrder', keepsItem('property'));
  keepSearchedItems(stage, keeps);
};

/**
 * Whether a schema 8 attribute is a layout, which becomes a layout of the
 * codebook rather than an attribute (`moveLayoutVariablesToLayouts`). A
 * column that gives its positions is not mapped (`schema8LayoutColumn`): the
 * interview reads a layout's positions from a data file by the layout's name,
 * or by a name the node type gives it in `rosterLayoutNames`, and a filter
 * rule about it still reads those positions.
 */
const isLayoutVariable = (variable: unknown): boolean =>
  isRecord(variable) && variable.type === 'layout';

/** The manifest entry of the asset `assetId`, if the protocol lists it. */
const manifestEntry = (
  protocol: Record<string, unknown>,
  assetId: string,
): Record<string, unknown> | undefined => {
  const manifest = isRecord(protocol.assetManifest)
    ? protocol.assetManifest
    : {};
  const entry = Object.hasOwn(manifest, assetId)
    ? manifest[assetId]
    : undefined;
  return isRecord(entry) ? entry : undefined;
};

/**
 * The name by which a researcher knows the data file `assetId`: its name
 * among the protocol's resources, or else its file name, or else its id.
 */
const fileNameOf = (protocol: Record<string, unknown>, assetId: string) => {
  const entry = manifestEntry(protocol, assetId);
  if (typeof entry?.name === 'string' && entry.name !== '') return entry.name;
  if (typeof entry?.source === 'string' && entry.source !== '') {
    return entry.source;
  }
  return assetId;
};

/**
 * Whether schema 8 read the data file `assetId` as a CSV file, by the
 * extension of the file name in the asset manifest (`source`, or else
 * `name`), as its roster loader did (`loadExternalData`). Schema 8 read
 * coordinate columns only from a CSV file (`getVariableTypeReplacements`).
 */
const schema8ReadsCsv = (
  protocol: Record<string, unknown>,
  assetId: string,
) => {
  const entry = manifestEntry(protocol, assetId);
  if (entry === undefined) return false;
  const fileName =
    typeof entry.source === 'string'
      ? entry.source
      : typeof entry.name === 'string'
        ? entry.name
        : undefined;
  return fileName?.split('.').pop() === 'csv';
};

/**
 * The names that each attribute had in schema 8, where the migration has
 * changed it (`removeXmlIllegalCharactersFromNames`), by attribute. A data
 * file's headings name attributes as schema 8 named them, so they are
 * matched against these names.
 */
export type Schema8Names = ReadonlyMap<object, string>;

/**
 * How the columns of the protocol's data files are mapped: the attributes
 * that the migration has created so far (`CreatedAttributes`), the schema 8
 * names of the attributes (`Schema8Names`), and, for each node type, the name
 * by which its data files have given positions in each layout so far
 * (`LayoutNameReadings`).
 */
type ColumnMigration = Readonly<{
  protocol: Record<string, unknown>;
  created: CreatedAttributes;
  schema8Names: Schema8Names;
  layoutNames: Map<Record<string, unknown>, LayoutNameReadings>;
}>;

/**
 * The layout attribute that each name, in NFC, has given positions in, with
 * the data file and the headings that read it, for one node type.
 */
type LayoutNameReadings = Map<
  string,
  LayoutColumn & { file: string; columns: readonly string[] }
>;

/** The name that an attribute had in schema 8, if it has a name. */
const schema8NameOf = (
  variable: unknown,
  schema8Names: Schema8Names,
): string | undefined => {
  if (!isRecord(variable)) return undefined;
  const original = schema8Names.get(variable);
  if (original !== undefined) return original;
  return typeof variable.name === 'string' ? variable.name : undefined;
};

/** The name of each attribute that has one, by id. */
const namedVariables = (
  variables: Record<string, unknown>,
  nameOf: (variable: unknown) => string | undefined = (variable) =>
    isRecord(variable) && typeof variable.name === 'string'
      ? variable.name
      : undefined,
): Record<string, { name: string }> =>
  Object.fromEntries(
    Object.entries(variables).flatMap(([id, variable]) => {
      const name = nameOf(variable);
      return name === undefined ? [] : [[id, { name }]];
    }),
  );

/**
 * A heading of a data file that gave a position in a layout attribute in
 * schema 8: the attribute's key, the name that the heading read it by
 * (`name`: the whole heading, or the heading without `_x` or `_y`), whether
 * that name is the attribute's key rather than its name, and the coordinate
 * that the heading gave (`axis`), or none for a whole position.
 */
type LayoutColumn = Readonly<{
  key: string;
  name: string;
  byKey: boolean;
  axis?: 'x' | 'y';
}>;

/**
 * The layout attribute of the node type whose position a data file's column
 * gave in schema 8 (`LayoutColumn`), or `undefined` for a column that gave no
 * position. `variables` are the node type's schema 8 attributes, without
 * those that the migration created, and `names` are their schema 8 names.
 *
 * Schema 8 paired a heading with an attribute of the stage's node type
 * (`getParentKeyByNameValue`): first one whose key is the heading or whose
 * name is the heading in NFC, and a layout attribute paired that way gave a
 * whole position. Otherwise, in a CSV file (`csv`), a heading ending in `_x`
 * or `_y` gave one coordinate of the layout attribute whose name is the rest
 * of the heading, in NFC, or else whose key is: a column `<name>_x` or
 * `<key>_y`. The rest naming an attribute that is not a layout gave no
 * coordinate. Names and keys are compared with their case. A JSON network's
 * `_x` and `_y` attributes were kept as attributes, which the roster's
 * settings could name, so they give no coordinate here.
 *
 * Schema 8 did not read a coordinate by a key that contains an underscore.
 * Such a column is recognised too, because a column named after a layout is
 * read as its coordinate rather than stored in a new attribute.
 */
const schema8LayoutColumn = (
  variables: Record<string, unknown>,
  names: Record<string, { name: string }>,
  column: string,
  csv: boolean,
): LayoutColumn | undefined => {
  const named = Object.entries(names);
  const nameMatch = (text: string) => {
    const target = text.normalize('NFC');
    return named.find(([, { name }]) => name.normalize('NFC') === target)?.[0];
  };
  const layoutKey = (key: string) =>
    Object.hasOwn(variables, key) && isLayoutVariable(variables[key])
      ? key
      : undefined;

  if (Object.hasOwn(variables, column)) {
    const key = layoutKey(column);
    return key === undefined ? undefined : { key, name: column, byKey: true };
  }
  const whole = nameMatch(column);
  if (whole !== undefined) {
    const key = layoutKey(whole);
    return key === undefined ? undefined : { key, name: column, byKey: false };
  }
  if (!csv || !(column.endsWith('_x') || column.endsWith('_y'))) {
    return undefined;
  }
  const axis = column.endsWith('_x') ? 'x' : 'y';
  const rest = column.slice(0, -2);
  const byName = nameMatch(rest);
  if (byName !== undefined) {
    const key = layoutKey(byName);
    return key === undefined
      ? undefined
      : { key, name: rest, byKey: false, axis };
  }
  const key = layoutKey(rest);
  return key === undefined ? undefined : { key, name: rest, byKey: true, axis };
};

/**
 * A heading of a data file that gave schema 8 one option of a categorical
 * attribute: the attribute's key, and the option's value in schema 9.
 */
type OptionColumn = Readonly<{ key: string; option: string | number }>;

/** Whether a heading is `<key>_x` or `<key>_y`, a coordinate's heading. */
const isCoordinateOf = (column: string, key: string) =>
  column === `${key}_x` || column === `${key}_y`;

const optionsOf = (variable: unknown): { value: string | number }[] => {
  if (!isRecord(variable) || !Array.isArray(variable.options)) return [];
  return variable.options.flatMap((option: unknown) =>
    isRecord(option) &&
    (typeof option.value === 'string' || typeof option.value === 'number')
      ? [{ value: option.value }]
      : [],
  );
};

/**
 * The option of a categorical attribute of the node type that a column of a
 * CSV file selected in schema 8 (`OptionColumn`), or `undefined` for a column
 * that selected none. `variables` are the node type's schema 8 attributes,
 * without those that the migration created, and `names` are their schema 8
 * names.
 *
 * Schema 8 read such a column, which the network exporter writes for each
 * option of a categorical attribute, as true or false for the option: a
 * heading `<name>_<option>` or `<key>_<option>`, where `<name>` is the schema
 * 8 name of a categorical attribute, compared in NFC, and `<key>` its key.
 * Only a heading that matched no attribute by its key or name was read this
 * way. Schema 8 read it (`getParentKeyByNameValue`):
 *
 * - Not at all when the heading ends in `_x` or `_y` and the rest of it is
 *   the name of an attribute of any type, compared in NFC. Schema 8 read such
 *   a heading as a coordinate of that attribute before it looked for an
 *   option, and a coordinate of an attribute that is not a layout gave
 *   nothing. The heading is tested, not the option that it resolves to, so
 *   an option `x` that a heading spells `x ` is still read.
 * - By the attribute's name first, trying every underscore of the heading as
 *   the end of the name, as a name and an option may both contain one. The
 *   first attribute with that name and an option that the rest names
 *   (`dataFileOptionValue`) ends the search. Only when that attribute is
 *   categorical is the column read as its option: schema 8 renamed a heading
 *   for an ordinal attribute's option too, and then stored it as it was.
 * - Otherwise by the attribute's key, with the rest naming the option. A
 *   heading `<key>_x` or `<key>_y` is not read, as schema 8 read it as a
 *   coordinate.
 *
 * Only a CSV file was read this way (`getVariableTypeReplacements`): a JSON
 * network's attributes are already typed, so a JSON network's `<name>_<option>`
 * attribute was kept as an attribute, which the migration maps as any other
 * column.
 *
 * The rest of a heading that names none of the attribute's options selected
 * that text in schema 8, as if it were an option. Schema 9 cannot store an
 * answer that is not an option, so such a column is not read as an option.
 * It is an ordinary column, which gets an attribute of its own, as every
 * column that matches no attribute does, and its values are kept there.
 *
 * The heading is read by the function that Architect uses when it maps a
 * data file's columns automatically (`optionColumnTarget`), which differs
 * from schema 8 in two ways. Schema 8 did not read an option by the name of an attribute
 * whose key contains an underscore, because it looked the attribute up again
 * by the heading up to its first underscore; such a column is read as an
 * option too, as `schema8LayoutColumn` reads a coordinate by such a key. And
 * schema 8 read a key only up to the first underscore of the heading; every
 * underscore is tried, as for a name, so a key that contains an underscore
 * is read too.
 */
const schema8OptionColumn = (
  variables: Record<string, unknown>,
  names: Record<string, { name: string }>,
  column: string,
): OptionColumn | undefined => {
  const isCategorical = (key: string) =>
    Object.hasOwn(variables, key) &&
    isRecord(variables[key]) &&
    variables[key].type === 'categorical';
  const isName = (text: string) => {
    const target = text.normalize('NFC');
    return Object.values(names).some(
      ({ name }) => name.normalize('NFC') === target,
    );
  };

  if (
    (column.endsWith('_x') || column.endsWith('_y')) &&
    isName(column.slice(0, -2))
  ) {
    return undefined;
  }

  // Every attribute with options, of any type, so that an ordinal
  // attribute's option ends the search as it did in schema 8.
  const target = optionColumnTarget(
    column,
    Object.fromEntries(
      Object.keys(variables).map((key) => [
        key,
        {
          name: Object.hasOwn(names, key) ? names[key]?.name : undefined,
          options: optionsOf(variables[key]),
        },
      ]),
    ),
  );
  if (
    target === undefined ||
    !isCategorical(target.variable) ||
    isCoordinateOf(column, target.variable)
  ) {
    return undefined;
  }
  return { key: target.variable, option: target.option };
};

/**
 * Refuses the migration (`MigrationResourceError`) when the columns of the
 * data file `file` that gave positions in schema 8 (`readings`, by heading)
 * cannot give the same positions in schema 9:
 *
 * - Two headings gave the same position, or the same coordinate of one, in
 *   one layout attribute. During the interview a node gets each position
 *   from one column only, and refuses a data file with two.
 * - One name gave positions in two layout attributes: a heading `<key>` gave
 *   a whole position in the layout attribute whose key it is, and a heading
 *   `<key>_x` or `<key>_y` gave a coordinate in the one whose name is that
 *   key. During the interview a heading reaches a layout by one name, and a
 *   node type gives a name to one layout only (`rosterLayoutNames`), so one
 *   name cannot mean both. That is so across every data file that a stage
 *   reads for the node type, so the names that its earlier files used are
 *   kept in `seen`, and the names of this file are added to them.
 *
 * `names` are the schema 8 names of the node type's attributes, by key, which
 * the message names each layout attribute by.
 */
const refuseLayoutColumnClashes = (
  file: string,
  readings: ReadonlyMap<string, LayoutColumn>,
  names: Record<string, { name: string }>,
  seen: LayoutNameReadings,
) => {
  const layoutName = (key: string) =>
    Object.hasOwn(names, key) ? (names[key]?.name ?? key) : key;

  const byPosition = new Map<
    string,
    { reading: LayoutColumn; columns: string[] }
  >();
  for (const [column, reading] of readings) {
    const position = JSON.stringify([reading.key, reading.axis ?? null]);
    const columns = byPosition.get(position)?.columns ?? [];
    byPosition.set(position, { reading, columns: [...columns, column] });
  }
  for (const { reading, columns } of byPosition.values()) {
    if (columns.length < 2) continue;
    throw new MigrationResourceError({
      kind: 'layoutPositionClash',
      file,
      layout: layoutName(reading.key),
      ...(reading.axis === undefined ? {} : { axis: reading.axis }),
      columns,
    });
  }

  const byName = new Map<string, { reading: LayoutColumn; column: string }[]>();
  for (const [column, reading] of readings) {
    const name = reading.name.normalize('NFC');
    byName.set(name, [...(byName.get(name) ?? []), { reading, column }]);
  }
  for (const [name, here] of byName) {
    const columns = here.map(({ column }) => column);
    const keys = new Set(here.map(({ reading }) => reading.key));
    const earlier = seen.get(name);
    const [first] = here;
    if (first === undefined) continue;
    if (keys.size === 1 && (earlier === undefined || keys.has(earlier.key))) {
      if (earlier === undefined) {
        seen.set(name, { ...first.reading, file, columns });
      }
      continue;
    }
    const all = [
      ...here.map(({ reading }) => reading),
      ...(earlier === undefined ? [] : [earlier]),
    ];
    const idKey = (all.find(({ byKey }) => byKey) ?? first.reading).key;
    const nameKey = (all.find(({ key }) => key !== idKey) ?? first.reading).key;
    throw new MigrationResourceError({
      kind: 'layoutNameClash',
      name: first.reading.name,
      idLayout: layoutName(idKey),
      nameLayout: layoutName(nameKey),
      columns:
        earlier === undefined || keys.size > 1
          ? [{ file, columns }]
          : [
              { file: earlier.file, columns: earlier.columns },
              { file, columns },
            ],
    });
  }
};

/**
 * Adds each layout key in `keys` to the names by which a data file of the
 * node type `definition` names its layouts (`rosterLayoutNames`), as schema 8
 * read a column named with a layout attribute's key (`schema8LayoutColumn`).
 * The interview reads a layout's positions only by its name or by one of
 * those names, and the migration may give the layout a new id, so the key is
 * kept as a name. `moveLayoutVariablesToLayouts` keeps it with the names that
 * it adds.
 */
const keepLayoutKeysAsRosterNames = (
  definition: Record<string, unknown>,
  keys: ReadonlySet<string>,
) => {
  if (keys.size === 0) return;
  const names = isRecord(definition.rosterLayoutNames)
    ? definition.rosterLayoutNames
    : {};
  definition.rosterLayoutNames = {
    ...names,
    ...Object.fromEntries([...keys].map((key) => [key, key])),
  };
};

/**
 * The attributes of the node type `type` that the node rules of a side
 * panel's filter name, each with the id that the rule names it by and its
 * schema 8 name.
 */
const filterRuleAttributes = (
  panel: Record<string, unknown>,
  type: string,
  definition: Record<string, unknown>,
  schema8Names: Schema8Names,
): { rule: unknown; attribute: string; name: string | undefined }[] => {
  const { filter } = panel;
  if (!isRecord(filter) || !Array.isArray(filter.rules)) return [];
  const variables = isRecord(definition.variables) ? definition.variables : {};
  return filter.rules.flatMap((rule: unknown) => {
    if (!isRecord(rule) || rule.type !== 'node' || !isRecord(rule.options)) {
      return [];
    }
    const { options } = rule;
    if (options.type !== type || typeof options.attribute !== 'string') {
      return [];
    }
    const variable = Object.hasOwn(variables, options.attribute)
      ? variables[options.attribute]
      : undefined;
    return [
      {
        rule,
        attribute: options.attribute,
        name: schema8NameOf(variable, schema8Names),
      },
    ];
  });
};

/**
 * The columns that a side panel's filter rules name. Under schema 8 a row of
 * the panel's file kept every column, under its heading, and a rule about an
 * attribute read the column whose heading is the attribute's name. Each such
 * column is mapped, even when the file does not have it, so that the rule
 * still reads the attribute.
 */
const filterRuleColumns = (
  panel: Record<string, unknown>,
  type: string,
  definition: Record<string, unknown>,
  schema8Names: Schema8Names,
): string[] =>
  filterRuleAttributes(panel, type, definition, schema8Names).flatMap(
    ({ name }) => (name === undefined ? [] : [name]),
  );

/**
 * Removes from a side panel's filter each rule about an attribute of the
 * node type that no column is mapped to. Every other attribute that a rule
 * names is mapped by then (`filterRuleColumns`), so in practice this is an
 * attribute that is encrypted: a data file is not encrypted, so no column can
 * be stored in it, and a rule about it is removed rather than kept as a rule
 * that reads no value. The rules go as `removeRules` describes. Removing one
 * can change which rows the panel lists (a filter whose only rule was "has an
 * answer" listed no one, and lists everyone once it is removed). A rule about
 * an attribute that the codebook does not have is left for validation to
 * report.
 */
const dropUnmappedFilterRules = (
  panel: Record<string, unknown>,
  type: string,
  definition: Record<string, unknown>,
  schema8Names: Schema8Names,
  mapped: ReadonlySet<string>,
) => {
  const { filter } = panel;
  if (!isRecord(filter) || !Array.isArray(filter.rules)) return;
  const variables = isRecord(definition.variables) ? definition.variables : {};
  const unmapped = new Set(
    filterRuleAttributes(panel, type, definition, schema8Names).flatMap(
      ({ rule, attribute, name }) =>
        name !== undefined &&
        !mapped.has(attribute) &&
        !(
          Object.hasOwn(variables, attribute) &&
          isLayoutVariable(variables[attribute])
        )
          ? [rule]
          : [],
    ),
  );
  removeRules(panel, 'filter', (rule) => unmapped.has(rule));
};

/** The node type definition a stage's subject names, if there is one. */
const subjectNodeType = (
  codebook: unknown,
  stage: Record<string, unknown>,
): { type: string; definition: Record<string, unknown> } | undefined => {
  const { subject } = stage;
  if (
    !isRecord(subject) ||
    subject.entity !== 'node' ||
    typeof subject.type !== 'string'
  ) {
    return undefined;
  }
  const types =
    isRecord(codebook) && isRecord(codebook.node) ? codebook.node : undefined;
  if (!types || !Object.hasOwn(types, subject.type)) return undefined;
  const definition = types[subject.type];
  return isRecord(definition) ? { type: subject.type, definition } : undefined;
};

/**
 * A name for a new attribute made from `heading`, as Architect writes a name
 * as it is typed (NFC, then trimmed), or `undefined` when the heading cannot
 * be a name. A name that another attribute of the node type already has,
 * ignoring case, is followed by a number, such as "age 2", as
 * `repairDiseaseLabels` numbers a repeated label.
 */
const newVariableName = (
  heading: string,
  variables: Record<string, unknown>,
): string | undefined => {
  const name = normalizeCodebookName(heading);
  if (!CodebookNameSchema.safeParse(name).success) return undefined;
  const used = new Set(
    Object.values(namedVariables(variables)).map(({ name: taken }) =>
      labelComparisonKey(taken),
    ),
  );
  let candidate = name;
  for (let suffix = 2; used.has(labelComparisonKey(candidate)); suffix += 1) {
    candidate = `${name} ${suffix}`;
  }
  return candidate;
};

/**
 * The attributes of the node type that schema 8 declared: every attribute but
 * those that the migration created for the columns of other files.
 */
const schema8VariablesOf = (
  definition: Record<string, unknown>,
  created: CreatedAttributes,
): Record<string, unknown> =>
  isRecord(definition.variables)
    ? Object.fromEntries(
        Object.entries(definition.variables).filter(
          ([, variable]) => !(isRecord(variable) && created.has(variable)),
        ),
      )
    : {};

/**
 * The mapping of `columns` of the data file `assetId` onto the attributes of
 * `definition`, the node type `type`, creating an attribute for each column
 * that matches none (`ColumnsMapping`). `typeOf` gives the type inferred for
 * each column, or none for a column that the file does not have.
 *
 * A column that gave a layout's position in schema 8 (`schema8LayoutColumn`)
 * is left unmapped, so that the interview still reads it as that position,
 * and the key of a layout that a heading names by its key is kept as one of
 * the node type's names for the layout (`keepLayoutKeysAsRosterNames`). The
 * migration is refused when the interview could not read these columns as
 * schema 8 read them (`refuseLayoutColumnClashes`).
 *
 * Any other column matches an attribute as `matchColumnsToVariables` matches
 * them: by the attribute's id, or else by its name in schema 8. A column of a
 * CSV file that matches no attribute of schema 8 but selected an option of a
 * categorical attribute in schema 8 (`schema8OptionColumn`) is mapped to that
 * option. A column that the file does not have is not read as an option, as
 * it selects nothing. A column that matches an encrypted attribute, or an
 * option of one, is left unmapped, because a data file is stored without
 * encryption. Every other column that matches nothing gets a new attribute
 * named after its heading (`newVariableName`), whose id names the file, the
 * node type and the column, so a second stage reading the same file for the
 * same node type maps the column to the same attribute. A heading that cannot
 * be a name is left unmapped.
 *
 * Schema 9 cannot map one column to an attribute and others to its options,
 * or two columns to one option, so where schema 8 read both, one is read as
 * schema 8 read it and the other is an ordinary column, which gets a new
 * attribute:
 *
 * - A column of the file that matches an attribute is mapped to it, and the
 *   columns of its options are ordinary columns. A column that the file does
 *   not have, which a setting or a filter rule names, is not mapped when the
 *   file has columns for the attribute's options: the attribute is stored on
 *   the rows by those columns, and a setting that names the column names the
 *   attribute (`settingTargets`).
 * - The first column for an option is mapped to it, and a later column for
 *   the same option is an ordinary column.
 *
 * A column of another file whose heading is the name of a new attribute is
 * mapped to it too, so `created` records, for each new attribute, the type
 * inferred from every column mapped to it (`typeOf`), which it is given once
 * every stage is mapped.
 */
const mapColumns = (
  migration: ColumnMigration,
  assetId: string,
  type: string,
  definition: Record<string, unknown>,
  columns: readonly string[],
  typeOf: (column: string) => ColumnType,
): ColumnsMapping => {
  const { protocol, created, schema8Names } = migration;
  if (!isRecord(definition.variables)) definition.variables = {};
  const variables = definition.variables;
  if (!isRecord(variables)) return { mapping: [], settingTargets: new Map() };
  const schema8Variables = schema8VariablesOf(definition, created);
  const schema8VariableNames = namedVariables(schema8Variables, (variable) =>
    schema8NameOf(variable, schema8Names),
  );
  const csv = schema8ReadsCsv(protocol, assetId);
  const isEncrypted = (id: string) => {
    const variable = variables[id];
    return isRecord(variable) && variable.encrypted === true;
  };

  const matched = matchColumnsToVariables(
    columns,
    namedVariables(variables, (variable) =>
      schema8NameOf(variable, schema8Names),
    ),
  );
  const matchOf = (column: string) =>
    Object.hasOwn(matched, column) ? matched[column] : undefined;
  // A match of an attribute that the migration created for another file
  // comes after the rule for options, which schema 8 applied to a heading
  // that no attribute of its own matched.
  const schema8MatchOf = (column: string) => {
    const match = matchOf(column);
    if (match === undefined) return undefined;
    const variable = variables[match];
    return isRecord(variable) && created.has(variable) ? undefined : match;
  };
  const taken = new Set(Object.values(matched));
  const mapping: MappedColumn[] = [];
  const settingTargets = new Map<string, string>();
  const map = (column: string, id: string) => {
    mapping.push({ column, variable: id });
    settingTargets.set(column, id);
    const variable = variables[id];
    if (isRecord(variable) && created.has(variable)) {
      created.set(
        variable,
        withColumnType(created.get(variable), typeOf(column)),
      );
    }
  };

  const layoutColumns = new Map<string, LayoutColumn>();
  const layoutOf = (column: string) =>
    schema8LayoutColumn(schema8Variables, schema8VariableNames, column, csv);

  // The columns of the file that selected an option in schema 8, without
  // those that schema 9 cannot map to it: the attribute has a column of the
  // file mapped to it whole, or an earlier column for the option.
  const wholeInFile = new Set(
    columns.flatMap((column) => {
      const match = schema8MatchOf(column);
      return match !== undefined &&
        typeOf(column) !== undefined &&
        layoutOf(column) === undefined
        ? [match]
        : [];
    }),
  );
  const optionColumns = new Map<string, OptionColumn>();
  const optionsTaken = new Set<string>();
  for (const column of columns) {
    if (
      !csv ||
      typeOf(column) === undefined ||
      layoutOf(column) !== undefined ||
      schema8MatchOf(column) !== undefined
    ) {
      continue;
    }
    const option = schema8OptionColumn(
      schema8Variables,
      schema8VariableNames,
      column,
    );
    if (option === undefined || wholeInFile.has(option.key)) continue;
    const optionKey = JSON.stringify([option.key, String(option.option)]);
    if (optionsTaken.has(optionKey)) continue;
    optionsTaken.add(optionKey);
    optionColumns.set(column, option);
  }
  const optionAttributes = new Set(
    [...optionColumns.values()].map(({ key }) => key),
  );

  for (const column of columns) {
    const layout = layoutOf(column);
    if (layout !== undefined) {
      // Only a column that the file has gives a position.
      if (typeOf(column) !== undefined) layoutColumns.set(column, layout);
      continue;
    }

    const option = optionColumns.get(column);
    if (option !== undefined) {
      if (!isEncrypted(option.key)) {
        mapping.push({ column, variable: option.key, option: option.option });
      }
      continue;
    }

    const match = matchOf(column);
    if (match !== undefined) {
      if (isEncrypted(match)) continue;
      if (optionAttributes.has(match) && typeOf(column) === undefined) {
        settingTargets.set(column, match);
        continue;
      }
      map(column, match);
      continue;
    }

    const id = createdVariableId(assetId, type, column);
    if (taken.has(id)) continue;
    if (!Object.hasOwn(variables, id)) {
      const name = newVariableName(column, variables);
      if (name === undefined) continue;
      const variable = { name };
      variables[id] = variable;
      created.set(variable, undefined);
    }
    taken.add(id);
    map(column, id);
  }

  const seen = migration.layoutNames.get(definition) ?? new Map();
  migration.layoutNames.set(definition, seen);
  refuseLayoutColumnClashes(
    fileNameOf(protocol, assetId),
    layoutColumns,
    schema8VariableNames,
    seen,
  );
  keepLayoutKeysAsRosterNames(
    definition,
    new Set(
      [...layoutColumns.values()].flatMap(({ key, byKey }) =>
        byKey ? [key] : [],
      ),
    ),
  );
  return { mapping, settingTargets };
};

/**
 * The columns of the data file `assetId` that `place` reads, each with what
 * the migration reads of it (`suppliedColumns`). Refuses the migration
 * (`MigrationResourceError`) when the file's columns were not given or the
 * file could not be read: the migration cannot map the columns of a file that
 * it does not know.
 */
const columnsOrRefuse = (
  protocol: Record<string, unknown>,
  dataFileColumns: unknown,
  assetId: string,
  place: MigrationResourcePlace,
): ReadonlyMap<string, SuppliedColumn> => {
  const supplied = suppliedColumns(dataFileColumns, assetId);
  if (typeof supplied !== 'string') return supplied;
  throw new MigrationResourceError({
    kind: supplied,
    file: fileNameOf(protocol, assetId),
    place,
  });
};

/**
 * Whether schema 8 read the value of `attribute` on every row of a data file
 * as one option or none: the attribute is mapped to one column of the file
 * (`mapping`), not to columns for its options, which schema 8 read as a list
 * of the options selected, and no value of that column is a list
 * (`SuppliedColumn`). A column that the file does not have gives no row a
 * value, so it is not read in this way either.
 */
const readsSingleOptions = (
  mapping: readonly MappedColumn[],
  supplied: ReadonlyMap<string, SuppliedColumn>,
  attribute: string,
): boolean => {
  const columns = mapping.filter(({ variable }) => variable === attribute);
  return (
    columns.length === 1 &&
    columns.every(({ column, option }) => {
      const read = supplied.get(column);
      return option === undefined && read !== undefined && !read.containsLists;
    })
  );
};

/** A stage's name, or nothing when it has none. */
const stageNameOf = (stage: Record<string, unknown>) =>
  typeof stage.label === 'string' ? stage.label : '';

/**
 * Schema 9 stores, on each stage that creates nodes from a data file, which
 * columns of the file are kept on the nodes, and the attribute of the stage's
 * node type that each is stored in (`columnMapping`): a Name Generator Roster
 * stage, and each side panel whose data source is a file. Schema 8 kept every
 * column on the node, under its heading, whether or not the codebook declared
 * it; schema 9 keeps only mapped columns, so every column is mapped
 * (`mapColumns`), and a column that the codebook did not declare gets an
 * attribute named after its heading. Columns of several files can be mapped
 * to one new attribute, as they were kept under one heading in schema 8, so
 * its type is inferred from the values of all of them (`commonColumnType`),
 * and it stores every one of them. A column that a file does not have adds no
 * values.
 *
 * A column that gave a layout's position in schema 8 is not mapped, so the
 * interview still reads it as that position (`mapColumns`). The migration is
 * refused where it could not be read as the same position
 * (`refuseLayoutColumnClashes`).
 *
 * A column of a CSV file that selected an option of a categorical attribute
 * in schema 8, such as `Category_friend`, which the network exporter writes
 * for each option, is mapped to that option (`schema8OptionColumn`), so the
 * attribute's answer is still every option whose column is true.
 *
 * A column whose heading matches an attribute that the codebook declares is
 * mapped to it whatever its values. Schema 8 read such a column by the
 * attribute's type, and the migration does not change a declared type. A
 * value that the type cannot store (`dataFileAnswer`) is left out of the node
 * during the interview, and Architect marks the column when the stage is
 * edited.
 *
 * A roster's card, sort and search settings named headings in schema 8. Each
 * now names the attribute that its column is mapped to. A setting that names
 * a column mapped to an option is removed: schema 8 stored nothing under that
 * heading, so the setting named nothing. A column that a
 * setting names is mapped even when the file does not have it, so that the
 * setting still names an attribute. A setting item whose column cannot be
 * mapped (`dropUnmappedSettings`) is removed. An attribute that the roster was
 * searched by is removed from the search when it is not a Text or Number
 * attribute (`dropUnsearchableAttributes`).
 *
 * A side panel's filter rules are about attributes, and in schema 8 each read
 * the column whose heading is the attribute's name (`filterRuleColumns`). That
 * column is mapped in the same way, even when the file does not have it: its
 * rows then have no value for the attribute, as they had none under schema 8,
 * so the rule matches the same rows. Architect marks such a column as not in
 * the data file, and the migration note says so. A rule about an attribute
 * that no column can be stored in (`dropUnmappedFilterRules`) is removed.
 * A rule about a categorical attribute that the file gives as single options,
 * which schema 8 compared differently, is rewritten so that the panel lists
 * the same rows (`keepDataFileOptionRules`).
 *
 * `dataFileColumns` gives the columns of each file by asset id, each with the
 * type inferred from its values and whether it contains lists, or why the
 * host could not read the file
 * (`collectDataFileColumns`). A stage or side panel that reads a file whose
 * columns are not given refuses the migration (`MigrationResourceError`), as
 * a protocol whose data file is missing or cannot be read is not valid.
 *
 * Headings are matched against the names that the attributes had in schema 8
 * (`schema8Names`), so a heading that named an attribute whose name the
 * migration changed (`removeXmlIllegalCharactersFromNames`) still matches it.
 *
 * Runs before `assignCodebookIds`, so a column is matched against the ids the
 * protocol was written with, and the attributes it creates and the mapping
 * that names them are renamed with everything else.
 */
export const mapDataFileColumns = (
  protocol: unknown,
  dataFileColumns: unknown,
  schema8Names: Schema8Names = new Map(),
) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  const migration: ColumnMigration = {
    protocol,
    created: new Map(),
    schema8Names,
    layoutNames: new Map(),
  };

  for (const stage of protocol.stages) {
    if (!isRecord(stage)) continue;
    const subject = subjectNodeType(codebook, stage);
    if (subject === undefined) continue;
    const { type, definition } = subject;

    if (
      stage.type === 'NameGeneratorRoster' &&
      typeof stage.dataSource === 'string'
    ) {
      const supplied = columnsOrRefuse(
        protocol,
        dataFileColumns,
        stage.dataSource,
        { kind: 'stage', stage: stageNameOf(stage) },
      );
      const sites = rosterSettingSites(stage);
      const named = sites.map(({ value }) => value);
      const { mapping, settingTargets } = mapColumns(
        migration,
        stage.dataSource,
        type,
        definition,
        unique([...supplied.keys(), ...named]),
        (column) => supplied.get(column)?.type,
      );
      stage.columnMapping = mapping;
      dropUnmappedSettings(stage, (column) => settingTargets.has(column));
      for (const site of rosterSettingSites(stage)) {
        const variable = settingTargets.get(site.value);
        if (variable !== undefined) site.write(variable);
      }
    }

    if (!Array.isArray(stage.panels)) continue;
    for (const panel of stage.panels) {
      if (
        !isRecord(panel) ||
        typeof panel.dataSource !== 'string' ||
        panel.dataSource === 'existing'
      ) {
        continue;
      }
      const supplied = columnsOrRefuse(
        protocol,
        dataFileColumns,
        panel.dataSource,
        {
          kind: 'panel',
          stage: stageNameOf(stage),
          panel: typeof panel.title === 'string' ? panel.title.trim() : '',
        },
      );
      const named = filterRuleColumns(panel, type, definition, schema8Names);
      const { mapping } = mapColumns(
        migration,
        panel.dataSource,
        type,
        definition,
        unique([...supplied.keys(), ...named]),
        (column) => supplied.get(column)?.type,
      );
      panel.columnMapping = mapping;
      dropUnmappedFilterRules(
        panel,
        type,
        definition,
        schema8Names,
        new Set(mapping.map(({ variable }) => variable)),
      );
      keepDataFileOptionRules(panel, type, definition, (attribute) =>
        readsSingleOptions(mapping, supplied, attribute),
      );
    }
  }

  for (const [variable, inferred] of migration.created) {
    Object.assign(
      variable,
      createdVariable(String(variable.name), inferred ?? TEXT),
    );
  }

  // Only now are the types of the attributes created for columns known.
  for (const stage of protocol.stages) {
    if (!isRecord(stage) || stage.type !== 'NameGeneratorRoster') continue;
    dropUnsearchableAttributes(
      stage,
      subjectNodeType(codebook, stage)?.definition.variables,
    );
  }
};
