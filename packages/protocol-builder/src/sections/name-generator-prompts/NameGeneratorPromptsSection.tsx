import { type ComponentType, useCallback, useMemo } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import Section from '@codaco/fresco-ui/Section';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';
import { promptSchema } from '@codaco/protocol-validation';

import {
  attributeAvailabilityMessages,
  attributeChoices,
  markCrossClassUses,
  markInterfaceOwned,
  markListed,
  onlyTypeReason,
} from '../../codebook/attributeAvailability.ts';
import { useCreateCodebookVariable } from '../../codebook/useCodebookVariableEdits.ts';
import {
  buildVariableRoleMap,
  buildExclusiveVariableSlotMap,
  hasValidatedUse,
} from '../../codebook/variableRoles.ts';
import { DynamicTextPreview } from '../../fields/DynamicTextPreview.tsx';
import { LocalizedRichTextField } from '../../fields/LocalizedStringField.tsx';
import VariablePickerField from '../../fields/VariablePickerField.tsx';
import AssignAttributes, {
  committedAttributeVariableIds,
  makeAssignAttributesValidation,
  type AttributeValue,
  type CreateAttributeOutcome,
  type VariableOption,
} from '../../form/arrayFields/AssignAttributes.tsx';
import type { RowEditorProps, RowPreviewProps } from '../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import { markdownTextShapeAt } from '../../localization/textShape.ts';
import { variablesForSubject } from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { variablesAskedByForm } from '../form-document/formDocumentValue.ts';
import PromptsSection from '../PromptsSection.tsx';
import { useStageSubject } from '../useStageSubject.ts';

const PROMPT_TEXT_SHAPE = markdownTextShapeAt(promptSchema, ['text']);

/**
 * Stable identities for the empty cases: `initialValue` is a dependency of the
 * effect that registers a field, so a fresh `[]` per render re-registers it.
 */
const NO_ATTRIBUTES: AttributeValue[] = [];
const NO_OPTIONS: VariableOption[] = [];

// The picker is handed to the rows as an open-record renderer, because a row
// knows nothing about what any control takes. Adapted once, here.
const VariablePicker = VariablePickerField as ComponentType<
  Record<string, unknown>
>;

/**
 * What a stamp writes, so what an attribute invented for one has to be.
 *
 * The interview sets the configured value on the node as it is created, with
 * nobody to answer anything — so a stamp is a flag, and the researcher is
 * asked only for its name. Nothing else is written with it: an attribute set
 * without being asked has no control to be answered through, and a default one
 * recorded here would be a decision about a question nobody puts.
 */
const STAMP_TYPE = 'boolean';

export const nameGeneratorPromptMessages = defineMessages({
  promptGroupTitle: {
    id: 'protocolBuilder.nameGeneratorPrompts.promptGroupTitle',
    defaultMessage: 'Participant prompt',
    description:
      'Heading of the first half of the dialog for one name-generator prompt, holding the question the participant reads. A prompt is one question a participant is asked.',
  },
  promptGroupDescription: {
    id: 'protocolBuilder.nameGeneratorPrompts.promptGroupDescription',
    defaultMessage:
      'Write the instruction or question participants see for this task.',
    description:
      'Description of the first half of the dialog for one name-generator prompt.',
  },
  textLabel: {
    id: 'protocolBuilder.nameGeneratorPrompts.textLabel',
    defaultMessage: 'Prompt text',
    description:
      'Label of the box holding the question one name-generator prompt asks the participant.',
  },
  textPlaceholder: {
    id: 'protocolBuilder.nameGeneratorPrompts.textPlaceholder',
    defaultMessage: 'Enter your prompt...',
    description:
      'Placeholder shown in the empty prompt-text box. The trailing dots are an ellipsis written as three full stops.',
  },
  textRequired: {
    id: 'protocolBuilder.nameGeneratorPrompts.textRequired',
    defaultMessage: 'Write the question this prompt asks.',
    description:
      'Refusal shown when a researcher saves a name-generator prompt with no question in it.',
  },
  attributesGroupTitle: {
    id: 'protocolBuilder.nameGeneratorPrompts.attributesGroupTitle',
    defaultMessage: 'Additional attributes',
    description:
      'Heading of the second half of the dialog for one name-generator prompt, holding the fixed values given to everyone named under it.',
  },
  attributesGroupDescription: {
    id: 'protocolBuilder.nameGeneratorPrompts.attributesGroupDescription',
    defaultMessage:
      'Assign fixed attribute values to nodes created from this prompt.',
    description:
      'Description of the additional-attributes half of the name-generator prompt dialog. A stage is one step of an interview.',
  },
  assignmentsLabel: {
    id: 'protocolBuilder.nameGeneratorPrompts.assignmentsLabel',
    defaultMessage: 'Attribute assignments',
    description:
      'Label of the list pairing an attribute with the fixed value everyone named on this prompt is given.',
  },
  assignmentsHint: {
    id: 'protocolBuilder.nameGeneratorPrompts.assignmentsHint',
    defaultMessage:
      'Use assigned values in skip logic or stage filtering rules.',
    description:
      'Guidance under the attribute-assignments list, naming the two places a later stage can read the assigned values. Skip logic decides whether a stage runs at all; a filter decides what reaches it.',
  },
  stampSummary: {
    id: 'protocolBuilder.nameGeneratorPrompts.stampSummary',
    defaultMessage:
      '{count, plural, one {Assigns # additional attribute.} other {Assigns # additional attributes.}}',
    description:
      'One line summarising a name-generator prompt in the list beneath its question, saying how many fixed values it gives everyone named on it. Shown only when there is at least one.',
  },
});

const WRITE_THE_QUESTION = createMessageError(
  nameGeneratorPromptMessages.textRequired,
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asAttributes = (value: unknown): AttributeValue[] =>
  Array.isArray(value)
    ? value.flatMap((row): AttributeValue[] => {
        if (typeof row !== 'object' || row === null) return [];
        const variable: unknown = Reflect.get(row, 'variable');
        const answer: unknown = Reflect.get(row, 'value');
        const id: unknown = Reflect.get(row, 'id');
        return [
          {
            ...(typeof id === 'string' ? { id } : {}),
            ...(typeof variable === 'string' ? { variable } : {}),
            ...(typeof answer === 'boolean' ? { value: answer } : {}),
          },
        ];
      })
    : NO_ATTRIBUTES;

/**
 * What one name-generator prompt asks, and what it stamps on what it creates.
 *
 * Rendered inside the shared prompt list's row dialog, so its controls are
 * ordinary connected fields of THAT form: the row is committed as a whole when
 * the dialog saves, and no cell of it is ever registered on the stage.
 */
function NameGeneratorPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();

  return (
    <>
      <Section
        title={intl.formatMessage(nameGeneratorPromptMessages.promptGroupTitle)}
        description={intl.formatMessage(
          nameGeneratorPromptMessages.promptGroupDescription,
        )}
      >
        <Field<typeof LocalizedRichTextField>
          name="text"
          component={LocalizedRichTextField}
          shape={PROMPT_TEXT_SHAPE}
          dynamicValues="prompt"
          label={intl.formatMessage(nameGeneratorPromptMessages.textLabel)}
          placeholder={intl.formatMessage(
            nameGeneratorPromptMessages.textPlaceholder,
          )}
          initialValue={asLocalizedString(item.text)}
          required={WRITE_THE_QUESTION}
        />
      </Section>
      <AdditionalAttributes item={item} />
    </>
  );
}

/**
 * The fixed values every person named on this prompt is given.
 *
 * A stamp is an UNVALIDATED writer — the interview writes the configured
 * boolean straight onto the node — so the list marks as unavailable any
 * attribute a form collects, whether that form is saved elsewhere in the protocol or is this
 * stage's own unsaved one. Reselecting what the prompt already saved is never
 * a new contradiction, which is what the committed-pick set escapes.
 */
function AdditionalAttributes({
  item,
}: Readonly<{ item: RowEditorProps['item'] }>) {
  const intl = useAppIntl();
  const { identity } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const subject = useStageSubject('node');
  const committed = useMemo(
    () => asAttributes(item.additionalAttributes),
    [item.additionalAttributes],
  );
  const committedVariableIds = useMemo(
    () => committedAttributeVariableIds(committed),
    [committed],
  );

  // The stage's LIVE form, read from the stage form rather than this
  // dialog's: an attribute that a not-yet-saved form field already asks must
  // not be offered here either, and one whose field has been deleted is
  // offered again at once.
  const draftFormFields = useStageValue('form.fields');
  const draftFormContent = useStageValue('form.content');
  const draftValidatedVariables = useMemo(
    () => variablesAskedByForm(draftFormFields, draftFormContent),
    [draftFormContent, draftFormFields],
  );

  // The role map excludes the stage being edited: this form's own unsaved
  // fields are the authority on what this stage collects, and the saved copy
  // of them is stale the moment editing begins.
  const roleMap = useMemo(
    () => buildVariableRoleMap(protocolContext, identity.id),
    [identity.id, protocolContext],
  );
  const slotMap = useMemo(
    () => buildExclusiveVariableSlotMap(protocolContext),
    [protocolContext],
  );
  const allVariables = useMemo(
    () =>
      subject === undefined
        ? {}
        : variablesForSubject(protocolContext, subject),
    [protocolContext, subject],
  );

  const variableOptions = useMemo(() => {
    if (subject === undefined) return NO_OPTIONS;
    const committedPicks = [...committedVariableIds];
    const pool = attributeChoices(
      allVariables,
      (type) => type === STAMP_TYPE,
      onlyTypeReason(intl, STAMP_TYPE),
    );
    // Also marks an attribute an interface derives from the structure a
    // participant builds — a Family Pedigree's participant marker is a boolean
    // like any other, and stamping it here would put several people in one
    // family.
    const owned = markInterfaceOwned(
      slotMap,
      subject,
      pool,
      intl,
      committedPicks,
    );
    // An attribute this stage's form asks is never also a prompt value, and
    // the form's picker refuses a prompt value in return
    // (`nameGeneratorFormFields`). A pick this prompt already saved is kept,
    // so a stage that arrives doing both stays editable and saveable.
    const draftCollected = markListed(
      owned,
      draftValidatedVariables,
      intl.formatMessage(attributeAvailabilityMessages.formCollects),
      committedPicks,
    );
    return markCrossClassUses(
      roleMap,
      subject,
      draftCollected,
      'unvalidated',
      intl,
      committedPicks,
    );
  }, [
    allVariables,
    committedVariableIds,
    draftValidatedVariables,
    intl,
    roleMap,
    slotMap,
    subject,
  ]);

  // Answered as a variable id, or as nothing at all: the row commits its own
  // `variable` cell only when the codebook write actually landed, so a refusal
  // leaves the row naming nothing rather than an attribute that does not
  // exist. The reason travels back WITH the outcome rather than being shown
  // here: the name was typed in the picker's window, the window stays open on
  // it, and this section is inert behind it while it does — so a sentence left
  // here is one the researcher cannot read until they have given up on the
  // name it was written about.
  const createVariable = useCreateCodebookVariable(subject);
  const createStampVariable = useCallback(
    async (variableName: string): Promise<CreateAttributeOutcome> => {
      const outcome = await createVariable({
        name: variableName,
        type: STAMP_TYPE,
      });
      if (outcome.status === 'refused') {
        return { status: 'refused', message: outcome.message };
      }
      return { status: 'created', variableId: outcome.variableId };
    },
    [createVariable],
  );

  const validation = useMemo(
    () =>
      makeAssignAttributesValidation({
        allVariables,
        committedVariableIds,
        draftValidatedVariables,
        hasValidatedUseElsewhere: (variableId) =>
          subject !== undefined &&
          hasValidatedUse(roleMap, subject, variableId),
      }),
    [
      allVariables,
      committedVariableIds,
      draftValidatedVariables,
      roleMap,
      subject,
    ],
  );

  // With no node type there is no pool to pick from and nothing to validate.
  // Mounting the field anyway would register `additionalAttributes` on prompts
  // that never had it and — through the dialog's whole-row save — write an
  // empty key onto them.
  if (subject === undefined) return null;

  return (
    <Section
      title={intl.formatMessage(
        nameGeneratorPromptMessages.attributesGroupTitle,
      )}
      description={intl.formatMessage(
        nameGeneratorPromptMessages.attributesGroupDescription,
      )}
    >
      {/*
        A field of the prompt DIALOG's form, so a stamp added here reaches the
        stage when the prompt does and a cancelled prompt takes its stamps with
        it.
      */}
      <Field<typeof AssignAttributes>
        name="additionalAttributes"
        component={AssignAttributes}
        label={intl.formatMessage(nameGeneratorPromptMessages.assignmentsLabel)}
        hint={intl.formatMessage(nameGeneratorPromptMessages.assignmentsHint)}
        initialValue={committed}
        subject={subject}
        variableOptions={variableOptions}
        variablePickerComponent={VariablePicker}
        onCreateVariable={createStampVariable}
        draftValidatedVariables={draftValidatedVariables}
        committedVariableIds={committedVariableIds}
        // The rows' own rules are display-only, so the
        // blocking counterparts have to exist here or the dialog saves exactly
        // what it has just refused in red.
        custom={validation.custom}
      />
    </Section>
  );
}

/** How one prompt reads in the list when its dialog is closed. */
function NameGeneratorPromptPreview({ item }: RowPreviewProps) {
  const intl = useAppIntl();
  const stamps = asAttributes(item.additionalAttributes).length;

  return (
    <div className="flex flex-col gap-2">
      <DynamicTextPreview value={item.text} />
      {stamps > 0 && (
        <p className="text-sm text-current/70">
          {intl.formatMessage(nameGeneratorPromptMessages.stampSummary, {
            count: stamps,
          })}
        </p>
      )}
    </div>
  );
}

/**
 * A prompt that stamps nothing carries no `additionalAttributes` key at all.
 *
 * The list field is mounted for every prompt, so a prompt the researcher never
 * assigned anything on still submits an empty array — and the shared section's
 * own absent-value rule keeps empty arrays on purpose. Written through, every
 * prompt in the protocol would grow a key saying "assigns nothing", which is
 * what its absence already says.
 *
 * Runs as `PromptsSection`'s `collapseRow`, which applies the shared rule
 * AFTER this returns — so this reads the raw row rather than one already
 * stripped of absent values.
 */
const collapseNameGeneratorPrompt = (row: unknown): unknown => {
  if (!isRecord(row)) return row;
  const attributes = row.additionalAttributes;
  if (!Array.isArray(attributes) || attributes.length > 0) return row;
  const { additionalAttributes: _empty, ...rest } = row;
  return rest;
};

/**
 * The questions a name generator asks.
 *
 * The list, its ordering, its row identity and its "a stage must ask
 * something" rule all belong to the shared `PromptsSection`; what a name
 * generator's prompts SAY — the question, and the values it stamps on the
 * people named under it — is what this adds. Shared by NameGenerator,
 * NameGeneratorQuickAdd and NameGeneratorRoster, whose prompts are the same
 * shape in the schema.
 */
export default function NameGeneratorPromptsSection() {
  return (
    <PromptsSection
      PromptEditor={NameGeneratorPromptEditor}
      PromptPreview={NameGeneratorPromptPreview}
      collapseRow={collapseNameGeneratorPrompt}
    />
  );
}
