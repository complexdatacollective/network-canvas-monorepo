'use client';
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
import { getNetworkNodes } from '../../selectors/session';
import { getEntityAttributes } from '../../utils/networkEntities';
import { requireSingleStageNodeType } from '../../utils/stageNodeType';
import type { OutcomeOf } from '../Anonymisation/decryptionScope';
import { useNodeLabeller } from '../Anonymisation/useNodeLabel';
import type { DataCardDetail } from './DataCard';
import type { NameGeneratorRosterProps } from './helpers';

/**
 * What a card shows beneath its label: each attribute that the stage's card
 * options name, with the label the stage gives it. The card options name
 * attributes that the column mapping stores, so each is read by its id.
 */
const cardDetails =
  (props: {
    visibleSupplementaryFields: ReturnType<
      typeof getStageCardOptions
    >['additionalProperties'];
    resolveText: (value: LocalizedString) => string;
  }) =>
  (node: NcNode): DataCardDetail[] | undefined => {
    const { visibleSupplementaryFields, resolveText } = props;
    const attrs = getEntityAttributes(node);

    return visibleSupplementaryFields?.map((field) => ({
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
    data: ReturnType<ReturnType<typeof cardDetails>>; // used for card display only
  };
};

const NO_OUTCOMES: OutcomeOf = () => undefined;

// Returns all nodes associated with external data
const useItems = (props: NameGeneratorRosterProps) => {
  const resolve = useResolveLocalizedString();
  const nodeType = requireSingleStageNodeType(props.stage);
  const stageSubject = useMemo(
    () => ({ entity: 'node' as const, type: nodeType }),
    [nodeType],
  );
  const { externalData, status } = useExternalData(
    props.stage.dataSource,
    stageSubject,
    props.stage.columnMapping,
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
        data: cardDetails({
          visibleSupplementaryFields: cardOptions.additionalProperties,
          resolveText: (value) => resolve(value).text,
        })(item),
      },
    }));
  }, [externalData, getNodeLabel, cardOptions.additionalProperties, resolve]);

  return { status, items, excludeItems };
};

export default useItems;
