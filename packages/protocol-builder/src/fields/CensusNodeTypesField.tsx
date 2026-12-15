import { useCallback } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';

import {
  censusNodeTypeUnavailability,
  NODE_TYPES_FIELD,
  nodeTypesOf,
  useCodebookNodeTypes,
} from '../editors/dyad-census/sections/censusNodeTypes.ts';
import type { EntityTypeNames } from '../editors/one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import type { RowValues } from '../form/rowDialog.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';
import { NodeTypeListPickerField } from './EntityTypePickerField.tsx';

const messages = defineMessages({
  label: {
    id: 'protocolBuilder.censusPrompts.nodeTypesLabel',
    defaultMessage: 'Node types',
    description:
      'Label of the list of node types that the researcher ticks in the prompt dialog of a Dyad Census or a Tie-Strength Census. The participant is asked about pairs of nodes of the ticked types.',
  },
  hint: {
    id: 'protocolBuilder.censusPrompts.nodeTypesHint',
    defaultMessage:
      'The participant is asked about each pair of nodes of the types that you choose.',
    description:
      'Guidance under the label of the list of node types in the prompt dialog of a Dyad Census or a Tie-Strength Census.',
  },
  required: {
    id: 'protocolBuilder.censusPrompts.nodeTypesRequired',
    defaultMessage: 'Choose at least one node type.',
    description:
      'Error under the list of node types in the prompt dialog of a Dyad Census or a Tie-Strength Census when none is ticked.',
  },
  cannotConnectAny: {
    id: 'protocolBuilder.censusPrompts.nodeTypeCannotConnectAny',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections to or from this node type.',
    description:
      'Shown in the popup over a node type that cannot be ticked in the prompt dialog of a Dyad Census or a Tie-Strength Census, because the allowed connections of the chosen edge type never include it. edgeType is the name of the edge type.',
  },
  cannotConnectChosen: {
    id: 'protocolBuilder.censusPrompts.nodeTypeCannotConnectChosen',
    defaultMessage:
      'The “{edgeType}” edge type does not allow connections between two nodes of this type, or between this type and any of the selected node types.',
    description:
      'Shown in the popup over a node type that cannot be ticked in the prompt dialog of a Dyad Census or a Tie-Strength Census, because the chosen edge type cannot connect two nodes of this type, or a node of this type and a node of any of the ticked types. edgeType is the name of the edge type.',
  },
});

const NODE_TYPES_REQUIRED = createMessageError(messages.required);

/**
 * The node types that a Dyad Census or Tie-Strength Census prompt asks
 * about, ticked from the codebook. Once an edge type is chosen, a type that
 * it cannot connect to any type, or to itself or any of the ticked types, is
 * shown faded and cannot be ticked, with the reason in the popup over it.
 */
export default function CensusNodeTypesField({
  item,
  edgeType,
  chosen,
  names,
}: Readonly<{
  /** The prompt as the dialog opened on it, for the field's initial value. */
  item: RowValues;
  /** The prompt's edge type, while the codebook has it. */
  edgeType: string | undefined;
  /** The node types ticked now. */
  chosen: readonly string[];
  names: EntityTypeNames;
}>) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const codebookTypes = useCodebookNodeTypes();

  const unavailableReason = useCallback(
    (type: string) => {
      if (edgeType === undefined) return undefined;
      const why = censusNodeTypeUnavailability(
        codebook,
        edgeType,
        type,
        chosen,
        codebookTypes,
      );
      if (why === undefined) return undefined;
      return intl.formatMessage(
        why === 'any'
          ? messages.cannotConnectAny
          : messages.cannotConnectChosen,
        { edgeType: names.edgeType(edgeType) },
      );
    },
    [chosen, codebook, codebookTypes, edgeType, intl, names],
  );

  return (
    <Field<typeof NodeTypeListPickerField>
      name={NODE_TYPES_FIELD}
      label={intl.formatMessage(messages.label)}
      hint={intl.formatMessage(messages.hint)}
      component={NodeTypeListPickerField}
      unavailableReason={unavailableReason}
      initialValue={nodeTypesOf(item[NODE_TYPES_FIELD])}
      required={NODE_TYPES_REQUIRED}
    />
  );
}
