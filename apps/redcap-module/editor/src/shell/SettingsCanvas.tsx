import { useLayoutEffect } from 'react';

import { Alert } from '@codaco/fresco-ui/Alert';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import TextAreaField from '@codaco/fresco-ui/form/fields/TextArea';
import { FieldsDisabled } from '@codaco/fresco-ui/form/FieldsDisabled';
import Form from '@codaco/fresco-ui/form/Form';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import type { FormSubmissionResult } from '@codaco/fresco-ui/form/store/types';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { SETTINGS_SECTION } from '@codaco/protocol-builder/host/protocolSections';
import {
  useSectionMutation,
  type SubmitResult,
} from '@codaco/protocol-builder/state/hooks';

const refusal = (result: SubmitResult): string | undefined => {
  switch (result.status) {
    case 'written':
      return undefined;
    case 'invalidShape':
      return result.issues.map((issue) => issue.message).join(' ');
    case 'notLockHolder':
    case 'sectionsLocked':
      return 'The protocol was saved in another window. Reload this page to go on editing it.';
    case 'unanswered':
      return 'REDCap did not answer, so the settings may not have been saved. Save them again.';
    case 'promotionFailed':
      return result.failure.message;
    default:
      return 'The settings could not be saved. Save them again.';
  }
};

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

function ReportUnsaved({
  savedName,
  savedDescription,
  onUnsavedChange,
}: Readonly<{
  savedName: string;
  savedDescription: string;
  onUnsavedChange: (unsaved: boolean) => void;
}>) {
  const unsaved = useFormStore(
    (state) =>
      text(state.fields.get('name')?.value) !== savedName ||
      text(state.fields.get('description')?.value) !== savedDescription,
  );

  useLayoutEffect(() => {
    onUnsavedChange(unsaved);
    return () => onUnsavedChange(false);
  }, [unsaved, onUnsavedChange]);

  return null;
}

export default function SettingsCanvas({
  onUnsavedChange,
}: Readonly<{ onUnsavedChange: (unsaved: boolean) => void }>) {
  const { document, access, submit } = useSectionMutation(SETTINGS_SECTION);
  const readOnly = access !== 'editing';

  const save = async (
    values: Record<string, unknown>,
  ): Promise<FormSubmissionResult> => {
    if (document === undefined) return { success: false };
    const name = text(values.name);
    const description = text(values.description);
    const { description: _previous, ...rest } = document;
    const message = refusal(
      await submit({
        ...rest,
        name,
        ...(description === '' ? {} : { description }),
      }),
    );
    return message === undefined
      ? { success: true }
      : { success: false, formErrors: [message] };
  };

  return (
    <>
      <Heading level="h2" tabIndex={-1} data-canvas-heading="">
        Protocol settings
      </Heading>
      {access === 'readOnly' && (
        <Alert variant="warning" className="mb-4">
          The protocol was saved in another window, so it cannot be changed
          here. Reload this page to edit it.
        </Alert>
      )}
      {document === undefined ? (
        <Paragraph>Reading the protocol…</Paragraph>
      ) : (
        <Form onSubmit={save} className="flex flex-col gap-4">
          <ReportUnsaved
            savedName={text(document.name)}
            savedDescription={text(document.description)}
            onUnsavedChange={onUnsavedChange}
          />
          <FieldsDisabled disabled={readOnly}>
            <Field
              name="name"
              label="Protocol name"
              component={InputField}
              initialValue={
                typeof document.name === 'string' ? document.name : ''
              }
              required
            />
            <Field
              name="description"
              label="Description"
              component={TextAreaField}
              initialValue={
                typeof document.description === 'string'
                  ? document.description
                  : ''
              }
            />
          </FieldsDisabled>
          <div className="flex justify-end">
            <SubmitButton disabled={readOnly}>Save settings</SubmitButton>
          </div>
        </Form>
      )}
    </>
  );
}
