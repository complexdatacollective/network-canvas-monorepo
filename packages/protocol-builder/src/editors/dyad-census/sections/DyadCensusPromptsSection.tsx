import { useCallback } from 'react';

import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import Section from '@codaco/fresco-ui/Section';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';

import CensusNodeTypesField from '../../../fields/CensusNodeTypesField.tsx';
import {
  PromptTextField,
  PromptTextPreview,
} from '../../../fields/PromptTextField.tsx';
import type {
  RowEditorProps,
  RowPreviewProps,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useEntityTypeNames } from '../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import { censusMessages } from './censusMessages.ts';
import {
  NODE_TYPES_FIELD,
  nodeTypesOf,
  useNewPromptNodeTypes,
} from './censusNodeTypes.ts';
import {
  asksAnyPair,
  type CensusSummaryKind,
  censusSummaryKind,
} from './drawnCensusPairs.ts';
import { DyadCensusPairs, DyadCensusPairsLine } from './DyadCensusPairs.tsx';
import EdgeTypeSection, {
  CREATE_EDGE_FIELD,
  missingEdgeTypeIssue,
  unusableEdgeTypeIssue,
} from './EdgeTypeSection.tsx';
import { knownEdgeType, useCensusPairs } from './useCensusPairs.ts';

/** What only a Dyad Census says; the words it shares are in `censusMessages`. */
const messages = defineMessages({
  placeholder: {
    id: 'protocolBuilder.censusPrompts.dyadPlaceholder',
    defaultMessage: 'Enter text for the prompt here...',
    description:
      'Placeholder shown in the empty box where a researcher writes a Dyad Census prompt. The trailing dots are an ellipsis written as three full stops.',
  },
  connectionTitle: {
    id: 'protocolBuilder.censusPrompts.dyadConnectionTitle',
    defaultMessage: 'Edges created by this prompt',
    description:
      'Heading of the group in the Dyad Census prompt dialog where the researcher chooses the edge type that the prompt creates and the node types that it asks about, and sees which pairs of nodes the participant is asked about.',
  },
  connectionDescription: {
    id: 'protocolBuilder.censusPrompts.dyadConnectionDescription',
    defaultMessage:
      'Choose the edge type that is created when the participant answers yes, and the types of the nodes that the participant is asked about. Together they decide which pairs of nodes the participant is asked about.',
    description:
      'Description of the group in the Dyad Census prompt dialog where the researcher chooses the edge type that the prompt creates and the node types that it asks about.',
  },
  summaryOnce: {
    id: 'protocolBuilder.censusPrompts.dyadSummaryOnce',
    defaultMessage:
      'The participant is shown two nodes at a time and answers yes or no. Each pair of nodes is shown once. A yes creates an edge of type {edgeType} between the two nodes.',
    description:
      'Guidance under the box where a researcher writes a Dyad Census prompt, when the edge type is undirected and can connect every pair of the prompt’s node types. edgeType is the name of the edge type.',
  },
  summaryOnceIfAllowed: {
    id: 'protocolBuilder.censusPrompts.dyadSummaryOnceIfAllowed',
    defaultMessage:
      'The participant is shown two nodes at a time and answers yes or no. A pair of nodes is shown once if the allowed connections of {edgeType} include its two node types, as shown under “Pairs that the participant is asked about”. A yes creates an edge of type {edgeType} between the two nodes.',
    description:
      'Guidance under the box where a researcher writes a Dyad Census prompt, when the edge type is undirected and its allowed connections include only some pairs of the prompt’s node types. edgeType is the name of the edge type. Allowed connections is the name of a section in the edge type editor, and must match its translation. The quoted words are the heading of the diagram of pairs in the same dialog, and must match its translation.',
  },
  summaryBothDirections: {
    id: 'protocolBuilder.censusPrompts.dyadSummaryBothDirections',
    defaultMessage:
      'The participant is shown two nodes at a time, with an arrow from the first node to the second node, and answers yes or no. Each pair of nodes is shown twice, once in each direction, and the two questions come one after the other. A yes creates an edge of type {edgeType} from the first node to the second node.',
    description:
      'Guidance under the box where a researcher writes a Dyad Census prompt, when the edge type is directed and can connect every pair of the prompt’s node types in both directions. edgeType is the name of the edge type.',
  },
  summaryAllowedDirections: {
    id: 'protocolBuilder.censusPrompts.dyadSummaryAllowedDirections',
    defaultMessage:
      'The participant is shown two nodes at a time, with an arrow from the first node to the second node, and answers yes or no. A pair of nodes is shown once for each direction that the allowed connections of {edgeType} include, as shown under “Pairs that the participant is asked about”. When both directions are included, the two questions come one after the other. A yes creates an edge of type {edgeType} from the first node to the second node.',
    description:
      'Guidance under the box where a researcher writes a Dyad Census prompt, when the edge type is directed and its allowed connections include only some pairs of the prompt’s node types, or only one direction of a pair. edgeType is the name of the edge type. Allowed connections is the name of a section in the edge type editor, and must match its translation. The quoted words are the heading of the diagram of pairs in the same dialog, and must match its translation.',
  },
  questionGuidance: {
    id: 'protocolBuilder.censusPrompts.dyadQuestionGuidance',
    defaultMessage:
      'Write a question about the two nodes that can be answered with yes or no. To show the labels of the two nodes in the question, insert “First node: label” and “Second node: label” with the syringe button in the toolbar.',
    description:
      'Guidance under the box where a researcher writes a Dyad Census prompt whose edge type is undirected, or before an edge type is chosen. The two quoted names are entries in the menu that the toolbar’s syringe button opens (its tooltip is “Inject piped text from interview metadata or a network attribute”), and must match those entries’ own translations.',
  },
  directedQuestionGuidance: {
    id: 'protocolBuilder.censusPrompts.dyadDirectedQuestionGuidance',
    defaultMessage:
      'Write a question about an edge from the first node to the second node that can be answered with yes or no. To show the labels of the two nodes in the question, insert “First node: label” and “Second node: label” with the syringe button in the toolbar.',
    description:
      'Guidance under the box where a researcher writes a Dyad Census prompt whose edge type is directed. The two quoted names are entries in the menu that the toolbar’s syringe button opens (its tooltip is “Inject piped text from interview metadata or a network attribute”), and must match those entries’ own translations.',
  },
});

const SUMMARIES: Record<CensusSummaryKind, MessageDescriptor> = {
  once: messages.summaryOnce,
  onceIfAllowed: messages.summaryOnceIfAllowed,
  bothDirections: messages.summaryBothDirections,
  allowedDirections: messages.summaryAllowedDirections,
};

/**
 * One Dyad Census question, in the order that a researcher decides it: the
 * edge type that a yes creates and the node types that are asked about, which
 * together decide the pairs of nodes that are asked about and in which
 * directions, then the question itself.
 */
function DyadCensusPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const names = useEntityTypeNames();
  const values = useFormValue([CREATE_EDGE_FIELD, NODE_TYPES_FIELD]);
  // Until the fields register, the form has no values, so the first render
  // reads the prompt being edited.
  const edgeType = knownEdgeType(
    codebook,
    values.createEdge ?? item[CREATE_EDGE_FIELD],
  );
  const nodeTypes = nodeTypesOf(values.nodeTypes ?? item[NODE_TYPES_FIELD]);
  const pairs = useCensusPairs(edgeType, nodeTypes);
  const directed =
    edgeType !== undefined && isDirectedEdgeType(codebook, edgeType);

  const summary =
    edgeType !== undefined && pairs !== undefined && asksAnyPair(pairs)
      ? intl.formatMessage(SUMMARIES[censusSummaryKind(directed, pairs)], {
          edgeType: names.edgeType(edgeType),
        })
      : undefined;
  const guidance = intl.formatMessage(
    directed ? messages.directedQuestionGuidance : messages.questionGuidance,
  );

  return (
    <>
      <Section
        title={intl.formatMessage(messages.connectionTitle)}
        description={intl.formatMessage(messages.connectionDescription)}
      >
        <EdgeTypeSection
          label={intl.formatMessage(censusMessages.edgeLabel)}
          requiredMessage={intl.formatMessage(
            censusMessages.affirmativeRequired,
          )}
          nodeTypes={nodeTypes}
        />
        <CensusNodeTypesField
          item={item}
          edgeType={edgeType}
          chosen={nodeTypes}
          names={names}
        />
        {edgeType !== undefined && pairs !== undefined && (
          <DyadCensusPairs
            pairs={pairs}
            nodeTypes={nodeTypes}
            edgeType={edgeType}
            names={names}
          />
        )}
      </Section>
      <PromptTextField
        item={item}
        hint={summary === undefined ? guidance : `${summary} ${guidance}`}
        placeholder={intl.formatMessage(messages.placeholder)}
        title={intl.formatMessage(censusMessages.promptTextTitle)}
        description={intl.formatMessage(censusMessages.promptTextDescription)}
      />
    </>
  );
}

/**
 * How a prompt reads in the list of prompts: its question, and the pairs of
 * node types that it asks about, joined by its edge type.
 */
function DyadCensusPromptPreview({ item }: RowPreviewProps) {
  const { codebook } = useProtocolContext();
  const names = useEntityTypeNames();
  const edgeType = knownEdgeType(codebook, item[CREATE_EDGE_FIELD]);
  const pairs = useCensusPairs(edgeType, nodeTypesOf(item[NODE_TYPES_FIELD]));
  return (
    <>
      <PromptTextPreview item={item} />
      {edgeType !== undefined && pairs !== undefined && (
        <DyadCensusPairsLine pairs={pairs} edgeType={edgeType} names={names} />
      )}
    </>
  );
}

const PROMPT_NODE_TYPE_KEYS = [NODE_TYPES_FIELD];

/**
 * The questions a Dyad Census asks: each pair of nodes of the prompt's node
 * types that the prompt's edge type can connect is shown in turn, and the
 * participant answers yes or no about an edge between them.
 */
export default function DyadCensusPromptsSection() {
  const { codebook } = useProtocolContext();
  const names = useEntityTypeNames();
  const newPrompt = useNewPromptNodeTypes(PROMPT_NODE_TYPE_KEYS);

  /**
   * Refuses a prompt whose edge type is no longer in the codebook, and one
   * whose edge type cannot connect any two of its node types, which would ask
   * the participant nothing.
   */
  const beforeSave = useCallback(
    (row: RowValues): RowSaveOutcome => {
      const issue =
        missingEdgeTypeIssue(codebook.edge ?? {}, row[CREATE_EDGE_FIELD]) ??
        unusableEdgeTypeIssue(
          codebook,
          row[CREATE_EDGE_FIELD],
          nodeTypesOf(row[NODE_TYPES_FIELD]),
          names,
        );
      return issue === undefined
        ? { row }
        : { refused: { fieldErrors: { [CREATE_EDGE_FIELD]: [issue] } } };
    },
    [codebook, names],
  );

  return (
    <PromptsSection
      PromptEditor={DyadCensusPromptEditor}
      PromptPreview={DyadCensusPromptPreview}
      beforeSave={beforeSave}
      itemTemplate={newPrompt}
      requiresSubject={false}
    />
  );
}
