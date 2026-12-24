import { useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import Section from '@codaco/fresco-ui/Section';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';
import {
  CATEGORICAL_BIN_MAX_BINS,
  type VariableType,
  categoricalBinPromptSchema,
} from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../../codebook/validation/CodebookVariableValidationSection.tsx';
import BinAttributeField, {
  type BinAttributeSlot,
  binAttributePickIssue,
  drawnValueCount,
} from '../../../fields/BinAttributeField.tsx';
import { LocalizedRichTextField } from '../../../fields/LocalizedStringField.tsx';
import {
  PromptTextField,
  PromptTextPreview,
} from '../../../fields/PromptTextField.tsx';
import type {
  RowEditorProps,
  RowSaveContext,
  RowSaveOutcome,
  RowValues,
} from '../../../form/rowDialog.tsx';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { markdownTextShapeAt } from '../../../localization/textShape.ts';
import { variablesForSubject } from '../../../protocol-context.ts';
import { attributeOptionsFieldFor } from '../../../sections/AttributeValueFields.tsx';
import PromptsSection from '../../../sections/PromptsSection.tsx';
import { useOptionsRowCommit } from '../../../sections/useOptionsRowCommit.ts';
import { useStageSubject } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { censusMessages } from '../../dyad-census/sections/censusMessages.ts';
import { binMessages } from '../../ordinal-bin/sections/binMessages.ts';
import BinSortOrders from '../../ordinal-bin/sections/BinSortOrders.tsx';

const OTHER_LABEL_SHAPE = markdownTextShapeAt(categoricalBinPromptSchema, [
  'otherOptionLabel',
]);

const OTHER_PROMPT_SHAPE = markdownTextShapeAt(categoricalBinPromptSchema, [
  'otherVariablePrompt',
]);

/** Where the prompt keeps the attribute whose values are the bins. */
const BINS_FIELD = 'variable';
/** And the three fields the bin for everything else is made of. */
const OTHER_FIELD = 'otherVariable';
const OTHER_LABEL_FIELD = 'otherOptionLabel';
const OTHER_PROMPT_FIELD = 'otherVariablePrompt';
const OTHER_PROMPT_PATH = [OTHER_PROMPT_FIELD];

/** Only a categorical attribute has the named values this interface bins by. */
const BINS_TYPE = 'categorical' as const satisfies VariableType;

/** The follow-up answer is typed by the participant, so it is stored as text. */
const FOLLOW_UP_TYPE = 'text' as const satisfies VariableType;

/** What only a Categorical Bin says; the words both bins use are in `binMessages`. */
export const categoricalBinPromptMessages = defineMessages({
  placeholder: {
    id: 'protocolBuilder.censusPrompts.categoricalBinPlaceholder',
    defaultMessage: 'Enter your prompt...',
    description:
      'Placeholder shown in the empty box where a researcher writes a Categorical Bin prompt. The trailing dots are an ellipsis written as three full stops.',
  },
  binsTitle: {
    id: 'protocolBuilder.censusPrompts.categoricalBinBinsTitle',
    defaultMessage: 'Categorical response',
    description:
      'Heading of the group that picks the attribute whose values are the bins the participant drags people into.',
  },
  binsDescription: {
    id: 'protocolBuilder.censusPrompts.categoricalBinBinsDescription',
    defaultMessage:
      'Choose the categorical attribute and configure the option values shown as bins.',
    description:
      'Description of the group that picks the attribute whose values are the bins the participant drags people into. An attribute is one thing an interview records about a network member.',
  },
  binsHint: {
    id: 'protocolBuilder.censusPrompts.categoricalBinBinsHint',
    defaultMessage: 'Select a categorical attribute.',
    description:
      'Guidance under the attribute picker in a Categorical Bin prompt, saying what happens to the attribute’s values in the interview.',
  },
  binsEmpty: {
    id: 'protocolBuilder.censusPrompts.categoricalBinBinsEmpty',
    defaultMessage:
      'This type has no categorical attributes yet. Create one to say what the bins are.',
    description:
      'Shown in place of the attribute picker’s options when the node type this stage collects has no attribute whose answers come from a named list.',
  },
  binLimitDescription: {
    id: 'protocolBuilder.censusPrompts.categoricalBinMaxBinsDescription',
    defaultMessage:
      'This interface can show at most {limit, number} bins in total. If the follow-up other option is turned on, its bin counts towards that total. Remove values or group them, and ask for the detail in a later question.',
    description:
      'Body of the error shown when a Categorical Bin prompt would draw more bins than its interview screen can show. {limit} is the largest number of bins allowed. The follow-up other option is the switchable section of this prompt that adds one more bin for answers none of the attribute’s values cover; use the same name for it as that section’s heading.',
  },
  binLimitRefusal: {
    id: 'protocolBuilder.censusPrompts.categoricalBinMaxBinsRefusal',
    defaultMessage:
      'This prompt would show {count, number} bins, but at most {limit, number} fit, including the follow-up other bin if it is turned on. Remove values before saving.',
    description:
      'Refusal shown when a researcher saves a Categorical Bin prompt that would draw more bins than its interview screen can show. {count} is how many bins the prompt would draw, including the follow-up other bin when it is turned on; {limit} is the largest number allowed, and also includes that bin.',
  },
  otherTitle: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherTitle',
    defaultMessage: 'Follow-up other option',
    description:
      'Heading of the optional group that adds one more bin for people none of the attribute’s values describe.',
  },
  otherDescription: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherDescription',
    defaultMessage:
      'Collect a participant-entered value when a node is placed in an other bin.',
    description:
      'Description of the optional group that adds one more bin for people none of the attribute’s values describe.',
  },
  otherAttributeLabel: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherAttributeLabel',
    defaultMessage: 'Other attribute',
    description:
      'Label of the control that picks which attribute holds what the participant types into the follow-up bin.',
  },
  otherValidationDescription: {
    id: 'protocolBuilder.categoricalBin.otherValidationDescription',
    defaultMessage: 'Enable validation of the other attribute.',
    description:
      'Description of the nested section holding the rules the typed answer to the follow-up “other” bin has to satisfy. Said of the other attribute rather than of “the attribute”, because the prompt above it binds a second one.',
  },
  otherAttributeHint: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherAttributeHint',
    defaultMessage:
      "Select a text attribute to store the value entered by the participant when they drop a node in the 'other' option.",
    description:
      'Guidance under the control that picks which attribute holds what the participant types into the follow-up bin, saying why only text attributes are offered.',
  },
  otherAttributeRequired: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherAttributeRequired',
    defaultMessage: "Choose the attribute this bin's answers are stored in.",
    description:
      'Refusal shown when a researcher switches the follow-up bin on and saves the prompt without saying where its answers are stored.',
  },
  otherAttributeGoneRefusal: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherAttributeGoneRefusal',
    defaultMessage:
      "The attribute this bin's answers are stored in is no longer available on this type. Choose another one.",
    description:
      'Refusal shown on the follow-up bin’s attribute picker when a researcher saves a Categorical Bin prompt whose attribute has been deleted from the protocol’s codebook or changed to a kind of answer the participant cannot type.',
  },
  otherAttributeCreateLabel: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherAttributeCreateLabel',
    defaultMessage: 'Create a new text attribute',
    description:
      'Button that opens the codebook editor for inventing the text attribute the follow-up bin stores its answers in. Also the title of the dialog it opens.',
  },
  otherAttributeEmpty: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherAttributeEmpty',
    defaultMessage:
      'This type has no text attributes yet. Create one to store what the participant types.',
    description:
      'Shown in place of the follow-up bin’s attribute options when the node type this stage collects has no attribute the participant can type into.',
  },
  otherBinLabel: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherBinLabel',
    defaultMessage: 'Other bin label',
    description:
      'Label of the box a researcher writes the follow-up bin’s own name into — the words drawn on that bin in the interview.',
  },
  otherBinHint: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherBinHint',
    defaultMessage:
      "Enter a label for the 'other' bin that will be shown to participants. This label should indicate that the participant can drop a node in this bin to provide a value not listed above.",
    description:
      'Guidance under the box a researcher writes the follow-up bin’s own name into.',
  },
  otherBinPlaceholder: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherBinPlaceholder',
    defaultMessage: 'Enter a label (such as "other") for this bin...',
    description:
      'Placeholder shown in the empty box where a researcher names the follow-up bin. The trailing dots are an ellipsis written as three full stops.',
  },
  otherBinRequired: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherBinRequired',
    defaultMessage: 'Name the bin the participant drops everyone else into.',
    description:
      'Refusal shown when a researcher switches the follow-up bin on and saves the prompt without naming it.',
  },
  otherPromptLabel: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherPromptLabel',
    defaultMessage: 'Follow-up question',
    description:
      'Label of the box a researcher writes the question asked as soon as the participant uses the follow-up bin.',
  },
  otherPromptHint: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherPromptHint',
    defaultMessage:
      'Enter a question prompt to show when the other option is triggered.',
    description:
      'Guidance under the box a researcher writes the follow-up bin’s own question into, saying when the participant reads it.',
  },
  otherPromptPlaceholder: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherPromptPlaceholder',
    defaultMessage:
      'Enter a question prompt to show when the other option is triggered...',
    description:
      'Placeholder shown in the empty box where a researcher writes the follow-up bin’s own question. The trailing dots are an ellipsis written as three full stops.',
  },
  otherPromptRequired: {
    id: 'protocolBuilder.censusPrompts.categoricalBinOtherPromptRequired',
    defaultMessage: 'Write the question this bin asks.',
    description:
      'Refusal shown when a researcher switches the follow-up bin on and saves the prompt without writing the question it asks.',
  },
});

const BINS_SLOT: BinAttributeSlot = Object.freeze({
  name: BINS_FIELD,
  variableType: BINS_TYPE,
  // The bins are filled by dragging, which writes the attribute without asking
  // the participant anything a form could check.
  writerClass: 'unvalidated',
  goneRefusal: binMessages.binAttributeGoneRefusal,
});

const OTHER_SLOT: BinAttributeSlot = Object.freeze({
  name: OTHER_FIELD,
  variableType: FOLLOW_UP_TYPE,
  // The opposite class, and the reason this prompt makes two picks that
  // exclude different attributes: the follow-up is typed into an input that
  // honours the attribute's own codebook rules.
  writerClass: 'validated',
  goneRefusal: categoricalBinPromptMessages.otherAttributeGoneRefusal,
});

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/**
 * One Categorical Bin question: what to ask, which attribute's values become
 * the bins, what happens to an answer none of them covers, and the two orders
 * the people are met in.
 */
function CategoricalBinPromptEditor({ item }: RowEditorProps) {
  const intl = useAppIntl();
  /*
    The entity comes from the schema rather than from the draft: this
    interface's subject is a node subject, so only the TYPE is read from what
    the stage holds. A draft saying `edge` — which a tolerant import can hold —
    would otherwise point the pickers and their codebook edits at the edge
    codebook.
  */
  const subject = useStageSubject('node');
  const { variable, otherVariable } = useFormValue([
    BINS_FIELD,
    OTHER_FIELD,
  ] as const);
  const chosen = typeof variable === 'string' && variable !== '';
  const committedOther = asString(item[OTHER_FIELD]);
  // Read live rather than from the row: switching the follow-up bin on adds a
  // bin to the screen the researcher is looking at, so the warning about how
  // many bins fit has to answer for it before the prompt is saved.
  const followUpBins =
    typeof otherVariable === 'string' && otherVariable !== '' ? 1 : 0;

  return (
    <>
      <PromptTextField
        item={item}
        placeholder={intl.formatMessage(
          categoricalBinPromptMessages.placeholder,
        )}
        title={intl.formatMessage(censusMessages.promptTextTitle)}
        description={intl.formatMessage(censusMessages.promptTextDescription)}
      />
      <Section
        title={intl.formatMessage(categoricalBinPromptMessages.binsTitle)}
        description={intl.formatMessage(
          categoricalBinPromptMessages.binsDescription,
        )}
      >
        <BinAttributeField
          slot={BINS_SLOT}
          subject={subject}
          committed={asString(item[BINS_FIELD])}
          label={intl.formatMessage(binMessages.attributeLabel)}
          hint={intl.formatMessage(categoricalBinPromptMessages.binsHint)}
          emptyMessage={intl.formatMessage(
            categoricalBinPromptMessages.binsEmpty,
          )}
          requiredMessage={intl.formatMessage(binMessages.binAttributeRequired)}
          createLabel={intl.formatMessage(binMessages.attributeCreateLabel)}
          optionLimit={CATEGORICAL_BIN_MAX_BINS}
          optionLimitDescription={intl.formatMessage(
            categoricalBinPromptMessages.binLimitDescription,
            { limit: CATEGORICAL_BIN_MAX_BINS },
          )}
          optionLimitEnforced
          extraBins={followUpBins}
        />
      </Section>
      {/*
        Switching this group off clears all three fields together, which is
        what the protocol schema requires of them: a follow-up attribute with
        no label and no question would be a bin the participant can reach and
        then not be asked anything in.
      */}
      <Section
        title={intl.formatMessage(categoricalBinPromptMessages.otherTitle)}
        description={intl.formatMessage(
          categoricalBinPromptMessages.otherDescription,
        )}
        toggleable
        disabled={!chosen}
        defaultOpen={committedOther !== undefined}
      >
        {/*
          This bin is the one place in the interface where the participant
          TYPES an answer, so the attribute's own rules are all that stand
          between them and an answer the study cannot use. Architect mounts a
          validation section here for the same reason.
        */}
        <BinAttributeField
          slot={OTHER_SLOT}
          subject={subject}
          committed={committedOther}
          label={intl.formatMessage(
            categoricalBinPromptMessages.otherAttributeLabel,
          )}
          hint={intl.formatMessage(
            categoricalBinPromptMessages.otherAttributeHint,
          )}
          emptyMessage={intl.formatMessage(
            categoricalBinPromptMessages.otherAttributeEmpty,
          )}
          requiredMessage={intl.formatMessage(
            categoricalBinPromptMessages.otherAttributeRequired,
          )}
          createLabel={intl.formatMessage(
            categoricalBinPromptMessages.otherAttributeCreateLabel,
          )}
        />
        <CodebookVariableValidationSection
          subject={subject}
          variableId={
            typeof otherVariable === 'string' && otherVariable !== ''
              ? otherVariable
              : undefined
          }
          description={categoricalBinPromptMessages.otherValidationDescription}
        />
        <Field<typeof LocalizedRichTextField>
          name={OTHER_LABEL_FIELD}
          component={LocalizedRichTextField}
          shape={OTHER_LABEL_SHAPE}
          // The bin's caption, which is not about the node being placed.
          dynamicValues="stageText"
          label={intl.formatMessage(categoricalBinPromptMessages.otherBinLabel)}
          hint={intl.formatMessage(categoricalBinPromptMessages.otherBinHint)}
          placeholder={intl.formatMessage(
            categoricalBinPromptMessages.otherBinPlaceholder,
          )}
          initialValue={asLocalizedString(item[OTHER_LABEL_FIELD])}
          required={intl.formatMessage(
            categoricalBinPromptMessages.otherBinRequired,
          )}
        />
        <Field<typeof LocalizedRichTextField>
          name={OTHER_PROMPT_FIELD}
          component={LocalizedRichTextField}
          shape={OTHER_PROMPT_SHAPE}
          // A question about the node just put in the "other" bin, which is
          // a one-field form about it.
          dynamicValues="formField"
          fieldPath={OTHER_PROMPT_PATH}
          label={intl.formatMessage(
            categoricalBinPromptMessages.otherPromptLabel,
          )}
          hint={intl.formatMessage(
            categoricalBinPromptMessages.otherPromptHint,
          )}
          placeholder={intl.formatMessage(
            categoricalBinPromptMessages.otherPromptPlaceholder,
          )}
          initialValue={asLocalizedString(item[OTHER_PROMPT_FIELD])}
          required={intl.formatMessage(
            categoricalBinPromptMessages.otherPromptRequired,
          )}
        />
      </Section>
      <BinSortOrders subject={subject} item={item} disabled={!chosen} />
    </>
  );
}

/**
 * The questions a Categorical Bin asks, each with the bins it is answered by.
 *
 * The attribute's values are edited through the codebook rather than through a
 * `variableOptions` key on the prompt: the protocol schema has never accepted
 * one, and Architect has to strip its own on the way out.
 */
export default function CategoricalBinPromptsSection() {
  const intl = useAppIntl();
  const { identity } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const subject = useStageSubject('node');

  /**
   * The two refusals a Categorical Bin prompt can earn that no control can
   * raise for itself.
   *
   * The bins are asked about first: with no attribute behind them the
   * follow-up is a bin added to a set that does not exist, and a second
   * sentence about where its answers are stored would say nothing the
   * researcher can act on yet.
   */
  const binOptions = useOptionsRowCommit(
    BINS_SLOT.name,
    // The bins are the node type's own attribute, which the stage names.
    () => subject,
  );
  const beforeSave = useCallback(
    async (
      row: RowValues,
      context: RowSaveContext,
    ): Promise<RowSaveOutcome> => {
      for (const slot of [BINS_SLOT, OTHER_SLOT]) {
        const issue = binAttributePickIssue({
          protocolContext,
          excludedStageId: identity.id,
          subject,
          slot,
          variableId: asString(row[slot.name]) ?? '',
          openedOnVariableId: asString(context.openedOn[slot.name]) ?? '',
        });
        if (issue !== undefined) {
          return { refused: { fieldErrors: { [slot.name]: [issue] } } };
        }
      }
      const binCount =
        drawnValueCount(
          subject === undefined
            ? {}
            : variablesForSubject(protocolContext, subject),
          row[attributeOptionsFieldFor(BINS_FIELD)],
          asString(row[BINS_FIELD]),
        ) + (asString(row[OTHER_FIELD]) ? 1 : 0);
      if (binCount > CATEGORICAL_BIN_MAX_BINS) {
        return {
          refused: {
            fieldErrors: {
              [attributeOptionsFieldFor(BINS_FIELD)]: [
                intl.formatMessage(
                  categoricalBinPromptMessages.binLimitRefusal,
                  {
                    count: binCount,
                    limit: CATEGORICAL_BIN_MAX_BINS,
                  },
                ),
              ],
            },
          },
        };
      }
      // After the picks, because the values are the picked attribute's: a
      // prompt refused for naming an attribute it cannot draw has no list to
      // write anywhere. The follow-up answer is typed rather than chosen, so
      // only the bins carry one.
      return await binOptions.commit(row, context);
    },
    [binOptions, identity.id, intl, protocolContext, subject],
  );

  return (
    <PromptsSection
      PromptEditor={CategoricalBinPromptEditor}
      PromptPreview={PromptTextPreview}
      beforeSave={beforeSave}
      expand={binOptions.expand}
    />
  );
}
