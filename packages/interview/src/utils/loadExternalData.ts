import { hash } from 'ohash';

// import CSVWorker from './csvDecoder.worker';
import { readRosterCsv } from '@codaco/protocol-validation';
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
 * A node for each row of a data file, carrying only the columns that the
 * mapping names, each stored under the attribute it is mapped to. Every other
 * column is dropped, so no node is ever created with an attribute that the
 * codebook does not declare.
 *
 * Two columns mapped to one attribute are refused, because keeping either would
 * silently drop the other column's values.
 */
export const applyColumnMapping = (
  mapping: ColumnMappingEntries,
  subjectType: string,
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
    const attributes: NcNode[EntityAttributesProperty] = Object.fromEntries(
      [...columnByVariable].flatMap(([variable, column]) => {
        const value = Object.hasOwn(row, column) ? row[column] : undefined;
        return value === undefined ? [] : [[variable, value] as const];
      }),
    );

    return {
      type: subjectType,
      [entityPrimaryKeyProperty]: uuid,
      [entityAttributesProperty]: attributes,
    };
  };
};
