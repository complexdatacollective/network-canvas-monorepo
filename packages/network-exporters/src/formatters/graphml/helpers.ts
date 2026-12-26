import { DOMImplementation } from '@xmldom/xmldom';

import {
  type NcEgo,
  type NcEntity,
  caseProperty,
  codebookHashProperty,
  edgeSourceProperty,
  finishOutcomeProperty,
  protocolName,
  protocolProperty,
  protocolVersionProperty,
  sessionExportTimeProperty,
  sessionFinishTimeProperty,
  sessionProperty,
  sessionStartTimeProperty,
  type VariableValue,
  readOwnProperty,
} from '@codaco/shared-consts';

import type { EdgeWithResequencedID, NodeWithResequencedID } from '../../input';
import type { ExportFileNetwork } from '../../session/exportFile';
import type {
  ColumnAttributes,
  ColumnCodebook,
} from '../../utils/columnCodebook';
import { getEntityAttributes } from '../../utils/general';

export function getCodebookVariablesForEntity(
  entity: NodeWithResequencedID | EdgeWithResequencedID | NcEgo,
  columns: ColumnCodebook,
): ColumnAttributes {
  if (!('type' in entity)) {
    return columns.ego.variables;
  }

  if (edgeSourceProperty in entity) {
    return readOwnProperty(columns.edge, entity.type)?.variables ?? {};
  }

  return readOwnProperty(columns.node, entity.type)?.variables ?? {};
}

export function createDocumentFragment() {
  const dom = new DOMImplementation().createDocument(null, 'root', null);
  const fragment = dom.createDocumentFragment();

  return fragment;
}

// Named once so the code that reports a change to the case ID finds the
// attribute `setUpXml` writes it to.
export const caseIdAttribute = 'nc:caseId';

export const setUpXml = (
  sessionVariables: ExportFileNetwork['sessionVariables'],
) => {
  const doc = new DOMImplementation().createDocument(null, 'graphml', null);

  // Set the necessary namespaces and attributes
  const root = doc.documentElement;
  if (!root) throw new Error('GraphML document missing root element');
  root.setAttribute('xmlns', 'http://graphml.graphdrawing.org/xmlns');
  root.setAttribute('xmlns:xsi', 'http://www.w3.org/2001/XMLSchema-instance');
  root.setAttribute(
    'xsi:schemaLocation',
    'http://graphml.graphdrawing.org/xmlns http://graphml.graphdrawing.org/xmlns/1.0/graphml.xsd',
  );
  root.setAttribute('xmlns:nc', 'http://schema.networkcanvas.com/xmlns');

  const pi = doc.createProcessingInstruction(
    'xml',
    'version="1.0" encoding="UTF-8"',
  );
  doc.insertBefore(pi, doc.firstChild);

  // Create the graph element
  const graph = doc.createElement('graph');

  // Add attributes
  graph.setAttribute('edgedefault', 'undirected');
  graph.setAttribute(caseIdAttribute, sessionVariables[caseProperty]);
  graph.setAttribute('nc:sessionUUID', sessionVariables[sessionProperty]);
  graph.setAttribute('nc:protocolName', sessionVariables[protocolName]);
  graph.setAttribute('nc:protocolUID', sessionVariables[protocolProperty]);
  const protocolVersion = sessionVariables[protocolVersionProperty];
  if (protocolVersion !== undefined) {
    graph.setAttribute('nc:protocolVersion', String(protocolVersion));
  }
  graph.setAttribute('nc:codebookHash', sessionVariables[codebookHashProperty]);
  graph.setAttribute(
    'nc:sessionExportTime',
    sessionVariables[sessionExportTimeProperty],
  );

  if (sessionVariables[sessionStartTimeProperty]) {
    graph.setAttribute(
      'nc:sessionStartTime',
      sessionVariables[sessionStartTimeProperty],
    );
  }

  if (sessionVariables[sessionFinishTimeProperty]) {
    graph.setAttribute(
      'nc:sessionFinishTime',
      sessionVariables[sessionFinishTimeProperty],
    );
  }

  if (sessionVariables[finishOutcomeProperty]) {
    graph.setAttribute(
      'nc:finishOutcome',
      sessionVariables[finishOutcomeProperty],
    );
  }

  root.appendChild(graph);

  return doc;
};

const utf8Encoder = new TextEncoder();

export const sha1 = async (text: string): Promise<string> => {
  const data = utf8Encoder.encode(text);
  const digest = await crypto.subtle.digest('SHA-1', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
};

/**
 * For a given key, return a valid Graphml data 'type' for encoding
 * Graphml types are extended from xs:NMTOKEN:
 *   - boolean
 *   - int
 *   - long
 *   - float
 *   - double
 *   - string
 *
 * @param {*} data
 * @param {*} key
 */

type GraphMLKeyType =
  | 'boolean'
  | 'int'
  | 'long'
  | 'float'
  | 'double'
  | 'string';

export const getGraphMLTypeForKey = (
  data: readonly NcEntity[],
  key: string,
): GraphMLKeyType =>
  data.reduce<GraphMLKeyType | null>((result, value) => {
    const attribute = readOwnProperty(getEntityAttributes(value), key);

    // If the attribute is not present, return the current result
    if (attribute === undefined) return result;

    const currentType = getAttributeType(attribute);

    // If we haven't yet set a type, set it to whatever we detected the type as
    if (result === null) return currentType;

    // If types match, keep that type
    if (currentType === result) return currentType;

    // Always upgrade to a higher precision number type - never downgrade
    if (currentType === 'double' && result === 'int') return 'double';
    if (currentType === 'int' && result === 'double') return 'double';

    // Default to string when types don't match
    return 'string';
  }, null) ?? 'string'; // Default to string if no values are processed

function getAttributeType(attribute: VariableValue): GraphMLKeyType {
  // Determine the type of the attribute value
  if (typeof attribute === 'boolean') {
    return 'boolean';
  }

  if (typeof attribute === 'number') {
    // For numbers, check if integer or floating point
    return Number.isInteger(attribute) ? 'int' : 'double';
  }

  // Handle string representation of numbers
  // Handle potential object values before stringifying
  const attrVal = attribute;
  const attrStr =
    typeof attrVal === 'object' ? JSON.stringify(attrVal) : attrVal;

  // Integer pattern
  if (/^-?\d+$/.exec(attrStr)) {
    return 'int';
  }

  // Float pattern
  if (/^-?\d+\.\d+$/.exec(attrStr)) {
    return 'double';
  }

  return 'string';
}

export const createDataElement = (
  attributes: Record<string, string>,
  text: string,
) => {
  const dom = new DOMImplementation().createDocument(null, 'root', null);
  const textNode = dom.createTextNode(text);
  const element = dom.createElement('data');
  Object.entries(attributes).forEach(([key, val]) => {
    element.setAttribute(key, val);
  });

  element.appendChild(textNode);

  return element;
};
