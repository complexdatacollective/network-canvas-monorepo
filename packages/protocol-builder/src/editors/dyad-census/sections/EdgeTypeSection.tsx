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
import { useProtocolContext } from '../../../state/protocolContext.ts';
import type { EntityTypeNames } from '../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';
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
 * The save-time refusal for a Dyad Census or Tie-Strength Census prompt whose
 * edge type cannot connect any two of the prompt's node types, so that the
 * participant would not be asked about any pair of nodes. The node type
 * checkboxes do not let the researcher tick only such types, but a prompt can
 * still name them: the edge type can be changed after the node types are
 * ticked, a stored prompt may already name them, and the allowed connections
 * can change while the dialog is open.
 *
 * `undefined` for a prompt naming no edge type or no node types, or an edge
 * type that the codebook does not have: those are the required rules' and
 * `missingEdgeTypeIssue`'s.
 */
export const unusableEdgeTypeIssue = (
  codebook: EdgeRulesCodebook,
  typeId: unknown,
  nodeTypes: readonly string[],
  names: EntityTypeNames,
): string | undefined => {
  if (
    typeof typeId !== 'string' ||
    codebook.edge === undefined ||
    !Object.hasOwn(codebook.edge, typeId) ||
    nodeTypes.length === 0 ||
    edgeTypeAllowsAnyPair(codebook, typeId, nodeTypes)
  ) {
    return undefined;
  }
  const [onlyType] = nodeTypes;
  return createMessageError(censusMessages.edgeTypeUnusable, {
    count: nodeTypes.length,
    edgeType: names.edgeType(typeId),
    nodeType: onlyType === undefined ? '' : names.nodeType(onlyType),
  });
};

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
   * its allowed connections permit.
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
 * Every edge type is offered. The pairs that a type can connect are judged
 * against the node types of the prompt, which the researcher can still change.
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
  const describeType = useMemo(() => {
    if (!describeConnections) return undefined;
    const nodeTypeName = (type: string) =>
      codebookLabel(
        protocolCodebook.node !== undefined &&
          Object.hasOwn(protocolCodebook.node, type)
          ? protocolCodebook.node[type]?.name
          : undefined,
        type,
      );
    return (edgeType: string, codebook: EdgeRulesCodebook) => {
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
  }, [describeConnections, intl, protocolCodebook]);

  const control = (
    <Field<typeof EntityTypePickerField>
      name={CREATE_EDGE_FIELD}
      component={EntityTypePickerField}
      entityType="edge"
      label={label}
      {...(hint === undefined ? {} : { hint })}
      {...(describeType === undefined ? {} : { describeType })}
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
