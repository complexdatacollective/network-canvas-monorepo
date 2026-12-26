import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { z } from 'zod/mini';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  type IntlShape,
  createMessageError,
  defineMessages,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  CustomFieldValidation,
  FieldValue,
  FormSubmissionResult,
} from '@codaco/fresco-ui/form/store/types';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import useSelectOnFocus from '@codaco/fresco-ui/hooks/useSelectOnFocus';
import {
  type LocaleTag,
  sortByLanguageName,
} from '@codaco/protocol-validation';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';

import {
  describeLanguage,
  getLanguageChoices,
  matchLanguageChoice,
} from '../languages/languageChoices.ts';
import {
  chosenLanguages,
  LanguagePicker,
  languageOptionText,
} from '../languages/LanguagePicker.tsx';
import countGraphemes from './countGraphemes.ts';
import {
  PROTOCOL_NAME_MAX_LENGTH,
  protocolNameMessages,
} from './protocolName.ts';

/**
 * The same cap the editor's own name control enforces, counted the same way.
 *
 * NOT fresco-ui's built-in `maxLength`, which measures `value.length` — UTF-16
 * code units. That would refuse a 20-emoji name (160 code units) that the
 * editor accepts and commits, so a researcher could not create the protocol
 * they can rename into. One unit, one number, one message across both surfaces.
 *
 * Soft (blocks submission with a visible error) rather than hard (dropping
 * keystrokes) because this surface HAS a submit gate: a 300-character paste
 * stays in the field, is explained, and can be edited down. The editor's
 * blur-commit control has no such gate, which is why it caps hard instead.
 *
 * Module-level, and a schema FACTORY rather than a schema value, for the reason
 * `toZodValidation.ts` documents: `useField` memoises its validation on
 * `JSON.stringify` of the validation props. A function is dropped by
 * `JSON.stringify`, so the memo key stays a tiny constant; handing it a live
 * Zod object instead would serialise that object's internals on every render.
 *
 * The validation keeps the language its message is written in, and `setIntl`
 * changes it, so one validation serves the dialog's whole lifetime.
 */
const makeNameLengthValidation = (
  initialIntl: IntlShape,
): { custom: CustomFieldValidation; setIntl: (intl: IntlShape) => void } => {
  let intl = initialIntl;
  return {
    custom: {
      schema: () =>
        z.unknown().check(
          z.superRefine((value, ctx) => {
            if (typeof value !== 'string') return;
            // Counted as it will be saved: without the characters that XML
            // cannot store, which the submit handler removes.
            if (
              countGraphemes(stripXmlIllegalCharacters(value).trim()) <=
              PROTOCOL_NAME_MAX_LENGTH
            ) {
              return;
            }
            ctx.addIssue({
              code: 'custom',
              input: value,
              message: intl.formatMessage(protocolNameMessages.tooLong, {
                max: PROTOCOL_NAME_MAX_LENGTH,
              }),
              path: [],
            });
          }),
        ),
      hint: '',
    },
    setIntl: (next) => {
      intl = next;
    },
  };
};

const remainingMessages = defineMessages({
  protocolNameIsRequired: {
    id: 'protocolBuilder.newProtocolDialog.nameRequired',
    defaultMessage: 'Protocol name is required',
    description:
      'Validation error below the protocol name field of the Create New Protocol dialog when the field is left empty.',
  },
});
const messages = defineMessages({
  createProtocol: {
    id: 'protocolBuilder.newProtocolDialog.createProtocol',
    defaultMessage: 'Create Protocol',
    description:
      'Submit button of the Create New Protocol dialog; creates the protocol with the entered name.',
  },
  protocolName: {
    id: 'protocolBuilder.newProtocolDialog.protocolName',
    defaultMessage: 'Protocol Name',
    description:
      'Label of the text field for the name of the new protocol in the Create New Protocol dialog.',
  },
  optionUseAShortRecognizableNameOf: {
    id: 'protocolBuilder.newProtocolDialog.useAShortRecognizableNameOf',
    defaultMessage:
      'Use a short, recognizable name of up to {PROTOCOL_NAME_MAX_LENGTH, number} characters. Include a version number or date when it helps distinguish drafts, but avoid long project notes.',
    description:
      'Hint for the new protocol name. PROTOCOL_NAME_MAX_LENGTH is the maximum number of user-perceived characters allowed in that name.',
  },
  enterANameForYourProtocol: {
    id: 'protocolBuilder.newProtocolDialog.enterANameForYourProtocol',
    defaultMessage: 'Enter a name for your protocol...',
    description:
      'Placeholder inside the empty protocol name field of the Create New Protocol dialog.',
  },
});
const extraMessages = defineMessages({
  title: {
    id: 'protocolBuilder.newProtocolDialog.title',
    defaultMessage: 'Create New Protocol',
    description:
      'Default title of the dialog for creating a protocol; callers may supply another title.',
  },
});
const finalMessages = defineMessages({
  required: {
    id: 'protocolBuilder.newProtocolDialog.nameBlank',
    defaultMessage: 'Protocol name is required',
    description:
      'Validation error below the protocol name field when the dialog is submitted with a blank or whitespace-only name.',
  },
});
const languageMessages = defineMessages({
  protocolLanguages: {
    id: 'protocolBuilder.newProtocolDialog.protocolLanguages',
    defaultMessage: 'Protocol languages',
    description:
      'Label for the choice of the languages a new protocol is written in.',
  },
  protocolLanguagesHint: {
    id: 'protocolBuilder.newProtocolDialog.protocolLanguagesHint',
    defaultMessage:
      'The languages participants can take the interview in. You can change them later on the Languages page.',
    description:
      'Hint for the new protocol languages. "Languages page" is the protocol tab where languages are managed.',
  },
  defaultLanguage: {
    id: 'protocolBuilder.newProtocolDialog.defaultLanguage',
    defaultMessage: 'Default language',
    description:
      'Label for the choice of which of the languages chosen for a new protocol is its default language.',
  },
  defaultLanguageHint: {
    id: 'protocolBuilder.newProtocolDialog.defaultLanguageHint',
    defaultMessage:
      'Participants start the interview in the default language when their browser lists none of the protocol’s languages.',
    description: 'Hint for the default language of a new protocol.',
  },
});

// The default is derived from the chosen languages rather than trusted as
// stored: a field that unmounts keeps its value, so after the chosen languages
// change the stored default may no longer be one of them.
const pickDefaultLocale = (
  chosen: readonly LocaleTag[],
  stored: FieldValue,
  preferred: LocaleTag,
): LocaleTag | undefined =>
  [stored, preferred].find(
    (locale): locale is LocaleTag =>
      typeof locale === 'string' && chosen.includes(locale),
  ) ?? chosen[0];

type DefaultLanguageSelectProps = ComponentProps<typeof NativeSelectField> & {
  chosen: readonly LocaleTag[];
  preferred: LocaleTag;
};

const DefaultLanguageSelect = ({
  chosen,
  preferred,
  value,
  ...props
}: DefaultLanguageSelectProps) => (
  <NativeSelectField
    {...props}
    value={pickDefaultLocale(chosen, value, preferred)}
  />
);

const DefaultLanguageField = ({ preferred }: { preferred: LocaleTag }) => {
  const intl = useAppIntl();
  const values = useFormValue(['languages']);
  const chosen = chosenLanguages(values);
  if (chosen.length < 2) return null;
  return (
    <Field<typeof DefaultLanguageSelect>
      name="defaultLocale"
      label={intl.formatMessage(languageMessages.defaultLanguage)}
      hint={intl.formatMessage(languageMessages.defaultLanguageHint)}
      component={DefaultLanguageSelect}
      options={sortByLanguageName(
        chosen.map((locale) => describeLanguage(locale, intl.locale)),
        (choice) => choice.name,
        intl.locale,
      ).map((choice) => ({
        value: choice.locale,
        label: languageOptionText(intl, choice),
      }))}
      chosen={chosen}
      preferred={preferred}
    />
  );
};

type NewProtocolDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  initialName?: string;
  /**
   * Rendered in the form while the dialog is open, for an application that asks
   * before what was typed is lost.
   */
  children?: ReactNode;
} & (
  | {
      /** A blank protocol has no languages yet, so the dialog asks for them. */
      chooseLanguages?: true;
      onCreate: (
        input: Readonly<{
          name: string;
          locales: readonly LocaleTag[];
          defaultLocale: LocaleTag;
        }>,
      ) => Promise<void>;
    }
  | {
      /** For a template, which has its languages already. */
      chooseLanguages: false;
      onCreate: (input: Readonly<{ name: string }>) => Promise<void>;
    }
);

/**
 * Asks for what a new protocol needs. The dialog cannot be closed or submitted
 * again until `onCreate` settles; if it rejects, the form says so
 * and keeps what was typed.
 */
const NewProtocolDialog = (props: NewProtocolDialogProps) => (
  <FormStoreProvider>
    <NewProtocolForm {...props} />
  </FormStoreProvider>
);

const NewProtocolForm = ({
  open,
  onOpenChange,
  title,
  initialName = '',
  children,
  ...submission
}: NewProtocolDialogProps) => {
  const intl = useAppIntl();
  // The language the application is shown in, which the researcher most likely
  // writes in too.
  const preferredLocale = useMemo(
    () => matchLanguageChoice(intl.locale),
    [intl.locale],
  );
  const formId = useId();
  const [nameLengthValidation] = useState(() => makeNameLengthValidation(intl));
  useLayoutEffect(() => {
    nameLengthValidation.setIntl(intl);
  }, [nameLengthValidation, intl]);

  // A template's name is a proposal: selected, so typing replaces it rather
  // than landing inside it.
  const selectProposedName = useSelectOnFocus<HTMLInputElement>(
    (control) => initialName !== '' && control.value === initialName,
  );

  const handleOpenChange = useCallback(
    (newOpen: boolean) => onOpenChange(newOpen),
    [onOpenChange],
  );

  const handleSubmit = useCallback(
    async (
      values: Record<string, FieldValue>,
    ): Promise<FormSubmissionResult> => {
      // Schema 9 refuses a character that XML cannot store in a protocol's
      // name. They are invisible, so they are removed rather than refused,
      // and a name made only of them is empty.
      const name =
        typeof values.name === 'string'
          ? stripXmlIllegalCharacters(values.name).trim()
          : '';

      if (!name) {
        return {
          success: false,
          fieldErrors: {
            name: [createMessageError(finalMessages.required)],
          },
        };
      }

      if (submission.chooseLanguages === false) {
        await submission.onCreate({ name });
        return { success: true };
      }

      // The languages field's own validation refuses an empty choice.
      const locales = chosenLanguages(values);
      const defaultLocale = pickDefaultLocale(
        locales,
        values.defaultLocale,
        preferredLocale,
      );
      if (defaultLocale === undefined) return { success: false };

      await submission.onCreate({ name, locales, defaultLocale });
      return { success: true };
    },
    [preferredLocale, submission],
  );

  const isSubmitting = useFormStore((state) => state.isSubmitting);

  return (
    <Dialog
      open={open}
      dismissible={!isSubmitting}
      closeDialog={() => handleOpenChange(false)}
      title={title ?? intl.formatMessage(extraMessages.title)}
      size="readable"
      footer={
        <>
          <Button
            color="default"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <SubmitButton form={formId}>
            {intl.formatMessage(messages.createProtocol)}
          </SubmitButton>
        </>
      }
    >
      <FormWithoutProvider id={formId} onSubmit={handleSubmit}>
        <Field
          name="name"
          label={intl.formatMessage(messages.protocolName)}
          hint={intl.formatMessage(messages.optionUseAShortRecognizableNameOf, {
            PROTOCOL_NAME_MAX_LENGTH: PROTOCOL_NAME_MAX_LENGTH,
          })}
          component={InputField}
          initialValue={initialName}
          placeholder={intl.formatMessage(messages.enterANameForYourProtocol)}
          required={intl.formatMessage(
            remainingMessages.protocolNameIsRequired,
          )}
          custom={nameLengthValidation.custom}
          autoFocus
          {...selectProposedName}
        />
        {submission.chooseLanguages !== false && (
          <>
            <LanguagePicker
              label={intl.formatMessage(languageMessages.protocolLanguages)}
              hint={intl.formatMessage(languageMessages.protocolLanguagesHint)}
              choices={getLanguageChoices(intl.locale)}
              initialValue={[preferredLocale]}
            />
            <DefaultLanguageField preferred={preferredLocale} />
          </>
        )}
        {children}
      </FormWithoutProvider>
    </Dialog>
  );
};

export default NewProtocolDialog;
