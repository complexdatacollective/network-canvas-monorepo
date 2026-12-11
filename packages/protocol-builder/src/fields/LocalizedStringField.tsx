import type { ComponentProps } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { FieldValueProps } from '@codaco/fresco-ui/form/Field/types';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import {
  type ContextualBinding,
  type DynamicValueSite,
  type LocalizedString,
  messageShowsValues,
} from '@codaco/protocol-validation';
import { lineBreaksAsSpaces } from '@codaco/shared-consts';

import {
  LocalizedStringField,
  type UntranslatedNoteOption,
} from '../localization/LocalizedStringControl.tsx';
import {
  type MarkdownTextShape,
  textFieldPropsFor,
} from '../localization/textShape.ts';
import { StageAssetBlocks } from './assetBlocks/StageAssetBlocks.tsx';
import DynamicTextField from './DynamicTextField.tsx';
import OptionLabelField from './OptionLabelField.tsx';
import RichTextField from './RichTextField.tsx';

const messages = defineMessages({
  showsValuesNotEditable: {
    id: 'protocolBuilder.localization.showsValuesNotEditable',
    defaultMessage:
      'This text shows values the interview fills in, so it can’t be edited in this field. It is kept as it is.',
    description:
      'Shown in place of a text field when the stored text includes values filled in during the interview, such as the participant’s name, and this field cannot show them. The stored text is shown below it unchanged.',
  },
});

type LocalizedControlProps<Props> = Omit<Props, 'value' | 'onChange'> &
  FieldValueProps<LocalizedString> &
  UntranslatedNoteOption;

type DynamicValuesOption = Readonly<{
  /**
   * Where the text sits, when it may show values the interview fills in
   * (see `DynamicTextField`). Absent for text that is always literal.
   */
  dynamicValues?: DynamicValueSite;
  /**
   * For built-in wording: the contextual values that its field declares
   * (see `DynamicTextField`). Only with `dynamicValues`.
   */
  contextualValues?: ContextualBinding;
  /** Where the text sits in a dialog's row, for a form field's caption. */
  fieldPath?: readonly string[];
}>;

function ValuesNotEditableHere({ message }: { message: string }) {
  const intl = useAppIntl();
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-current/70">
        {intl.formatMessage(messages.showsValuesNotEditable)}
      </p>
      <pre className="text-sm break-words whitespace-pre-wrap">{message}</pre>
    </div>
  );
}

/** Plain participant-facing text, one paragraph per language. */
export function LocalizedInputField({
  value,
  onChange,
  hideUntranslatedNote,
  dynamicValues,
  contextualValues,
  fieldPath,
  ...props
}: LocalizedControlProps<ComponentProps<typeof InputField>> &
  DynamicValuesOption) {
  if (dynamicValues !== undefined) {
    return (
      <DynamicTextField
        id={props.id ?? ''}
        name={props.name ?? ''}
        aria-describedby={props['aria-describedby'] ?? ''}
        aria-labelledby={props['aria-labelledby']}
        aria-invalid={props['aria-invalid']}
        aria-required={props['aria-required']}
        disabled={props.disabled}
        readOnly={props.readOnly}
        placeholder={props.placeholder}
        value={value}
        onChange={onChange}
        hideUntranslatedNote={hideUntranslatedNote}
        dynamicValues={dynamicValues}
        {...(contextualValues !== undefined && { contextualValues })}
        fieldPath={fieldPath}
      />
    );
  }
  return (
    <LocalizedStringField
      value={value}
      onChange={onChange}
      hideUntranslatedNote={hideUntranslatedNote}
    >
      {(translation) =>
        messageShowsValues(translation.message) ? (
          <ValuesNotEditableHere message={translation.message} />
        ) : (
          <InputField
            {...props}
            readOnly={props.readOnly === true || translation.readOnly}
            value={translation.value}
            // An input drops a pasted line feed, but keeps Unicode's line
            // and paragraph separators, which plain text cannot hold.
            onChange={(text) =>
              translation.onChange(
                text === undefined ? text : lineBreaksAsSpaces(text),
              )
            }
          />
        )
      }
    </LocalizedStringField>
  );
}

type ShapeOption = Readonly<{
  /**
   * What the text may hold, read from the declaration of the field it edits
   * (`markdownTextShapeAt`), never written out here: one line or several
   * decides whether Enter breaks the line and whether the toolbar offers
   * headings, lists and links, exactly as the translation table does.
   */
  shape: MarkdownTextShape;
}>;

/** Markdown participant-facing text, per language. */
export function LocalizedRichTextField({
  value,
  onChange,
  hideUntranslatedNote,
  dynamicValues,
  fieldPath,
  shape,
  ...props
}: LocalizedControlProps<
  Omit<ComponentProps<typeof RichTextField>, 'singleLine'>
> &
  DynamicValuesOption &
  ShapeOption) {
  const {
    singleLine,
    assetBlocks: holdsAssetBlocks,
    topHeadingLevel,
  } = textFieldPropsFor(shape);
  // Text that shows values gets its blocks from `DynamicTextField`.
  if (dynamicValues !== undefined) {
    return (
      <DynamicTextField
        id={props.id}
        name={props.name}
        aria-describedby={props['aria-describedby']}
        aria-labelledby={props['aria-labelledby']}
        aria-invalid={props['aria-invalid']}
        aria-required={props['aria-required']}
        disabled={props.disabled}
        readOnly={props.readOnly}
        placeholder={props.placeholder}
        autoFocus={props.autoFocus}
        value={value}
        onChange={onChange}
        hideUntranslatedNote={hideUntranslatedNote}
        dynamicValues={dynamicValues}
        fieldPath={fieldPath}
        shape={shape}
      />
    );
  }
  return (
    <StageAssetBlocks enabled={holdsAssetBlocks}>
      {(assetBlocks) => (
        <LocalizedStringField
          value={value}
          onChange={onChange}
          hideUntranslatedNote={hideUntranslatedNote}
        >
          {(translation) =>
            messageShowsValues(translation.message) ? (
              <ValuesNotEditableHere message={translation.message} />
            ) : (
              <RichTextField
                {...props}
                singleLine={singleLine}
                {...(topHeadingLevel !== undefined && { topHeadingLevel })}
                {...(assetBlocks !== undefined && { assetBlocks })}
                readOnly={props.readOnly === true || translation.readOnly}
                value={translation.value}
                onChange={translation.onChange}
              />
            )
          }
        </LocalizedStringField>
      )}
    </StageAssetBlocks>
  );
}

/** An answer's label, per language. See `OptionLabelField`. */
export function LocalizedOptionLabelField({
  value,
  onChange,
  hideUntranslatedNote,
  ...props
}: LocalizedControlProps<ComponentProps<typeof OptionLabelField>>) {
  return (
    <LocalizedStringField
      value={value}
      onChange={onChange}
      hideUntranslatedNote={hideUntranslatedNote}
    >
      {(translation) => (
        <OptionLabelField
          {...props}
          readOnly={props.readOnly === true || translation.readOnly}
          value={translation.value}
          onChange={translation.onChange}
        />
      )}
    </LocalizedStringField>
  );
}
