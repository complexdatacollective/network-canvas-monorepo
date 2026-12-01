import { useMemo } from 'react';

import { createMessageError } from '@codaco/app-i18n/messages';
import Field from '@codaco/fresco-ui/form/Field/Field';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import Section from '@codaco/fresco-ui/Section';
import { edgeTypeAllowsAnyPair } from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';
import EntityTypePickerField from '../../../fields/EntityTypePickerField.tsx';
import type { CodebookSubject } from '../../../protocol-context.ts';
import { useStageNodeTypes } from '../../../sections/useStageSubject.ts';
import { censusMessages } from './censusMessages.ts';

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
   * Why the chosen connection type does not suit the stage, or `undefined`
   * while it does. With it, every connection type is offered and one that
   * does not suit the stage is reported as the field's error; without it, a
   * type that could never be asked about here is not offered at all.
   *
   * A getter of the latest verdict, because `useField` memoises its
   * validation on a JSON of its props, which drops functions.
   */
  connectionProblem?: () => string | undefined;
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
 * never be asked about here, so it is not offered, unless the family reports
 * it through `connectionProblem` instead.
 */
export default function EdgeTypeSection({
  title,
  description,
  label,
  hint,
  requiredMessage,
  connectionProblem,
}: EdgeTypeSectionProps) {
  const nodeTypes = useStageNodeTypes();
  const offerType = useMemo(
    () =>
      nodeTypes.length === 0 || connectionProblem !== undefined
        ? undefined
        : (edgeType: string, codebook: EdgeRulesCodebook) =>
            edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes),
    [connectionProblem, nodeTypes],
  );
  const custom = useMemo(
    () =>
      connectionProblem === undefined
        ? undefined
        : messageRuleValidation([() => connectionProblem()]),
    [connectionProblem],
  );

  const control = (
    <Field<typeof EntityTypePickerField>
      name={CREATE_EDGE_FIELD}
      component={EntityTypePickerField}
      entityType="edge"
      label={label}
      {...(hint === undefined ? {} : { hint })}
      {...(offerType === undefined ? {} : { offerType })}
      {...(custom === undefined ? {} : { custom })}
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
