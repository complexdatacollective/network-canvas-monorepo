'use client';

import { useId } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Field from '@codaco/fresco-ui/form/Field/Field';
import RichSelectGroupField from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { Candidate } from '~/lib/protocol-import/findSimilar';

const messages = defineMessages({
  title: {
    id: 'fresco.ImportMatchDialog.title',
    defaultMessage:
      '{count, plural, =1 {This file resembles “{name}”} other {This file resembles # protocols}}',
    description:
      'Title of the dialog that asks how to import a protocol file that is similar to protocols that are stored already. count is the number of similar protocols; name is the name of the protocol when there is one.',
  },
  hash: {
    id: 'fresco.ImportMatchDialog.hash',
    defaultMessage:
      'The stages and the codebook in “{file}” are the same as in “{name}”, but other parts are different.',
    description:
      'Says why a protocol file is similar to a stored protocol. file is the name of the file; name is the name of the stored protocol.',
  },
  name: {
    id: 'fresco.ImportMatchDialog.name',
    defaultMessage:
      'The protocol in “{file}” has the same name as “{name}”, but its content is different.',
    description:
      'Says why a protocol file is similar to a stored protocol. file is the name of the file; name is the name of the stored protocol.',
  },
  resources: {
    id: 'fresco.ImportMatchDialog.resources',
    defaultMessage: '“{file}” contains some of the same resources as “{name}”.',
    description:
      'Says why a protocol file is similar to a stored protocol. Resources are the images, videos and other files of a protocol. file is the name of the file; name is the name of the stored protocol.',
  },
  question: {
    id: 'fresco.ImportMatchDialog.question',
    defaultMessage: 'How do you want to import it?',
    description:
      'Label of the two or more choices for a protocol file that is similar to protocols that are stored already.',
  },
  nextVersion: {
    id: 'fresco.ImportMatchDialog.nextVersion',
    defaultMessage: 'As the next version of “{name}”',
    description:
      'Choice for a protocol file that is similar to a stored protocol. It completes the question “How do you want to import it?”. name is the name of the stored protocol.',
  },
  nextVersionDescription: {
    id: 'fresco.ImportMatchDialog.nextVersionDescription',
    defaultMessage:
      'Version {version} is live. The file becomes the draft of this protocol. New interviews are not affected until you publish the draft. If the current draft has unpublished changes, they are saved as a separate protocol.',
    description:
      'Explains the choice to import a protocol file as the next version of a stored protocol. version is the number of the version that new interviews use.',
  },
  draftDescription: {
    id: 'fresco.ImportMatchDialog.draftDescription',
    defaultMessage:
      'This protocol has not been published. The file becomes its draft. If the current draft has unpublished changes, they are saved as a separate protocol.',
    description:
      'Explains the choice to import a protocol file as the draft of a stored protocol that was never published.',
  },
  separate: {
    id: 'fresco.ImportMatchDialog.separate',
    defaultMessage: 'As a separate protocol',
    description:
      'Choice for a protocol file that is similar to a stored protocol. It completes the question “How do you want to import it?”.',
  },
  separateDescription: {
    id: 'fresco.ImportMatchDialog.separateDescription',
    defaultMessage:
      'The new protocol has its own versions, participant link and interviews.',
    description:
      'Explains the choice to import a protocol file as a separate protocol.',
  },
  cannotBeSeparate: {
    id: 'fresco.ImportMatchDialog.cannotBeSeparate',
    defaultMessage:
      'This is not possible, because Fresco can store a schema 8 protocol with the same content only once.',
    description:
      'Explains why a protocol file cannot be imported as a separate protocol. Schema 8 is an older version of the protocol format.',
  },
  import: {
    id: 'fresco.ImportMatchDialog.import',
    defaultMessage: 'Import',
    description:
      'Button that imports a protocol file in the way that was chosen. A verb.',
  },
});

const SEPARATE = 'separate';

export type ImportChoice =
  | { kind: 'separate' }
  | { kind: 'nextVersion'; lineageId: string; name: string };

/** Asks what to do with a protocol file that is similar to stored protocols. */
export default function ImportMatchDialog({
  open,
  fileName,
  candidates,
  canBeSeparate,
  onChoose,
  onCancel,
  onExitComplete,
}: Readonly<{
  open: boolean;
  fileName: string;
  candidates: readonly Candidate[];
  canBeSeparate: boolean;
  onChoose: (choice: ImportChoice) => void;
  onCancel: () => void;
  onExitComplete?: () => void;
}>) {
  const intl = useAppIntl();
  const formId = useId();
  const [first] = candidates;

  return (
    <FormStoreProvider>
      <Dialog
        open={open}
        closeDialog={onCancel}
        onExitComplete={onExitComplete}
        title={intl.formatMessage(messages.title, {
          count: candidates.length,
          name: first?.name ?? '',
        })}
        footer={
          <>
            <Button onClick={onCancel}>
              {intl.formatMessage(commonMessages.cancel)}
            </Button>
            <SubmitButton form={formId}>
              {intl.formatMessage(messages.import)}
            </SubmitButton>
          </>
        }
      >
        {candidates.map(({ lineageId, name, reasons: [reason] }) => (
          <Paragraph key={lineageId} className="wrap-anywhere">
            {intl.formatMessage(messages[reason ?? 'name'], {
              file: fileName,
              name,
            })}
          </Paragraph>
        ))}
        <FormWithoutProvider
          id={formId}
          onSubmit={({ choice }) => {
            const chosen = candidates.find(
              ({ lineageId }) => lineageId === choice,
            );
            onChoose(
              chosen
                ? {
                    kind: 'nextVersion',
                    lineageId: chosen.lineageId,
                    name: chosen.name,
                  }
                : { kind: 'separate' },
            );
            return { success: true };
          }}
        >
          <Field
            name="choice"
            label={intl.formatMessage(messages.question)}
            component={RichSelectGroupField}
            initialValue={first?.lineageId ?? SEPARATE}
            required
            options={[
              ...candidates.map(({ lineageId, name, liveVersion }) => ({
                value: lineageId,
                label: intl.formatMessage(messages.nextVersion, { name }),
                description:
                  liveVersion === null
                    ? intl.formatMessage(messages.draftDescription)
                    : intl.formatMessage(messages.nextVersionDescription, {
                        version: liveVersion,
                      }),
              })),
              {
                value: SEPARATE,
                label: intl.formatMessage(messages.separate),
                description: intl.formatMessage(
                  canBeSeparate
                    ? messages.separateDescription
                    : messages.cannotBeSeparate,
                ),
                disabled: !canBeSeparate,
              },
            ]}
          />
        </FormWithoutProvider>
      </Dialog>
    </FormStoreProvider>
  );
}
