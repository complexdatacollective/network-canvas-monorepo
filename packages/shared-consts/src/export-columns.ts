import { normalizeForComparison } from './canonical-text.ts';
import {
  appVersionProperty,
  commitHashProperty,
  edgeExportIDProperty,
  egoProperty,
  graphMLLabelKey,
  ncCaseProperty,
  ncFinishOutcomeProperty,
  ncProtocolNameProperty,
  ncProtocolVersionProperty,
  ncSessionProperty,
  ncSourceUUID,
  ncTargetUUID,
  ncTypeProperty,
  ncUUIDProperty,
  nodeExportIDProperty,
} from './export-process.ts';
import { neutralizeCsvFormula, toGraphMLAttrName } from './export-text.ts';
import {
  edgeSourceProperty,
  edgeTargetProperty,
  entityPrimaryKeyProperty,
} from './network.ts';
import {
  caseProperty,
  protocolName,
  sessionExportTimeProperty,
  sessionFinishTimeProperty,
  sessionProperty,
  sessionStartTimeProperty,
} from './session.ts';

/*
 * A variable's name becomes a CSV column header and a GraphML `attr.name`, and
 * categorical and layout variables expand into several columns named after
 * it. Two variables with different names can therefore still write the same
 * column, and so can two columns that differ only in what a format changes as
 * it writes them (`export-text.ts`). The exporters derive their columns
 * through the functions here, and the editors refuse a name through
 * `findExportColumnConflicts`, which derives and writes them the same way, so
 * the editors refuse exactly what the export would collide on.
 */

export type ExportColumnFormat = 'csv' | 'graphml';

export type ExportColumnEntity = 'ego' | 'node' | 'edge';

type ExportOptionValue = string | number | boolean;

/** The parts of a codebook variable its export columns depend on. */
export type ExportColumnVariable = {
  readonly name: string;
  readonly type: string;
  readonly options?: readonly { readonly value: ExportOptionValue }[];
};

export type LayoutColumnAxis = 'x' | 'y' | 'screenSpaceX' | 'screenSpaceY';

const FORMATS = [
  'csv',
  'graphml',
] as const satisfies readonly ExportColumnFormat[];

const LAYOUT_SUFFIXES = {
  csv: {
    x: 'x',
    y: 'y',
    screenSpaceX: 'screenSpaceX',
    screenSpaceY: 'screenSpaceY',
  },
  graphml: {
    x: 'X',
    y: 'Y',
    screenSpaceX: 'screenSpaceX',
    screenSpaceY: 'screenSpaceY',
  },
} as const satisfies Record<
  ExportColumnFormat,
  Record<LayoutColumnAxis, string>
>;

const NORMALIZED_AXES = [
  'x',
  'y',
] as const satisfies readonly LayoutColumnAxis[];

const SCREEN_SPACE_AXES = [
  'screenSpaceX',
  'screenSpaceY',
] as const satisfies readonly LayoutColumnAxis[];

/**
 * The column one option of a categorical variable is written to, spelled the
 * same in CSV and GraphML. GraphML's key ids are built the same way from the
 * variable's id and a hash of the option value.
 */
export const categoricalOptionColumn = (
  base: string,
  optionValue: ExportOptionValue,
): string => `${base}_${String(optionValue)}`;

/**
 * The column one coordinate of a layout variable is written to. CSV spells the
 * normalized coordinates `_x` and `_y`, GraphML `_X` and `_Y`; the screen-space
 * columns are spelled the same in both.
 */
export const layoutColumn = (
  format: ExportColumnFormat,
  base: string,
  axis: LayoutColumnAxis,
): string => `${base}_${LAYOUT_SUFFIXES[format][axis]}`;

/** What in a variable produces one of its columns. */
export type ExportColumnOrigin =
  | { readonly kind: 'name' }
  | { readonly kind: 'option'; readonly value: ExportOptionValue }
  | { readonly kind: 'layout'; readonly axis: LayoutColumnAxis };

/** One column a variable is written to, and what in the variable produces it. */
export type ExportColumnEntry = {
  readonly column: string;
  readonly origin: ExportColumnOrigin;
};

const columnEntries = (
  format: ExportColumnFormat,
  variable: ExportColumnVariable,
  useScreenLayoutCoordinates: boolean,
): ExportColumnEntry[] => {
  switch (variable.type) {
    case 'categorical':
      return (variable.options ?? []).map(({ value }): ExportColumnEntry => ({
        column: categoricalOptionColumn(variable.name, value),
        origin: { kind: 'option', value },
      }));
    case 'layout':
      return [
        ...NORMALIZED_AXES,
        ...(useScreenLayoutCoordinates ? SCREEN_SPACE_AXES : []),
      ].map((axis): ExportColumnEntry => ({
        column: layoutColumn(format, variable.name, axis),
        origin: { kind: 'layout', axis },
      }));
    default:
      return [{ column: variable.name, origin: { kind: 'name' } }];
  }
};

type ExportColumnOptions = Readonly<{
  format: ExportColumnFormat;
  useScreenLayoutCoordinates: boolean;
}>;

/**
 * Every column a variable is written to, with what in the variable produces
 * each one, in the order the CSV formatters write them. Only categorical and
 * layout variables expand; every other type, ordinal included, is one column
 * named after the variable.
 */
export const variableExportColumnEntries = (
  variable: ExportColumnVariable,
  { format, useScreenLayoutCoordinates }: ExportColumnOptions,
): ExportColumnEntry[] =>
  columnEntries(format, variable, useScreenLayoutCoordinates);

/**
 * The built-in columns each export file writes beside its variable columns.
 *
 * The CSV formatters read a built-in column from an internal property
 * (`_uid`, `caseId`) and print it under another name (`networkCanvasUUID`,
 * `networkCanvasCaseID`). Both spellings are reserved: an export renames a
 * variable column that has either one, and reports it. The finish outcome is
 * an exception: only its printed name is reserved, so a variable called
 * `finishOutcome` (a valid name in earlier protocols) is exported unchanged.
 * The same applies to the version of the protocol. An export that is given no
 * version has no such column, and leaves a variable with its name as it is.
 *
 * GraphML declares `label`, `networkCanvasType` and `networkCanvasUUID` for
 * every element, the graph (ego) included.
 */
export const reservedExportColumns = {
  csv: {
    ego: [
      entityPrimaryKeyProperty,
      egoProperty,
      caseProperty,
      ncCaseProperty,
      sessionProperty,
      ncSessionProperty,
      protocolName,
      ncProtocolNameProperty,
      sessionStartTimeProperty,
      sessionFinishTimeProperty,
      sessionExportTimeProperty,
      appVersionProperty,
      commitHashProperty,
      ncFinishOutcomeProperty,
      ncProtocolVersionProperty,
    ],
    node: [
      nodeExportIDProperty,
      egoProperty,
      entityPrimaryKeyProperty,
      ncUUIDProperty,
    ],
    edge: [
      edgeExportIDProperty,
      edgeSourceProperty,
      edgeTargetProperty,
      egoProperty,
      entityPrimaryKeyProperty,
      ncUUIDProperty,
      ncSourceUUID,
      ncTargetUUID,
    ],
  },
  graphml: {
    ego: [graphMLLabelKey, ncTypeProperty, ncUUIDProperty],
    node: [graphMLLabelKey, ncTypeProperty, ncUUIDProperty],
    edge: [
      graphMLLabelKey,
      ncTypeProperty,
      ncUUIDProperty,
      ncSourceUUID,
      ncTargetUUID,
    ],
  },
} as const satisfies Record<
  ExportColumnFormat,
  Record<ExportColumnEntity, readonly string[]>
>;

/**
 * One way a variable's would-be columns clash with what the export already
 * writes. `column` and `origin` describe the candidate's own column; the rest
 * describes what it clashes with: a built-in column, or one of a sibling
 * variable's columns. `formats` are the export formats in which they clash.
 */
export type ExportColumnConflict<
  Sibling extends ExportColumnVariable = ExportColumnVariable,
> =
  | {
      readonly kind: 'reserved';
      readonly column: string;
      readonly origin: ExportColumnOrigin;
      readonly reservedColumn: string;
      readonly formats: readonly ExportColumnFormat[];
    }
  | {
      readonly kind: 'sibling';
      readonly column: string;
      readonly origin: ExportColumnOrigin;
      readonly sibling: Sibling;
      readonly siblingColumn: string;
      readonly siblingOrigin: ExportColumnOrigin;
      readonly formats: readonly ExportColumnFormat[];
      /**
       * Set when `column` and `siblingColumn` are different text that a format
       * writes the same way, such as GraphML's `close friend` and
       * `close_friend`: the column as that format writes it.
       */
      readonly writtenColumn?: string;
    }
  | {
      /**
       * Two of the candidate's own columns, different text that a format
       * writes the same way, such as GraphML's columns for the options `a b`
       * and `a?b`. `otherColumn` and `otherOrigin` describe the other one.
       */
      readonly kind: 'own';
      readonly column: string;
      readonly origin: ExportColumnOrigin;
      readonly otherColumn: string;
      readonly otherOrigin: ExportColumnOrigin;
      readonly formats: readonly ExportColumnFormat[];
      /** The column both are written as. */
      readonly writtenColumn: string;
    };

const writtenColumn = (format: ExportColumnFormat, column: string): string =>
  format === 'csv' ? neutralizeCsvFormula(column) : toGraphMLAttrName(column);

type ComparableEntry = ExportColumnEntry & { readonly key: string };

const originKey = (origin: ExportColumnOrigin): string => {
  switch (origin.kind) {
    case 'name':
      return 'name';
    case 'option':
      return `option:${typeof origin.value}:${String(origin.value)}`;
    case 'layout':
      return `layout:${origin.axis}`;
    default: {
      const unhandled: never = origin;
      throw new Error('Unhandled export column origin', { cause: unhandled });
    }
  }
};

// Screen-space columns included: a name is chosen long before anyone picks
// the options it will be exported with.
const comparableEntries = (
  format: ExportColumnFormat,
  variable: ExportColumnVariable,
): ComparableEntry[] =>
  columnEntries(format, variable, true).map((entry) => ({
    ...entry,
    key: normalizeForComparison(writtenColumn(format, entry.column)),
  }));

const reservedColumnsFor = (
  format: ExportColumnFormat,
  entity: ExportColumnEntity,
): Map<string, string> => {
  const reserved = new Map<string, string>();
  for (const column of reservedExportColumns[format][entity]) {
    const key = normalizeForComparison(writtenColumn(format, column));
    if (!reserved.has(key)) reserved.set(key, column);
  }
  return reserved;
};

/**
 * Every export column `candidate` would write that a built-in column, one of
 * `siblings`, or another of its own columns already writes, in any export
 * format.
 *
 * `candidate` is the variable as it would be saved: its name, type and
 * options. `siblings` are the other variables of the same node or edge type,
 * or the other ego variables, never the candidate itself. The check is
 * symmetric, so a rename, a new option and a new variable are all judged by
 * the same call.
 *
 * Each format's columns are compared as that format writes them, and only
 * with that format's columns: a CSV header never shares a file with a GraphML
 * attribute. Written columns are compared with `normalizeForComparison`, the
 * comparison the editors' duplicate-name check makes. A clash found in both
 * formats is reported once, with both formats. A sibling whose name is the
 * candidate's own is skipped: that is a duplicate name, which the editors
 * already refuse with their own message. So are two of the candidate's own
 * columns that are the same text, which are two options with the same value,
 * refused as a duplicate value.
 */
export const findExportColumnConflicts = <
  Sibling extends ExportColumnVariable,
>({
  entity,
  candidate,
  siblings,
}: Readonly<{
  entity: ExportColumnEntity;
  candidate: ExportColumnVariable;
  siblings: readonly Sibling[];
}>): ExportColumnConflict<Sibling>[] => {
  const candidateName = normalizeForComparison(candidate.name);
  const others = siblings.filter(
    (sibling) => normalizeForComparison(sibling.name) !== candidateName,
  );

  // Keyed by the two columns as text, so the same clash found in a second
  // format adds that format rather than a second conflict.
  const found = new Map<
    string,
    {
      readonly conflict: ExportColumnConflict<Sibling>;
      readonly formats: ExportColumnFormat[];
    }
  >();
  const record = (
    identity: readonly (string | number)[],
    format: ExportColumnFormat,
    conflict: (formats: ExportColumnFormat[]) => ExportColumnConflict<Sibling>,
  ) => {
    const key = JSON.stringify(identity);
    const existing = found.get(key);
    if (existing) {
      existing.formats.push(format);
      return;
    }
    const formats = [format];
    found.set(key, { conflict: conflict(formats), formats });
  };

  for (const format of FORMATS) {
    const reserved = reservedColumnsFor(format, entity);
    const siblingEntries = others.map((sibling, index) => ({
      sibling,
      index,
      entries: comparableEntries(format, sibling),
    }));
    const ownEntries = comparableEntries(format, candidate);
    for (const own of ownEntries) {
      const { column, origin, key } = own;
      const ownColumn = normalizeForComparison(column);
      const reservedColumn = reserved.get(key);
      if (reservedColumn !== undefined) {
        record(
          [
            'reserved',
            ownColumn,
            originKey(origin),
            normalizeForComparison(reservedColumn),
          ],
          format,
          (formats) => ({
            kind: 'reserved',
            column,
            origin,
            reservedColumn,
            formats,
          }),
        );
      }
      for (const { sibling, index, entries } of siblingEntries) {
        for (const entry of entries) {
          if (entry.key !== key) continue;
          const siblingColumn = normalizeForComparison(entry.column);
          record(
            [
              'sibling',
              ownColumn,
              originKey(origin),
              index,
              siblingColumn,
              originKey(entry.origin),
            ],
            format,
            (formats) => ({
              kind: 'sibling',
              column,
              origin,
              sibling,
              siblingColumn: entry.column,
              siblingOrigin: entry.origin,
              formats,
              ...(siblingColumn === ownColumn
                ? {}
                : { writtenColumn: writtenColumn(format, column) }),
            }),
          );
        }
      }
      for (const other of ownEntries) {
        if (other === own || other.key !== key) continue;
        const otherColumn = normalizeForComparison(other.column);
        if (otherColumn === ownColumn) continue;
        record(
          [
            'own',
            ownColumn,
            originKey(origin),
            otherColumn,
            originKey(other.origin),
          ],
          format,
          (formats) => ({
            kind: 'own',
            column,
            origin,
            otherColumn: other.column,
            otherOrigin: other.origin,
            formats,
            writtenColumn: writtenColumn(format, column),
          }),
        );
      }
    }
  }
  return [...found.values()].map(({ conflict }) => conflict);
};

/**
 * Another layout, or a variable of one node type, as far as the columns a
 * layout is exported to can meet it. `nodeType` names the type a variable
 * belongs to, and is absent for a layout.
 */
type LayoutExportColumnSibling = ExportColumnVariable &
  Readonly<{ id: string; nodeType?: string }>;

/** One way the columns of the layout stored under `layoutId` clash. */
type LayoutExportColumnConflict = Readonly<{
  layoutId: string;
  conflict: ExportColumnConflict<LayoutExportColumnSibling>;
}>;

const asLayoutSibling = ([id, { name }]: readonly [
  string,
  Readonly<{ name: string }>,
]): LayoutExportColumnSibling => ({ id, name, type: 'layout' });

/**
 * Every export column a layout writes that a built-in node column, a
 * variable of any node type or another layout also writes, in any export
 * format.
 *
 * A layout's positions are written as columns of every node type that has
 * it (`name_x` and `name_y`, the screen-space pair, and GraphML's `name_X`
 * and `name_Y`), so each layout is compared with the variables of every node
 * type. A clash between two layouts is reported once, for the later of them
 * in record order. A layout named like a variable or like another layout is
 * left to the duplicate-name check, as `findExportColumnConflicts` leaves it.
 */
export const findLayoutExportColumnConflicts = (
  layouts: Readonly<Record<string, Readonly<{ name: string }>>>,
  nodeVariablesByType: Readonly<
    Record<string, Readonly<Record<string, ExportColumnVariable>>>
  >,
): LayoutExportColumnConflict[] => {
  const entries = Object.entries(layouts);
  const variables = Object.entries(nodeVariablesByType).flatMap(
    ([nodeType, byId]) =>
      Object.entries(byId).map(([id, variable]): LayoutExportColumnSibling => ({
        ...variable,
        id,
        nodeType,
      })),
  );
  return entries.flatMap((entry, index) =>
    findExportColumnConflicts({
      entity: 'node',
      candidate: asLayoutSibling(entry),
      siblings: [...entries.slice(0, index).map(asLayoutSibling), ...variables],
    }).map((conflict) => ({ layoutId: entry[0], conflict })),
  );
};
