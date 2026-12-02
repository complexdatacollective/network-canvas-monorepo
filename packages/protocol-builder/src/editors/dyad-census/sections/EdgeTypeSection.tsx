import { useMemo } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import Section from '@codaco/fresco-ui/Section';
import {
  edgeTypeAllowsAnyPair,
  getEndpointRules,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import EntityTypePickerField from '../../../fields/EntityTypePickerField.tsx';
import type { CodebookSubject } from '../../../protocol-context.ts';
import { codebookLabel } from '../../../rules/ruleCodebook.ts';
import { useStageNodeTypes } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { censusMessages } from './censusMessages.ts';

/**
 * What the picker says about each edge type when a census asks it to describe
 * their connections (`describeConnections`).
 */
const messages = defineMessages({
  directedAnyPair: {
    id: 'protocolBuilder.censusPrompts.edgeTypeDirectedAnyPair',
    defaultMessage: 'Directed · connects any two node types',
    description:
      'Shown under an edge type in the edge type picker of a census prompt dialog, read by the researcher designing the stage. The edge type is directed, which means that each edge goes from a source node to a target node, and its allowed connections permit any pair of node types. The dot separates the two facts.',
  },
  undirectedAnyPair: {
    id: 'protocolBuilder.censusPrompts.edgeTypeUndirectedAnyPair',
    defaultMessage: 'Undirected · connects any two node types',
    description:
      'Shown under an edge type in the edge type picker of a census prompt dialog, read by the researcher designing the stage. The edge type is undirected, which means that its edges have no direction, and its allowed connections permit any pair of node types. The dot separates the two facts.',
  },
  directedPairs: {
    id: 'protocolBuilder.censusPrompts.edgeTypeDirectedPairs',
    defaultMessage: 'Directed · {pairs}',
    description:
      'Shown under an edge type in the edge type picker of a census prompt dialog, read by the researcher designing the stage. The edge type is directed. pairs is the list of the pairs of node types that its allowed connections permit, each written as “person → family member”. The dot separates the two facts.',
  },
  undirectedPairs: {
    id: 'protocolBuilder.censusPrompts.edgeTypeUndirectedPairs',
    defaultMessage: 'Undirected · {pairs}',
    description:
      'Shown under an edge type in the edge type picker of a census prompt dialog, read by the researcher designing the stage. The edge type is undirected. pairs is the list of the pairs of node types that its allowed connections permit, each written as “person ↔ family member”. The dot separates the two facts.',
  },
  directedPair: {
    id: 'protocolBuilder.censusPrompts.edgeTypeDirectedPair',
    defaultMessage: '{source} → {target}',
    description:
      'One pair of node types that a directed edge type allows, in the list under the edge type in a census prompt dialog: an edge can go from a node of type source to a node of type target. Point the arrow in the reading direction of the language.',
  },
  undirectedPair: {
    id: 'protocolBuilder.censusPrompts.edgeTypeUndirectedPair',
    defaultMessage: '{first} ↔ {second}',
    description:
      'One pair of node types that an undirected edge type allows, in the list under the edge type in a census prompt dialog: an edge can connect a node of type first and a node of type second.',
  },
  unusableTitle: {
    id: 'protocolBuilder.censusPrompts.edgeTypeUnusableTitle',
    defaultMessage: 'Cannot be used on this stage',
    description:
      'Heading over the edge types that a census prompt cannot use, because their allowed connections do not permit any pair of the node types that the stage shows. They are shown under the edge types that can be chosen, and cannot be chosen themselves.',
  },
  unusableOneType: {
    id: 'protocolBuilder.censusPrompts.edgeTypeUnusableOneType',
    defaultMessage:
      'Its allowed connections do not include an edge between two nodes of type {nodeType}.',
    description:
      'Why an edge type cannot be used on a census stage that shows one node type. nodeType is the name of that node type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  unusableSeveralTypes: {
    id: 'protocolBuilder.censusPrompts.edgeTypeUnusableSeveralTypes',
    defaultMessage:
      'Its allowed connections do not include an edge between any two of the node types on this stage, which are {nodeTypes}.',
    description:
      'Why an edge type cannot be used on a census stage that shows several node types. nodeTypes is the list of their names. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  editConnections: {
    id: 'protocolBuilder.censusPrompts.edgeTypeEditConnections',
    defaultMessage: 'Edit allowed connections',
    description:
      'Button beside an edge type that a census stage cannot use. It opens the edge type editor, where the researcher can change the allowed connections. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  editConnectionsName: {
    id: 'protocolBuilder.censusPrompts.edgeTypeEditConnectionsName',
    defaultMessage: 'Edit allowed connections of {edgeType}',
    description:
      'Accessible name of the button beside an edge type that a census stage cannot use, read by screen readers. edgeType is the name of the edge type. It must begin with the same words as the visible button, “Edit allowed connections”.',
  },
});

export const CREATE_EDGE_FIELD = 'createEdge';

/**
 * The connection type a census prompt creates, as a codebook subject.
 *
 * The prompt's OWN type rather than the stage's subject: a census pairs up
 * nodes and records an EDGE between them, chosen inside each prompt. So the
 * row holds a bare type id and the entity it belongs to is this family's
 * knowledge. `undefined` until one is chosen, which a brand-new prompt is.
 */
export const edgeSubjectOf = (typeId: unknown): CodebookSubject | undefined =>
  typeof typeId === 'string' && typeId !== ''
    ? { entity: 'edge', type: typeId }
    : undefined;

/**
 * The save-time refusal for a connection type the codebook has lost.
 *
 * The picker keeps a deleted type on offer, labelled for what it is, so that
 * the reference the researcher has to repair is visible rather than blanked
 * and written back — which means nothing before a save can refuse it, and the
 * protocol schema would otherwise refuse the whole stage in its own words
 * about a codebook the researcher is no longer looking at.
 *
 * `undefined` for a prompt naming no connection at all: that is the required
 * rule's to refuse, and says nothing about the codebook.
 */
export const missingEdgeTypeIssue = (
  codebookEdges: Readonly<Record<string, unknown>>,
  typeId: unknown,
): string | undefined =>
  typeof typeId === 'string' &&
  typeId !== '' &&
  codebookEdges[typeId] === undefined
    ? createMessageError(censusMessages.edgeGoneRefusal)
    : undefined;

/**
 * The save-time refusal for a census prompt whose edge type cannot connect any
 * pair of the stage's node types, so that the participant would not be asked
 * about any pair of nodes. The picker does not offer such a type, but a prompt
 * can still name one: a type created from the picker is selected whatever its
 * allowed connections, a stored prompt may already name one, and the allowed
 * connections can change while the dialog is open.
 *
 * `undefined` for a prompt naming no edge type, or one that the codebook does
 * not have: those are the required rule's and `missingEdgeTypeIssue`'s.
 */
export const unusableEdgeTypeIssue = (
  codebook: EdgeRulesCodebook,
  typeId: unknown,
  stageNodeTypes: readonly string[],
  edgeTypeName: (typeId: string) => string,
): string | undefined =>
  typeof typeId === 'string' &&
  codebook.edge !== undefined &&
  Object.hasOwn(codebook.edge, typeId) &&
  stageNodeTypes.length > 0 &&
  !edgeTypeAllowsAnyPair(codebook, typeId, stageNodeTypes)
    ? createMessageError(censusMessages.edgeTypeUnusable, {
        edgeType: edgeTypeName(typeId),
      })
    : undefined;

export type EdgeTypeSectionProps = Readonly<{
  /**
   * The group this control makes on its own, where the family gives it one.
   *
   * Absent for the two censuses that keep the connection type inside the
   * prompt group, which is where Architect keeps it: the control then renders
   * bare, as one more field of the group around it.
   */
  title?: string;
  /** What answering records between the people the prompt asked about. */
  description?: string;
  /** What this family calls the control. */
  label: string;
  hint?: string;
  /** Shown when the prompt is saved without a connection type. */
  requiredMessage: string;
  /**
   * Says under each edge type whether it is directed and which node types
   * its allowed connections permit, and lists the types that cannot be used
   * on the stage under the others, with the reason and a way to edit them.
   * Without it, a type that cannot be used is not shown.
   */
  describeConnections?: boolean;
}>;

/**
 * The connection an answer to this prompt creates.
 *
 * The types come from the editor's own protocol context, so one a collaborator
 * adds or deletes while the dialog is open appears or disappears here — and a
 * researcher whose protocol has no connection type yet makes one from inside
 * the picker, which is where they went looking for it.
 *
 * A type whose endpoint rules allow no pair of the stage's node types could
 * never be asked about here, so it is not offered.
 */
export default function EdgeTypeSection({
  title,
  description,
  label,
  hint,
  requiredMessage,
  describeConnections = false,
}: EdgeTypeSectionProps) {
  const intl = useAppIntl();
  const { codebook: protocolCodebook } = useProtocolContext();
  const nodeTypes = useStageNodeTypes();
  const offerType = useMemo(
    () =>
      nodeTypes.length === 0
        ? undefined
        : (edgeType: string, codebook: EdgeRulesCodebook) =>
            edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes),
    [nodeTypes],
  );

  const connectionWords = useMemo(() => {
    if (!describeConnections) return undefined;
    const nodeTypeName = (type: string) =>
      codebookLabel(
        protocolCodebook.node !== undefined &&
          Object.hasOwn(protocolCodebook.node, type)
          ? protocolCodebook.node[type]?.name
          : undefined,
        type,
      );
    const describeType = (edgeType: string, codebook: EdgeRulesCodebook) => {
      const directed = isDirectedEdgeType(codebook, edgeType);
      const rules = getEndpointRules(codebook, edgeType);
      if (rules === undefined) {
        return intl.formatMessage(
          directed ? messages.directedAnyPair : messages.undirectedAnyPair,
        );
      }
      const pairs = intl.formatList(
        rules.map(({ sourceType, targetType }) =>
          directed
            ? intl.formatMessage(messages.directedPair, {
                source: nodeTypeName(sourceType),
                target: nodeTypeName(targetType),
              })
            : intl.formatMessage(messages.undirectedPair, {
                first: nodeTypeName(sourceType),
                second: nodeTypeName(targetType),
              }),
        ),
        { type: 'unit' },
      );
      return intl.formatMessage(
        directed ? messages.directedPairs : messages.undirectedPairs,
        { pairs },
      );
    };
    return {
      describeType,
      unofferedTypes: {
        title: intl.formatMessage(messages.unusableTitle),
        reason: () =>
          nodeTypes.length === 1
            ? intl.formatMessage(messages.unusableOneType, {
                nodeType: nodeTypeName(nodeTypes[0] ?? ''),
              })
            : intl.formatMessage(messages.unusableSeveralTypes, {
                nodeTypes: intl.formatList(nodeTypes.map(nodeTypeName)),
              }),
        editLabel: intl.formatMessage(messages.editConnections),
        editName: (typeLabel: string) =>
          intl.formatMessage(messages.editConnectionsName, {
            edgeType: typeLabel,
          }),
      },
    };
  }, [describeConnections, intl, nodeTypes, protocolCodebook]);

  const control = (
    <Field<typeof EntityTypePickerField>
      name={CREATE_EDGE_FIELD}
      component={EntityTypePickerField}
      entityType="edge"
      label={label}
      {...(hint === undefined ? {} : { hint })}
      {...(offerType === undefined ? {} : { offerType })}
      {...(connectionWords === undefined
        ? {}
        : {
            describeType: connectionWords.describeType,
            unofferedTypes: connectionWords.unofferedTypes,
          })}
      required={requiredMessage}
    />
  );

  return title === undefined ? (
    control
  ) : (
    <Section title={title} description={description}>
      {control}
    </Section>
  );
}
