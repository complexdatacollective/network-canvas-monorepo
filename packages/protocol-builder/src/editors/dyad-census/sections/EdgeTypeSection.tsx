import { createMessageError } from '@codaco/app-i18n/messages';
import Field from '@codaco/fresco-ui/form/Field/Field';
import Section from '@codaco/fresco-ui/Section';
import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import EntityTypePickerField from '../../../fields/EntityTypePickerField.tsx';
import type { AttributeSubject } from '../../../protocol-context.ts';
import { useEdgeTypeConnectionsReason } from '../../../sections/useEdgeTypeConnectionsReason.ts';
import type { EntityTypeNames } from '../../one-to-many-dyad-census/sections/useEntityTypeNames.ts';
import { censusMessages } from './censusMessages.ts';

export const CREATE_EDGE_FIELD = 'createEdge';

const NO_NODE_TYPES: readonly string[] = [];

/**
 * The connection type a census prompt creates, as a codebook subject.
 *
 * The prompt's OWN type rather than the stage's subject: a census pairs up
 * nodes and records an EDGE between them, chosen inside each prompt. So the
 * row holds a bare type id and the entity it belongs to is this family's
 * knowledge. `undefined` until one is chosen, which a brand-new prompt is.
 */
export const edgeSubjectOf = (typeId: unknown): AttributeSubject | undefined =>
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
   * The node types of the prompt. An edge type whose allowed connections
   * permit no pair of them cannot be chosen.
   */
  nodeTypes?: readonly string[];
}>;

/**
 * The connection an answer to this prompt creates.
 *
 * The types come from the editor's own protocol context, so one a collaborator
 * adds or deletes while the dialog is open appears or disappears here — and a
 * researcher whose protocol has no connection type yet makes one from inside
 * the picker, which is where they went looking for it.
 *
 * An edge type that cannot connect any two of the prompt's `nodeTypes` is
 * shown but cannot be chosen. With no node types ticked, every edge type can.
 */
export default function EdgeTypeSection({
  title,
  description,
  label,
  hint,
  requiredMessage,
  nodeTypes,
}: EdgeTypeSectionProps) {
  const unavailableReason = useEdgeTypeConnectionsReason(
    nodeTypes ?? NO_NODE_TYPES,
    'prompt',
  );

  const control = (
    <Field<typeof EntityTypePickerField>
      name={CREATE_EDGE_FIELD}
      component={EntityTypePickerField}
      entityType="edge"
      label={label}
      {...(hint === undefined ? {} : { hint })}
      {...(nodeTypes === undefined ? {} : { unavailableReason })}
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
