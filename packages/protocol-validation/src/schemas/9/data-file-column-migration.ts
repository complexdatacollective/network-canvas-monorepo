import {
  CodebookNameSchema,
  normalizeCodebookName,
} from '@codaco/shared-consts';

import { labelComparisonKey } from '../../localization/duplicateLabels.ts';
import {
  commonColumnType,
  type DataFileColumn,
  type InferredColumnType,
  matchColumnsToVariables,
} from '../../utils/dataFileColumns.ts';
import { deterministicVariableId } from './codebook-ids.ts';
import { NOMINATION_ORDER_SORT_KEY } from './filters/sort.ts';

/**
 * The columns of each data file that a stage creates nodes from, by asset id,
 * each with the type inferred from its values, as `collectDataFileColumns`
 * reads them from the protocol's files. The 8→9 migration cannot read files,
 * so a host that has them reads the columns first and passes them as the
 * migration's `dataFileColumns` dependency. The migration reads only each
 * column's heading and type, not its sample values.
 */
export type DataFileColumns = Readonly<
  Record<string, readonly Pick<DataFileColumn, 'heading' | 'inferredType'>[]>
>;

/**
 * One column of a data file and the attribute that it is stored in, as a
 * column mapping (`ColumnMappingSchema`) stores it before validation.
 */
type MappedColumn = { column: string; variable: string };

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
 * The headings of the columns supplied for `assetId`, each with the type
 * inferred from its values, or `undefined` when none were: no columns were
 * passed, or the file could not be read. Read defensively, as a host passes
 * the dependency untyped. A heading given twice keeps its first type.
 */
const suppliedColumns = (
  dataFileColumns: unknown,
  assetId: string,
): ReadonlyMap<string, InferredColumnType> | undefined => {
  if (!isRecord(dataFileColumns) || !Object.hasOwn(dataFileColumns, assetId)) {
    return undefined;
  }
  const columns = dataFileColumns[assetId];
  if (!Array.isArray(columns)) return undefined;
  const typeByHeading = new Map<string, InferredColumnType>();
  for (const column of columns) {
    if (!isRecord(column) || typeof column.heading !== 'string') continue;
    if (typeByHeading.has(column.heading)) continue;
    typeByHeading.set(
      column.heading,
      asInferredType(column.inferredType) ?? TEXT,
    );
  }
  return typeByHeading;
};

/**
 * The type inferred for a column (`inferColumnType`), or `undefined` for a
 * column that a file that could be read does not have, which has no values.
 */
type ColumnType = InferredColumnType | undefined;

/**
 * Each attribute that the migration created, with the type inferred from the
 * values of every column mapped to it so far. Columns of several files are
 * mapped to one created attribute when their headings give it the same name.
 */
type CreatedAttributes = Map<Record<string, unknown>, ColumnType>;

/**
 * The type of a column of a file whose columns are `supplied`
 * (`suppliedColumns`): text when the file could not be read, so its values
 * are not known.
 */
const columnTypeIn =
  (supplied: ReadonlyMap<string, InferredColumnType> | undefined) =>
  (column: string): ColumnType =>
    supplied === undefined ? TEXT : supplied.get(column);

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
 * In schema 8 each names a heading of the file. The nomination order sort key
 * names neither, so it is not listed.
 */
const rosterSettingSites = (stage: Record<string, unknown>): SettingSite[] => {
  const sites: SettingSite[] = [];
  const addItems = (items: unknown[], key: string) => {
    for (const item of items) {
      if (!isRecord(item)) continue;
      const value = item[key];
      if (typeof value === 'string' && value !== NOMINATION_ORDER_SORT_KEY) {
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

/**
 * Removes from a roster stage's card, sort and search settings each item that
 * names a column that `isMapped` refuses: a column whose heading matches an
 * encrypted attribute, or cannot be the name of an attribute, or a column that
 * gives a layout's position (`schema8LayoutColumn`). No attribute stores that
 * column, so the setting could name nothing. Schema 8 turned a CSV file's
 * coordinate columns into the layout's position, so a setting that named one
 * found nothing then either. A search setting left
 * with nothing to search is removed, as the schema 8 migration removes an
 * empty one. The nomination order sort key names no column, so it is kept.
 */
const dropUnmappedSettings = (
  stage: Record<string, unknown>,
  isMapped: (column: string) => boolean,
) => {
  const keeps = (value: unknown) =>
    typeof value !== 'string' ||
    value === NOMINATION_ORDER_SORT_KEY ||
    isMapped(value);
  const filterList = (
    options: unknown,
    list: string,
    keep: (item: unknown) => boolean,
  ) => {
    if (!isRecord(options) || !Array.isArray(options[list])) return;
    options[list] = options[list].filter(keep);
  };
  const keepsItem = (key: string) => (item: unknown) =>
    !isRecord(item) || keeps(item[key]);

  filterList(stage.cardOptions, 'additionalProperties', keepsItem('variable'));
  filterList(stage.sortOptions, 'sortableProperties', keepsItem('variable'));
  filterList(stage.sortOptions, 'sortOrder', keepsItem('property'));
  filterList(stage.searchOptions, 'matchProperties', keeps);
  if (
    isRecord(stage.searchOptions) &&
    Array.isArray(stage.searchOptions.matchProperties) &&
    stage.searchOptions.matchProperties.length === 0
  ) {
    delete stage.searchOptions;
  }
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
  const manifest = isRecord(protocol.assetManifest)
    ? protocol.assetManifest
    : {};
  const entry = Object.hasOwn(manifest, assetId)
    ? manifest[assetId]
    : undefined;
  if (!isRecord(entry)) return false;
  const fileName =
    typeof entry.source === 'string'
      ? entry.source
      : typeof entry.name === 'string'
        ? entry.name
        : undefined;
  return fileName?.split('.').pop() === 'csv';
};

/**
 * The layout attribute of the node type whose position a data file's column
 * gave in schema 8, with whether the heading named it by its key rather than
 * by its name, or `undefined` for a column that gave no position.
 * `variables` are the node type's schema 8 attributes, without those that the
 * migration created.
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
  column: string,
  csv: boolean,
): { key: string; byKey: boolean } | undefined => {
  const named = Object.entries(namedVariables(variables));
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
    return key === undefined ? undefined : { key, byKey: true };
  }
  const whole = nameMatch(column);
  if (whole !== undefined) {
    const key = layoutKey(whole);
    return key === undefined ? undefined : { key, byKey: false };
  }
  if (!csv || !(column.endsWith('_x') || column.endsWith('_y'))) {
    return undefined;
  }
  const rest = column.slice(0, -2);
  const byName = nameMatch(rest);
  if (byName !== undefined) {
    const key = layoutKey(byName);
    return key === undefined ? undefined : { key, byKey: false };
  }
  const key = layoutKey(rest);
  return key === undefined ? undefined : { key, byKey: true };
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
  keys: readonly string[] | ReadonlySet<string>,
) => {
  if ([...keys].length === 0) return;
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
 * panel's filter name, each with the id that the rule names it by.
 */
const filterRuleAttributes = (
  panel: Record<string, unknown>,
  type: string,
  definition: Record<string, unknown>,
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
    const name =
      isRecord(variable) && typeof variable.name === 'string'
        ? variable.name
        : undefined;
    return [{ rule, attribute: options.attribute, name }];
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
): string[] =>
  filterRuleAttributes(panel, type, definition).flatMap(({ name }) =>
    name === undefined ? [] : [name],
  );

/**
 * Removes from a side panel's filter each rule about an attribute of the
 * node type that no column is mapped to: one that is encrypted, or whose name
 * cannot be the heading of a column. The panel's rows do not have that
 * attribute, so the rule could never match. A filter left with no rules is
 * removed. A rule about an attribute that the codebook does not have is left
 * for validation to report.
 */
const dropUnmappedFilterRules = (
  panel: Record<string, unknown>,
  type: string,
  definition: Record<string, unknown>,
  mapped: ReadonlySet<string>,
) => {
  const { filter } = panel;
  if (!isRecord(filter) || !Array.isArray(filter.rules)) return;
  const variables = isRecord(definition.variables) ? definition.variables : {};
  const unmapped = new Set(
    filterRuleAttributes(panel, type, definition).flatMap(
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
  if (unmapped.size === 0) return;
  const kept = filter.rules.filter((rule: unknown) => !unmapped.has(rule));
  filter.rules = kept;
  if (kept.length === 0) Reflect.deleteProperty(panel, 'filter');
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

/** The name of each attribute that has one, by id. */
const namedVariables = (
  variables: Record<string, unknown>,
): Record<string, { name: string }> =>
  Object.fromEntries(
    Object.entries(variables).flatMap(([id, variable]) =>
      isRecord(variable) && typeof variable.name === 'string'
        ? [[id, { name: variable.name }]]
        : [],
    ),
  );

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
 * The mapping of `columns` onto the attributes of `definition`, the node type
 * `type`, creating an attribute for each column that matches none.
 *
 * A column that gave a layout's position in schema 8 (`schema8LayoutColumn`,
 * with `csv` saying whether schema 8 read the file as a CSV file) is left
 * unmapped, so that the interview still reads it as that position, and the
 * key of a layout that a heading names by its key is kept as one of the node
 * type's names for the layout (`keepLayoutKeysAsRosterNames`).
 *
 * Any other column matches an attribute as `matchColumnsToVariables` matches
 * them: by the attribute's id, or else by its name. A column that matches an
 * encrypted attribute is left unmapped, because a data file is stored without
 * encryption. Every other column that matches nothing gets a new attribute
 * named after its heading (`newVariableName`), whose id names the file, the
 * node type and the column, so a second stage reading the same file for the
 * same node type maps the column to the same attribute. A heading that cannot
 * be a name is left unmapped.
 *
 * A column of another file whose heading is the name of a new attribute is
 * mapped to it too, so `created` records, for each new attribute, the type
 * inferred from every column mapped to it (`typeOf`), which it is given once
 * every stage is mapped.
 */
const mapColumns = (
  assetId: string,
  csv: boolean,
  type: string,
  definition: Record<string, unknown>,
  columns: readonly string[],
  typeOf: (column: string) => ColumnType,
  created: CreatedAttributes,
): MappedColumn[] => {
  if (!isRecord(definition.variables)) definition.variables = {};
  const variables = definition.variables;
  if (!isRecord(variables)) return [];
  const schema8Variables = schema8VariablesOf(definition, created);

  const matched = matchColumnsToVariables(columns, namedVariables(variables));
  const taken = new Set(Object.values(matched));
  const mapping: MappedColumn[] = [];
  const map = (column: string, id: string) => {
    mapping.push({ column, variable: id });
    const variable = variables[id];
    if (isRecord(variable) && created.has(variable)) {
      created.set(
        variable,
        withColumnType(created.get(variable), typeOf(column)),
      );
    }
  };

  const layoutKeysNamed = new Set<string>();
  for (const column of columns) {
    const layout = schema8LayoutColumn(schema8Variables, column, csv);
    if (layout !== undefined) {
      if (layout.byKey) layoutKeysNamed.add(layout.key);
      continue;
    }

    const match = Object.hasOwn(matched, column) ? matched[column] : undefined;
    if (match !== undefined) {
      const variable = variables[match];
      if (!(isRecord(variable) && variable.encrypted === true)) {
        map(column, match);
      }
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
  keepLayoutKeysAsRosterNames(definition, layoutKeysNamed);
  return mapping;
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
 * The keys of the node type's layout attributes that a file that the host
 * could not read may name its layouts by, each kept as a name for its layout
 * (`keepLayoutKeysAsRosterNames`).
 *
 * A key that another attribute of the node type has as its name is left out.
 * In a CSV file schema 8 read a heading `<key>_x` by that attribute
 * (`schema8LayoutColumn`), and the interview would read it by the kept name.
 * The heading `<key>` alone, which schema 8 read as the layout, is then not
 * read as its position. Which of the two headings the file has is not known.
 */
const layoutKeysOf = (
  definition: Record<string, unknown>,
  created: CreatedAttributes,
): string[] => {
  const variables = schema8VariablesOf(definition, created);
  const named = Object.entries(namedVariables(variables));
  return Object.entries(variables).flatMap(([key, variable]) =>
    isLayoutVariable(variable) &&
    !named.some(
      ([other, { name }]) =>
        other !== key && name.normalize('NFC') === key.normalize('NFC'),
    )
      ? [key]
      : [],
  );
};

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
 * and it stores every one of them. Text is inferred for a column of a file
 * that could not be read, whose values are not known, and a column that a
 * file that could be read does not have adds no values.
 *
 * A column that gave a layout's position in schema 8 is not mapped, so the
 * interview still reads it as that position (`mapColumns`).
 *
 * A column whose heading matches an attribute that the codebook declares is
 * mapped to it whatever its values. Schema 8 read such a column by the
 * attribute's type, and the migration does not change a declared type. A
 * value that the type cannot store (`dataFileAnswer`) is left out of the node
 * during the interview, and Architect marks the column when the stage is
 * edited.
 *
 * A roster's card, sort and search settings named headings in schema 8. Each
 * now names the attribute that its column is mapped to. A column that a
 * setting names is mapped even when the file does not have it, so that the
 * setting still names an attribute. A setting item whose column cannot be
 * mapped (`dropUnmappedSettings`) is removed.
 *
 * A side panel's filter rules are about attributes, and in schema 8 each read
 * the column whose heading is the attribute's name (`filterRuleColumns`). That
 * column is mapped in the same way, even when a file that could be read does
 * not have it: its rows then have no value for the attribute, as they had
 * none under schema 8, so the rule matches the same rows. Architect marks such
 * a column as not in the data file, and the migration note says so. A rule
 * about an attribute that no column can be stored in (`dropUnmappedFilterRules`)
 * is removed.
 *
 * `dataFileColumns` gives the columns of each file by asset id, each with the
 * type inferred from its values (`collectDataFileColumns`). Where a file's
 * columns are not given (the host could not read the file), only the columns
 * that the roster's settings name are mapped, and the migration notes ask the
 * researcher to check the mapping.
 *
 * Runs before `assignCodebookIds`, so a column is matched against the ids the
 * protocol was written with, and the attributes it creates and the mapping
 * that names them are renamed with everything else.
 */
export const mapDataFileColumns = (
  protocol: unknown,
  dataFileColumns: unknown,
) => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return;
  const { codebook } = protocol;
  const created: CreatedAttributes = new Map();

  for (const stage of protocol.stages) {
    if (!isRecord(stage)) continue;
    const subject = subjectNodeType(codebook, stage);
    if (subject === undefined) continue;
    const { type, definition } = subject;

    if (
      stage.type === 'NameGeneratorRoster' &&
      typeof stage.dataSource === 'string'
    ) {
      const sites = rosterSettingSites(stage);
      const named = sites.map(({ value }) => value);
      const supplied = suppliedColumns(dataFileColumns, stage.dataSource);
      if (supplied === undefined) {
        keepLayoutKeysAsRosterNames(
          definition,
          layoutKeysOf(definition, created),
        );
      }
      const columns = unique([...(supplied?.keys() ?? []), ...named]);
      const mapping = mapColumns(
        stage.dataSource,
        schema8ReadsCsv(protocol, stage.dataSource),
        type,
        definition,
        columns,
        columnTypeIn(supplied),
        created,
      );
      stage.columnMapping = mapping;
      const variableOf = new Map(
        mapping.map(({ column, variable }) => [column, variable]),
      );
      dropUnmappedSettings(stage, (column) => variableOf.has(column));
      for (const site of rosterSettingSites(stage)) {
        const variable = variableOf.get(site.value);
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
      const supplied = suppliedColumns(dataFileColumns, panel.dataSource);
      if (supplied === undefined) {
        keepLayoutKeysAsRosterNames(
          definition,
          layoutKeysOf(definition, created),
        );
      }
      const named = filterRuleColumns(panel, type, definition);
      const mapping = mapColumns(
        panel.dataSource,
        schema8ReadsCsv(protocol, panel.dataSource),
        type,
        definition,
        unique([...(supplied?.keys() ?? []), ...named]),
        columnTypeIn(supplied),
        created,
      );
      panel.columnMapping = mapping;
      dropUnmappedFilterRules(
        panel,
        type,
        definition,
        new Set(mapping.map(({ variable }) => variable)),
      );
    }
  }

  for (const [variable, inferred] of created) {
    Object.assign(
      variable,
      createdVariable(String(variable.name), inferred ?? TEXT),
    );
  }
};
