'use client';
import { invariant } from 'es-toolkit';
import { useCallback, useMemo } from 'react';

import type { LocalizedString } from '@codaco/protocol-validation';
import {
  type EntityPrimaryKey,
  entityPrimaryKeyProperty,
  type NcEntity,
  type NcNode,
} from '@codaco/shared-consts';

import useExternalData from '../../hooks/useExternalData';
import { useStageSelector } from '../../hooks/useStageSelector';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { getStageCardOptions } from '../../selectors/name-generator';
import {
  getNetworkNodes,
  getNodeTypeDefinition,
} from '../../selectors/session';
import getParentKeyByNameValue from '../../utils/getParentKeyByNameValue';
import { getEntityAttributes } from '../../utils/networkEntities';
import type { OutcomeOf } from '../Anonymisation/decryptionScope';
import { useNodeLabeller } from '../Anonymisation/useNodeLabel';
import type { DataCardDetail } from './DataCard';
import type { NameGeneratorRosterProps } from './helpers';

/**
 * Format details needed for list cards
 */
const detailsWithVariableUUIDs =
  (props: {
    nodeTypeDefinition: ReturnType<typeof getNodeTypeDefinition>;
    visibleSupplementaryFields: ReturnType<
      typeof getStageCardOptions
    >['additionalProperties'];
    resolveText: (value: LocalizedString) => string;
  }) =>
  (node: NcNode): DataCardDetail[] | undefined => {
    const { nodeTypeDefinition, visibleSupplementaryFields, resolveText } =
      props;

    invariant(
      nodeTypeDefinition,
      'Node type definition is required to format details',
    );

    const nodeTypeVariables = nodeTypeDefinition.variables;
    const attrs = getEntityAttributes(node);
    const withUUIDReplacement = visibleSupplementaryFields?.map((field) => ({
      ...field,
      variable:
        getParentKeyByNameValue(nodeTypeVariables, field.variable) ??
        field.variable,
    }));

    return withUUIDReplacement?.map((field) => ({
      id: field.id,
      label: resolveText(field.label),
      value: Object.hasOwn(attrs, field.variable)
        ? attrs[field.variable]
        : undefined,
    }));
  };

export type UseItemElement = {
  id: NcEntity[EntityPrimaryKey];
  data: NcNode;
  props: {
    label: string;
    data: ReturnType<ReturnType<typeof detailsWithVariableUUIDs>>; // used for card display only
  };
};

const NO_OUTCOMES: OutcomeOf = () => undefined;

// Returns all nodes associated with external data
const useItems = (props: NameGeneratorRosterProps) => {
  const resolve = useResolveLocalizedString();
  const nodeTypeDefinition = useStageSelector(getNodeTypeDefinition);
  const { externalData, status } = useExternalData(
    props.stage.dataSource,
    props.stage.subject,
  );
  const networkNodes = useStageSelector(getNetworkNodes);
  const cardOptions = useStageSelector(getStageCardOptions);

  const excludeItems = networkNodes.map(
    (item) => item[entityPrimaryKeyProperty],
  );

  // A card is labelled by its type's Label, as the node will be once it is
  // added. An item not added yet is numbered by its place in the roster
  // list. A data file is never encrypted, so no answer here is decrypted.
  const labelNode = useNodeLabeller(NO_OUTCOMES);
  const getNodeLabel = useCallback(
    (node: NcNode, position: number) =>
      labelNode(node, { nodeNumber: position }),
    [labelNode],
  );

  const items = useMemo(() => {
    if (!externalData) {
      return [] as UseItemElement[];
    }

    return externalData.map((item, index) => ({
      id: item[entityPrimaryKeyProperty],
      data: item,
      props: {
        label: getNodeLabel(item, index + 1),
        data: detailsWithVariableUUIDs({
          nodeTypeDefinition,
          visibleSupplementaryFields: cardOptions.additionalProperties,
          resolveText: (value) => resolve(value).text,
        })(item),
      },
    }));
  }, [
    externalData,
    getNodeLabel,
    nodeTypeDefinition,
    cardOptions.additionalProperties,
    resolve,
  ]);

  return { status, items, excludeItems };
};

export default useItems;
