import { useCallback, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import {
  attributeAvailabilityMessages,
  markListed,
} from '../../../codebook/attributeAvailability.ts';
import {
  buildVariableRoleMap,
  hasConflictingUse,
} from '../../../codebook/variableRoles.ts';
import {
  crossClassConflictMessage,
  variableDisplayName,
} from '../../../codebook/variableValidation.ts';
import LayoutPickerField from '../../../fields/LayoutPickerField.tsx';
import VariablePickerField from '../../../fields/VariablePickerField.tsx';
import { REQUIRED } from '../../../form/requiredField.ts';
import { rowsOf } from '../../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import { variablesForSubject } from '../../../protocol-context.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import {
  CATEGORICAL_TYPE,
  CATEGORICAL_TYPES,
  useVariableChoices,
} from '../../../sections/canvas/codebookChoices.ts';
import { asText } from '../../../sections/canvas/rowValues.ts';
import { useCreateAttributeForSlot } from '../../../sections/create-variable/useCreateAttributeForSlot.ts';
import { useStageSubject } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';
import { composerMessages as messages } from './composerMessages.ts';
import { nodeEntryValidatedVariables } from './composerNodeEntries.ts';
import { useSetStageValue } from './useSetStageValue.ts';

const NODES_FIELD = 'nodes';
const LAYOUT_FIELD = 'layout';
const CONVEX_HULL_FIELD = 'convexHullVariable';
/**
 * Where the canvas STARTS, not how it behaves: the participant has a switch
 * of their own, and the interview remembers which way they left it
 * (`NetworkComposerStageMetadataSchema`).
 */
const AUTOMATIC_LAYOUT_FIELD = 'behaviours.automaticLayout';

/**
 * The canvas the participant builds their network on: where each node's
 * position is stored, whether the automatic layout runs as the stage opens,
 * and the attribute nodes are grouped by.
 *
 * Stage-level, whatever node types the participant adds. Groups are the
 * exception that depends on them: the grouping attribute belongs to one node
 * type, so it can only be chosen while the stage adds one.
 *
 * The grouping attribute is written straight onto the node, around the
 * codebook's rules, so it may not be one that the only node entry's quick add
 * or form collects; see `ComposerNodesSection`.
 */
export default function ComposerLayoutSection() {
  const intl = useAppIntl();
  // The only node entry's type; undefined with none or several.
  const subject = useStageSubject('node');
  const entries = rowsOf(useStageValue(NODES_FIELD));
  const groupsAvailable = entries.length === 1 && subject !== undefined;
  const setStageValue = useSetStageValue();

  const { identity } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const roleMap = useMemo(
    () => buildVariableRoleMap(protocolContext, identity.id),
    [identity.id, protocolContext],
  );
  const allVariables = useMemo(
    () =>
      subject === undefined
        ? {}
        : variablesForSubject(protocolContext, subject),
    [protocolContext, subject],
  );

  const hull = asText(useStageValue(CONVEX_HULL_FIELD));
  const soleEntry = entries.length === 1 ? entries[0] : undefined;
  const draftValidated = useMemo(
    () =>
      soleEntry === undefined ? [] : nodeEntryValidatedVariables(soleEntry),
    [soleEntry],
  );

  const hullOffered = useVariableChoices({
    subject,
    types: CATEGORICAL_TYPES,
    writerClass: 'unvalidated',
    ...(hull === undefined ? {} : { currentValue: hull }),
  });
  const draftValidatedReason = intl.formatMessage(
    attributeAvailabilityMessages.draftValidatedHere,
  );
  const hullOptions = useMemo(
    () => markListed(hullOffered, draftValidated, draftValidatedReason, hull),
    [draftValidated, draftValidatedReason, hull, hullOffered],
  );

  // Read through a getter of the latest value: `useField` memoises a field's
  // validation on a JSON of its props, which drops functions.
  const judge = useLatest((value: unknown): string | undefined => {
    const variableId = asText(value);
    if (subject === undefined || variableId === undefined) return undefined;
    return hasConflictingUse(roleMap, subject, variableId, 'unvalidated')
      ? crossClassConflictMessage.unvalidated(
          variableDisplayName(allVariables, variableId),
        )
      : undefined;
  });
  const hullValidation = useMemo(
    () => ({
      custom: messageRuleValidation([(value: unknown) => judge()(value)]),
    }),
    [judge],
  );

  const bindHull = useCallback(
    (variableId: string) => setStageValue(CONVEX_HULL_FIELD, variableId),
    [setStageValue],
  );
  const hullCreate = useCreateAttributeForSlot({
    subject,
    variableType: CATEGORICAL_TYPE,
    title: intl.formatMessage(messages.hullCreateLabel),
    onCreated: bindHull,
  });

  return (
    <BuilderSection
      sectionKey="composer-layout"
      title={intl.formatMessage(messages.layoutTitle)}
      description={intl.formatMessage(messages.layoutDescription)}
    >
      <Section
        title={intl.formatMessage(messages.nodePositionsSectionTitle)}
        description={intl.formatMessage(
          messages.nodePositionsSectionDescription,
        )}
      >
        <Field<typeof LayoutPickerField>
          name={LAYOUT_FIELD}
          component={LayoutPickerField}
          label={intl.formatMessage(messages.layoutLabel)}
          required={REQUIRED}
        />
      </Section>

      <Section
        title={intl.formatMessage(messages.automaticLayoutSectionTitle)}
        description={intl.formatMessage(
          messages.automaticLayoutSectionDescription,
        )}
      >
        <Field<typeof ToggleField>
          name={AUTOMATIC_LAYOUT_FIELD}
          component={ToggleField}
          label={intl.formatMessage(messages.automaticLayoutToggleLabel)}
          inline
        />
      </Section>

      <Section
        title={intl.formatMessage(messages.groupHullsSectionTitle)}
        description={intl.formatMessage(
          groupsAvailable
            ? messages.groupHullsSectionDescription
            : messages.groupHullsUnavailableDescription,
        )}
      >
        {groupsAvailable ? (
          <>
            <Field<typeof VariablePickerField>
              name={CONVEX_HULL_FIELD}
              component={VariablePickerField}
              label={intl.formatMessage(messages.hullLabel)}
              options={hullOptions}
              emptyMessage={intl.formatMessage(messages.hullEmpty)}
              {...hullValidation}
              {...hullCreate.createProps}
            />
            {hullCreate.editor}
          </>
        ) : (
          <Paragraph>
            {intl.formatMessage(messages.hullNeedsOneNodeType)}
          </Paragraph>
        )}
      </Section>
    </BuilderSection>
  );
}
