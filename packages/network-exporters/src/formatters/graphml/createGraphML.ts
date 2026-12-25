import { XMLSerializer } from '@xmldom/xmldom';

import {
  caseProperty,
  protocolName,
  sessionFinishTimeProperty,
  sessionProperty,
  sessionStartTimeProperty,
} from '@codaco/shared-consts';

import type { ExportOptions } from '../../options';
import type { ExportWarning } from '../../output';
import type { ExportFileNetwork } from '../../session/exportFile';
import { columnCodebook } from '../../utils/columnCodebook';
import { exportedInterviewDate } from '../../utils/exportedInterviewDate';
import getDataElementGenerator from './generateDataElements';
import getKeyElementGenerator from './generateKeyElements';
import { caseIdAttribute, setUpXml } from './helpers';
import { type LabelledProtocol, nodeLabeller } from './nodeLabel';
import { scrubXmlDocument } from './xmlScrub';

/**
 * Generator function to supply XML content in chunks to both string and stream producers
 * @param {*} network
 * @param {*} protocol its codebook, and what its nodes' labels are read in
 * @param {*} exportOptions
 * @param {*} reportWarning called with each change the export made to what it was given
 */
async function graphMLGenerator(
  network: ExportFileNetwork,
  protocol: LabelledProtocol,
  exportOptions: ExportOptions,
  reportWarning: (warning: ExportWarning) => void,
): Promise<string> {
  const { codebook } = protocol;
  // The keys and the data are made from the same object: a key's ids are looked
  // up by its attribute's record (`GraphMLKeyIds`).
  const columns = columnCodebook(codebook);
  const xmlDoc = setUpXml(network.sessionVariables);

  const generateKeyElements = getKeyElementGenerator(
    codebook,
    columns,
    exportOptions,
  );

  // <graphml /> is where <key /> elements are attached
  const graphMLElement = xmlDoc.getElementsByTagName('graphml')[0];

  // <graph /> is where <data />, <node />, and <edge /> elements are attached
  const graphElement = xmlDoc.getElementsByTagName('graph')[0];

  if (!graphMLElement || !graphElement) {
    throw new Error('GraphML document missing expected root elements');
  }

  const {
    fragment: keyElements,
    keyIds,
    variableKeyNames,
    renamedColumns,
  } = await generateKeyElements({
    ego: [network.ego],
    node: network.nodes,
    edge: network.edges,
  });
  graphMLElement.insertBefore(keyElements, graphElement);

  const protocolNameText = network.sessionVariables[protocolName];
  for (const renamed of renamedColumns) {
    reportWarning({
      kind: 'column-renamed',
      protocolName: protocolNameText,
      format: 'graphml',
      ...renamed,
    });
  }

  const generateDataElements = getDataElementGenerator(
    codebook,
    columns,
    exportOptions,
    keyIds,
    nodeLabeller(protocol, {
      nodes: network.nodes,
      edges: network.edges,
      ego: network.ego,
      date: exportedInterviewDate({
        start: network.sessionVariables[sessionStartTimeProperty],
        finish: network.sessionVariables[sessionFinishTimeProperty],
      }),
    }),
  );
  graphElement.appendChild(generateDataElements(network.ego));
  graphElement.appendChild(generateDataElements(network.nodes));
  graphElement.appendChild(generateDataElements(network.edges));

  // Characters XML 1.0 cannot hold would make the whole file unreadable, so
  // they are removed wherever they are. A change to what a participant or
  // researcher entered for an interview is reported per interview. The
  // protocol's own names (its name, a type's name, a column name) lose theirs
  // silently: schema 9 refuses these characters there and the migration to it
  // removes them, so only a protocol still on schema 8 can bring one here,
  // and there is nothing a researcher could do about it from an export.
  // Everything else written here is generated, and cannot hold them.
  const changedVariables = new Set<string>();
  let caseIdChanged = false;
  scrubXmlDocument(xmlDoc, ({ element, attribute }) => {
    if (element === graphElement && attribute === caseIdAttribute) {
      caseIdChanged = true;
    } else if (element.tagName === 'data' && attribute === null) {
      const name = variableKeyNames.get(element.getAttribute('key') ?? '');
      if (name !== undefined) changedVariables.add(name);
    }
  });
  if (caseIdChanged || changedVariables.size > 0) {
    reportWarning({
      kind: 'xml-illegal-characters',
      sessionId: network.sessionVariables[sessionProperty],
      caseId: network.sessionVariables[caseProperty],
      variables: [...changedVariables],
      caseIdChanged,
    });
  }

  // Serialize the XML document
  const serializer = new XMLSerializer();
  return serializer.serializeToString(xmlDoc);
}

export default graphMLGenerator;
