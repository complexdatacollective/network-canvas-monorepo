import { DOMImplementation, type DocumentFragment } from '@xmldom/xmldom';

import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';
import {
  edgeExportIDProperty,
  edgeSourceProperty,
  edgeTargetProperty,
  entityPrimaryKeyProperty,
  type NcEgo,
  ncSourceUUID,
  ncTargetUUID,
  ncTypeProperty,
  ncUUIDProperty,
  nodeExportIDProperty,
  readOwnProperty,
} from '@codaco/shared-consts';

import type {
  EdgeWithResequencedID,
  NodeWithResequencedID,
  ExportCodebook,
} from '../../input';
import type { ExportOptions } from '../../options';
import type { ColumnCodebook } from '../../utils/columnCodebook';
import { createDataElement, createDocumentFragment } from './helpers';
import type { GraphMLKeyIds } from './keyIds';
import processAttributes from './processAttributes';

/** A node's GraphML label, or undefined for a node that has none. */
export type NodeLabeller = (node: NodeWithResequencedID) => string | undefined;

/**
 * Function that returns a function that generates <data> elements for a given
 * entity. `columns` is derived from `codebook`, and is the object that `keyIds`
 * were made from. Each node is labelled by `labelNode` (see `nodeLabeller`).
 */
export default function getDataElementGenerator(
  codebook: ExportCodebook,
  columns: ColumnCodebook,
  exportOptions: ExportOptions,
  keyIds: GraphMLKeyIds,
  labelNode: NodeLabeller,
) {
  return (
    entities: NodeWithResequencedID[] | EdgeWithResequencedID[] | NcEgo,
  ): DocumentFragment => {
    const fragment = createDocumentFragment();

    // If the entity is an object (not an array) it is an ego
    if (!Array.isArray(entities)) {
      fragment.appendChild(
        generateDataElementsForEntity(
          entities,
          codebook,
          columns,
          exportOptions,
          keyIds,
          labelNode,
        ),
      );
    } else {
      for (const entity of entities) {
        fragment.appendChild(
          generateDataElementsForEntity(
            entity,
            codebook,
            columns,
            exportOptions,
            keyIds,
            labelNode,
          ),
        );
      }
    }

    return fragment;
  };
}

function generateDataElementsForEntity(
  entity: NodeWithResequencedID | EdgeWithResequencedID | NcEgo,
  codebook: ExportCodebook,
  columns: ColumnCodebook,
  exportOptions: ExportOptions,
  keyIds: GraphMLKeyIds,
  labelNode: NodeLabeller,
): DocumentFragment {
  const fragment = createDocumentFragment();
  const dom = new DOMImplementation().createDocument(null, 'root', null);

  // Ego entities do not have a 'type' property
  if (!('type' in entity)) {
    const keyDataElement = createDataElement(
      { key: ncUUIDProperty },
      entity[entityPrimaryKeyProperty],
    );
    fragment.appendChild(keyDataElement);
    const dataElements = processAttributes(
      entity,
      columns,
      exportOptions,
      keyIds,
    );
    fragment.appendChild(dataElements);
    return fragment;
  }

  if (edgeExportIDProperty in entity) {
    const edge = entity;
    const domElement = dom.createElement('edge');
    domElement.setAttribute('id', edge[edgeExportIDProperty].toString());
    domElement.appendChild(
      createDataElement(
        { key: ncUUIDProperty },
        edge[entityPrimaryKeyProperty],
      ),
    );
    const entityTypeName =
      readOwnProperty(codebook.edge, edge.type)?.name ?? edge.type;
    domElement.appendChild(
      createDataElement({ key: ncTypeProperty }, entityTypeName),
    );
    domElement.setAttribute('source', edge[edgeSourceProperty]);
    domElement.setAttribute('target', edge[edgeTargetProperty]);
    // The graph is declared undirected; each edge of a directed type says so.
    if (isDirectedEdgeType(codebook, edge.type)) {
      domElement.setAttribute('directed', 'true');
    }
    domElement.appendChild(
      createDataElement({ key: ncSourceUUID }, edge[ncSourceUUID]),
    );
    domElement.appendChild(
      createDataElement({ key: ncTargetUUID }, edge[ncTargetUUID]),
    );
    const dataElements = processAttributes(
      edge,
      columns,
      exportOptions,
      keyIds,
    );
    domElement.appendChild(dataElements);
    fragment.appendChild(domElement);
    return fragment;
  }

  const node = entity;
  const domElement = dom.createElement('node');
  domElement.setAttribute('id', node[nodeExportIDProperty].toString());
  domElement.appendChild(
    createDataElement({ key: ncUUIDProperty }, node[entityPrimaryKeyProperty]),
  );
  const entityTypeName =
    readOwnProperty(codebook.node, node.type)?.name ?? node.type;
  domElement.appendChild(
    createDataElement({ key: ncTypeProperty }, entityTypeName),
  );

  // A node whose Label comes out blank has no label.
  const label = labelNode(node);
  if (label !== undefined) {
    domElement.appendChild(createDataElement({ key: 'label' }, label));
  }

  const dataElements = processAttributes(node, columns, exportOptions, keyIds);
  domElement.appendChild(dataElements);
  fragment.appendChild(domElement);
  return fragment;
}
