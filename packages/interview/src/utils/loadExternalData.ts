import { hash } from 'ohash';

// import CSVWorker from './csvDecoder.worker';
import {
  type Codebook,
  dataFileAnswer,
  type NodeDefinition,
  readRosterCsv,
} from '@codaco/protocol-validation';
import {
  type EntityAttributesProperty,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
  VariableValueSchema,
} from '@codaco/shared-consts';

/**
 * Converting data from CSV to our network JSON format is expensive, and so happens
 * inside of a worker to keep the app as responsive as possible.
 *
 * This function takes the result of the platform-specific file load operation,
 * and then initializes the conversion worker, before sending it the file contents
 * to decode.
 */
// const convertCSVToJsonWithWorker = (data) => new Promise((resolve, reject) => {
//   worker.postMessage(data);
//   worker.onerror = (event) => {
//     reject(event);
//   };
//   worker.onmessage = (event) => {
//     resolve(event.data);
//   };
// });

type ExternalNode = Record<string, unknown> & {
  [entityAttributesProperty]?: NcNode[EntityAttributesProperty];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Built with Object.fromEntries, which defines own properties: assigning a
// column called `__proto__` onto a plain object would set its prototype instead.
const parseExternalAttributes = (
  value: unknown,
): Record<string, VariableValue> => {
  if (!isRecord(value)) {
    throw new TypeError('External node attributes must be an object.');
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([, attributeValue]) =>
          attributeValue !== null && attributeValue !== undefined,
      )
      .map(([name, attributeValue]) => [
        name,
        VariableValueSchema.parse(attributeValue),
      ]),
  );
};

const parseExternalNode = (value: unknown): ExternalNode => {
  if (!isRecord(value)) {
    throw new TypeError('External network nodes must be objects.');
  }

  const attributes = value[entityAttributesProperty];

  if (attributes === undefined) {
    return { ...value };
  }

  return {
    ...value,
    [entityAttributesProperty]: parseExternalAttributes(attributes),
  };
};

const parseExternalNetwork = (value: unknown): { nodes: ExternalNode[] } => {
  if (!isRecord(value)) {
    throw new TypeError('External network data must be an object.');
  }

  const nodes = value.nodes;

  if (nodes === null || nodes === undefined) {
    return { nodes: [] };
  }

  if (!Array.isArray(nodes)) {
    throw new TypeError('External network nodes must be an array.');
  }

  return { nodes: nodes.map(parseExternalNode) };
};

const CSVToJSONNetworkFormat = async (
  data: string,
): Promise<ExternalNode[]> => {
  const { rows } = await readRosterCsv(data);

  return rows.map(({ values }) => ({
    [entityAttributesProperty]: parseExternalAttributes(values),
  }));
};

const convertCSVToJsonWithWorker = async (data: string) => {
  return CSVToJSONNetworkFormat(data);
};

/**
 * Loads network data from assets and appends objectHash uids.
 */
const loadExternalData = async (fileName: string, url: string) => {
  const isCSV = fileName.split('.').pop() === 'csv';

  const data = await fetch(url);
  if (!data.ok) {
    throw new Error(
      `External data "${fileName}" failed to load (${data.status})`,
    );
  }

  if (isCSV) {
    const text = await data.text();
    const nodes = await convertCSVToJsonWithWorker(text);
    return { nodes };
  }

  const json: unknown = await data.json();
  return parseExternalNetwork(json);
};

export default loadExternalData;

/**
 * Which column of a data file is stored in which attribute of the node type
 * that a stage creates (the stage's or the panel's `columnMapping`). A column
 * with no entry is not stored.
 */
export type ColumnMappingEntries = readonly Readonly<{
  column: string;
  variable: string;
}>[];

/**
 * The layouts of the codebook, and the names that the node type gives them
 * for its data files (`rosterLayoutNames`), by which a data file's columns
 * give positions.
 */
export type LayoutColumns = Readonly<{
  layouts?: Codebook['layouts'];
  rosterLayoutNames?: NodeDefinition['rosterLayoutNames'];
}>;

type LayoutColumn = Readonly<{ layoutId: string; axis?: 'x' | 'y' }>;

/**
 * The layout that a column heading gives a position in, if any. A
 * `<layout name>` heading, as a JSON network names a position, gives the
 * whole position; a `<layout name>_x` or `<layout name>_y` heading, as an
 * export names a layout's columns, gives one coordinate. A layout name is
 * looked up first among the names that the node type gives layouts, and then
 * among the layouts' own names. Names are compared in NFC, because a heading
 * written elsewhere may spell the same text decomposed.
 */
const layoutColumnOf = (
  { layouts, rosterLayoutNames }: LayoutColumns,
  heading: string,
): LayoutColumn | undefined => {
  if (layouts === undefined) return undefined;
  const layoutIdByName = (name: string) => {
    const target = name.normalize('NFC');
    const rosterName = Object.entries(rosterLayoutNames ?? {}).find(
      ([candidate]) => candidate.normalize('NFC') === target,
    )?.[1];
    if (rosterName !== undefined) return rosterName;
    return Object.entries(layouts).find(
      ([, layout]) => layout.name.normalize('NFC') === target,
    )?.[0];
  };
  const whole = layoutIdByName(heading);
  if (whole !== undefined) return { layoutId: whole };
  if (!(heading.endsWith('_x') || heading.endsWith('_y'))) return undefined;
  const layoutId = layoutIdByName(heading.slice(0, -2));
  if (layoutId === undefined) return undefined;
  return { layoutId, axis: heading.endsWith('_x') ? 'x' : 'y' };
};

/** A coordinate of a data file as a number, or `undefined` when it is not one. */
const coordinateOf = (value: unknown): number | undefined => {
  const number = dataFileAnswer({ type: 'number' }, value, 'csv');
  return typeof number === 'number' ? number : undefined;
};

/**
 * A node for each row of a data file, carrying only the columns that the
 * mapping names, each stored under the attribute it is mapped to, and the
 * positions that its other columns give in the codebook's layouts
 * (`layoutColumnOf`), each stored under the layout's id. Every other column is
 * dropped, so no node is ever created with an attribute that the codebook
 * does not declare. A column that the mapping names is never read as a
 * position.
 *
 * Two columns mapped to one attribute are refused, because keeping either would
 * silently drop the other column's values, and so are two columns that give
 * the same position, or the same coordinate of one.
 */
export const applyColumnMapping = (
  mapping: ColumnMappingEntries,
  subjectType: string,
  layoutColumns: LayoutColumns = {},
) => {
  const columnByVariable = new Map<string, string>();
  for (const { column, variable } of mapping) {
    const earlier = columnByVariable.get(variable);
    if (earlier !== undefined && earlier !== column) {
      throw new Error(
        `The data file columns ${JSON.stringify(earlier)} and ${JSON.stringify(column)} are both mapped to the attribute ${JSON.stringify(variable)}.`,
      );
    }
    columnByVariable.set(variable, column);
  }
  const mappedColumns = new Set(columnByVariable.values());

  // The positions that a row's unmapped columns give, by layout id.
  const positionsOf = (
    row: NcNode[EntityAttributesProperty],
  ): [string, VariableValue][] => {
    const headingByKey = new Map<string, string>();
    const whole = new Map<string, VariableValue>();
    const coordinates = new Map<string, { x?: number; y?: number }>();
    for (const [heading, value] of Object.entries(row)) {
      if (mappedColumns.has(heading)) continue;
      const layoutColumn = layoutColumnOf(layoutColumns, heading);
      if (layoutColumn === undefined) continue;
      const { layoutId, axis } = layoutColumn;
      const key = axis === undefined ? layoutId : `${layoutId}_${axis}`;
      const earlier = headingByKey.get(key);
      if (earlier !== undefined) {
        throw new Error(
          `The data file columns ${JSON.stringify(earlier)} and ${JSON.stringify(heading)} both give the position ${JSON.stringify(key)}.`,
        );
      }
      headingByKey.set(key, heading);
      if (axis === undefined) {
        whole.set(layoutId, value);
      } else {
        const coordinate = coordinateOf(value);
        if (coordinate === undefined) continue;
        coordinates.set(layoutId, {
          ...coordinates.get(layoutId),
          [axis]: coordinate,
        });
      }
    }
    for (const [layoutId, { x, y }] of coordinates) {
      // A position given whole comes first; a pair with a coordinate missing
      // is no position.
      if (whole.has(layoutId) || x === undefined || y === undefined) continue;
      whole.set(layoutId, { x, y });
    }
    return [...whole];
  };

  return (node: ExternalNode, index: number): NcNode => {
    // Salt the content hash with the row's data-file position so byte-identical
    // rows receive distinct (but deterministic) primary keys. Without the index
    // the Collection keyExtractor dedupes identical rows to a single card.
    // Prefix with the subject type so the same asset parsed for two different
    // node types can never collide: a row's identity is scoped to the subject
    // it was parsed for, keeping primary keys unique within a single network.
    // Hashed over the row as the file gives it, so editing the mapping never
    // changes which node a row is.
    const uuid = `${subjectType}_${hash({ node, index })}`;

    const row = node[entityAttributesProperty] ?? {};
    // Built with Object.fromEntries, which defines own properties, and read as
    // own properties only: a column called `__proto__` is just a column. A
    // column that the row has no value for stores nothing.
    const attributes: NcNode[EntityAttributesProperty] = Object.fromEntries([
      ...positionsOf(row),
      ...[...columnByVariable].flatMap(([variable, column]) => {
        const value = Object.hasOwn(row, column) ? row[column] : undefined;
        return value === undefined ? [] : [[variable, value] as const];
      }),
    ]);

    return {
      type: subjectType,
      [entityPrimaryKeyProperty]: uuid,
      [entityAttributesProperty]: attributes,
    };
  };
};
