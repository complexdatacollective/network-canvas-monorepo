import { get } from 'es-toolkit/compat';

import {
  dataFileKindOf,
  findCollidingAttributeNames,
  findRosterCharacterProblems,
  getVariableNamesFromNetwork,
  type Network,
  readDataFileColumns,
  readRosterCsv,
  type RosterFormat,
  validateNames,
} from '@codaco/protocol-validation';
import { validateNetworkAgainstEndpointRules } from '@codaco/protocol-validation/edge-type-rules';
import { entityAttributesProperty } from '@codaco/shared-consts';

import {
  EndpointRuleAssetError,
  type EndpointRuleAssetProblem,
} from './endpointRuleAssetError.ts';
import { getSupportedAssetType } from './importAsset.ts';
import { RosterCharacterError } from './rosterCharacterError.ts';

type CodedError = {
  code?: string;
} & Error;

/**
 * A CSV roster as the interview reads it, so the columns that a stage can use
 * are the ones that the interview has. A row with more or fewer cells than the header
 * has columns is refused rather than read short.
 */
const parseCsvNetwork = async (text: string) => {
  const { columns, rows } = await readRosterCsv(text);

  if (rows.some(({ cells }) => cells !== columns.length)) {
    const error: CodedError = new Error(
      'A row of this file has more or fewer cells than the header has columns.',
    );
    error.code = 'COLUMN_MISMATCHED';
    throw error;
  }

  const records = rows.map(({ values }) => values);
  const network: Network = {
    nodes: records.map((values) => ({ [entityAttributesProperty]: values })),
    edges: [],
  };
  return { network, records };
};

const extensionOf = (filename: string) =>
  filename.split('.').pop()?.toLowerCase() ?? '';

/**
 * The nodes and edges of a stored network data file, or `null` for a file
 * whose name says it is not one.
 */
export const readNetwork = async (
  filename: string,
  text: string,
): Promise<Network | null> => {
  switch (extensionOf(filename)) {
    case 'csv':
      return (await parseCsvNetwork(text)).network;
    case 'json':
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the researcher's own network file; its shape is checked when the asset is imported (validateNetwork reads its attribute names) and a malformed file fails there
      return JSON.parse(text) as Network;
    default:
      return null;
  }
};

/**
 * The columns of a network data file, in the order of the file, each with the
 * type inferred from its values: the headings of a CSV file, or the attribute
 * names of a JSON network's nodes in the order in which they first appear.
 * Read with protocol-validation's `readDataFileColumns`, the reader that the
 * 8→9 migration uses, so a stage maps the columns that the migration mapped.
 *
 * `null` for a file whose name says it is not a data file.
 */
export const getNetworkColumns = async (filename: string, content: string) => {
  const kind = dataFileKindOf(filename);
  return kind === undefined ? null : readDataFileColumns({ content, kind });
};

type ValidationResult = {
  duplicateCount: number;
};

const countDuplicateRows = (
  rows: readonly Readonly<Record<string, unknown>>[],
): number => {
  const seen = new Set<string>();
  let count = 0;
  for (const row of rows) {
    const key = JSON.stringify(row);
    if (seen.has(key)) {
      count++;
    } else {
      seen.add(key);
    }
  }
  return count;
};

// First, so a roster is refused for the character itself rather than for a
// parse failure the character caused.
const refuseUnsupportedCharacters = async (
  text: string,
  format: RosterFormat,
) => {
  const { problems, total } = await findRosterCharacterProblems(text, format);
  const [first] = problems;
  if (first !== undefined) {
    throw new RosterCharacterError(first, total);
  }
};

type EdgeRulesCodebook = Parameters<
  typeof validateNetworkAgainstEndpointRules
>[1];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const optionalString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/**
 * Refuses a JSON network whose edges of a codebook edge type break the
 * codebook's edge type rules. An edge without a codebook type, or without both
 * ends, is not one an edge type can judge, so it is left out: a hand-made
 * network often types its edges with words of its own, such as "friend".
 */
const refuseEdgesTheRulesForbid = (
  parsed: unknown,
  codebook: EdgeRulesCodebook,
) => {
  if (!isRecord(parsed)) return;
  const edgeTypes = codebook.edge ?? {};
  const nodes = (Array.isArray(parsed.nodes) ? parsed.nodes : [])
    .filter(isRecord)
    .map((node) => ({
      _uid: optionalString(node._uid),
      type: optionalString(node.type),
    }));
  const positions: number[] = [];
  const edges = (Array.isArray(parsed.edges) ? parsed.edges : []).flatMap(
    (edge: unknown, index) => {
      if (!isRecord(edge)) return [];
      const { from, to, type } = edge;
      if (
        typeof from !== 'string' ||
        typeof to !== 'string' ||
        typeof type !== 'string' ||
        !Object.hasOwn(edgeTypes, type)
      ) {
        return [];
      }
      positions.push(index + 1);
      return [{ from, to, type }];
    },
  );
  const position = (edgeIndex: number) => positions[edgeIndex] ?? 0;
  const nodeTypeName = (type: string) => {
    const definition = codebook.node?.[type];
    return isRecord(definition) && typeof definition.name === 'string'
      ? definition.name
      : type;
  };
  const problems = validateNetworkAgainstEndpointRules(
    { nodes, edges },
    codebook,
  ).map((problem): EndpointRuleAssetProblem => {
    const edge = position(problem.edgeIndex);
    if (problem.kind === 'duplicate') {
      return {
        edge,
        kind: 'duplicate',
        original: position(problem.duplicateOfIndex),
      };
    }
    if (problem.kind === 'endpointTypesNotAllowed') {
      return {
        edge,
        kind: 'endpointTypesNotAllowed',
        source: nodeTypeName(problem.sourceType),
        target: nodeTypeName(problem.targetType),
      };
    }
    return { edge, kind: problem.kind };
  });
  const [first, ...rest] = problems;
  if (first === undefined) return;
  throw new EndpointRuleAssetError([first, ...rest]);
};

const validateNetwork = async (
  file: File,
  codebook: EdgeRulesCodebook,
): Promise<ValidationResult> => {
  const extension = extensionOf(file.name);

  let network: Network | undefined;
  let duplicateCount = 0;

  if (extension === 'json') {
    const text = await file.text();
    await refuseUnsupportedCharacters(text, 'json');
    const parsed: unknown = JSON.parse(text);
    refuseEdgesTheRulesForbid(parsed, codebook);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the researcher's file; the empty check, getVariableNamesFromNetwork and validateNames below read its nodes and edges, and a malformed file fails there
    network = parsed as Network;
  } else if (extension === 'csv') {
    const text = await file.text();
    await refuseUnsupportedCharacters(text, 'csv');
    const parsed = await parseCsvNetwork(text);
    duplicateCount = countDuplicateRows(parsed.records);
    network = parsed.network;
  }

  if (
    network === undefined ||
    (get(network, 'nodes', []).length === 0 &&
      get(network, 'edges', []).length === 0)
  ) {
    // Coded so the message survives to the researcher: an uncoded import
    // failure is replaced with generic copy (see `importFailureText` in
    // protocol-builder) because those are internal.
    const error: CodedError = new Error(
      "This network file doesn't contain any nodes or edges.",
    );
    error.code = 'NETWORK_EMPTY';
    throw error;
  }

  const variableNames = getVariableNamesFromNetwork(network);

  // Checked before validateNames, which reports these too, so they carry
  // their own code and researcher-facing message.
  const collisions = findCollidingAttributeNames(variableNames);

  if (collisions.length > 0) {
    const error: CodedError = new Error(
      `Column headers that are the same name written in different ways: ${collisions.map((group) => group.map((name) => JSON.stringify(name)).join(' and ')).join(', ')}.`,
    );
    error.code = 'DUPLICATE_COLUMN';
    throw error;
  }

  const errorString = validateNames(variableNames);

  if (errorString) {
    const error: CodedError = new Error(errorString);
    error.code = 'VARIABLE_NAME';
    throw error;
  }

  return { duplicateCount };
};

export const validateAsset = async (
  file: File,
  codebook: EdgeRulesCodebook,
): Promise<ValidationResult> => {
  const assetType = getSupportedAssetType(file.name);

  if (!assetType) {
    const error: CodedError = new Error(
      'That file type is not supported as a resource.',
    );
    error.code = 'UNSUPPORTED_TYPE';
    throw error;
  }

  if (assetType === 'network') {
    return await validateNetwork(file, codebook);
  }

  return { duplicateCount: 0 };
};

/**
 * The properties of each feature in a GeoJSON file's text, or `null` for a file
 * without a list of features. A feature with no properties (GeoJSON allows
 * that) contributes nothing.
 */
export const readGeoJsonFeatures = (
  text: string,
): Record<string, unknown>[] | null => {
  const geoJson: unknown = JSON.parse(text);
  if (!isRecord(geoJson) || !Array.isArray(geoJson.features)) {
    return null;
  }
  return geoJson.features.flatMap((feature: unknown) =>
    isRecord(feature) && isRecord(feature.properties)
      ? [feature.properties]
      : [],
  );
};

export const readGeoJsonFeatureProperties = (
  text: string,
): Record<string, unknown>[] => readGeoJsonFeatures(text) ?? [];

/** The names of the properties that the features of a GeoJSON file have. */
export const getGeoJsonVariables = (text: string): string[] =>
  Array.from(new Set(readGeoJsonFeatureProperties(text).flatMap(Object.keys)));
