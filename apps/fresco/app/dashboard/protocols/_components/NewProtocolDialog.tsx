'use client';

import { Suspense, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import CreateDialog from '@codaco/protocol-builder/protocolFile/NewProtocolDialog';
import {
  createBlankProtocol,
  createProtocolFromTemplate,
} from '~/actions/createProtocol';
import type { Template } from '~/lib/protocol-templates/templates';

import ProtocolEditorProviders from '../[lineageId]/_shell/ProtocolEditorProviders';

const messages = defineMessages({
  title: {
    id: 'fresco.NewProtocolDialog.title',
    defaultMessage: 'New protocol',
    description:
      'Title of the dialog that asks for the name and the languages of a new protocol.',
  },
  fromTemplate: {
    id: 'fresco.NewProtocolDialog.fromTemplate',
    defaultMessage: 'New protocol from “{template}”',
    description:
      'Title of the dialog that asks for the name of a new protocol that starts as a copy of a template. template is the name of the template.',
  },
});

type NewProtocolDialogProps = Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Without one, the protocol is empty. */
  template?: Pick<Template, 'id' | 'name'>;
  onCreated: (lineageId: string) => void;
}>;

/** Asks what a new protocol needs, and creates it. */
export default function NewProtocolDialog({
  open,
  onOpenChange,
  template,
  onCreated,
}: NewProtocolDialogProps) {
  const intl = useAppIntl();
  // It stays after the first use, so that it can close and return the focus.
  const [wasOpen, setWasOpen] = useState(open);
  if (open && !wasOpen) setWasOpen(true);
  if (!wasOpen) return null;

  const created = (lineageId: string) => {
    onOpenChange(false);
    onCreated(lineageId);
  };
  return (
    <Suspense fallback={null}>
      <ProtocolEditorProviders>
        {template ? (
          // A new form for each template, with its name.
          <CreateDialog
            key={template.id}
            open={open}
            onOpenChange={onOpenChange}
            title={intl.formatMessage(messages.fromTemplate, {
              template: template.name,
            })}
            initialName={template.name}
            chooseLanguages={false}
            onCreate={async ({ name }) => {
              const outcome = await createProtocolFromTemplate({
                templateId: template.id,
                name,
              });
              if (outcome.status !== 'created') {
                throw new Error(`Not created: ${outcome.status}`);
              }
              created(outcome.lineageId);
            }}
          />
        ) : (
          <CreateDialog
            open={open}
            onOpenChange={onOpenChange}
            title={intl.formatMessage(messages.title)}
            onCreate={async ({ name, locales, defaultLocale }) => {
              const { lineageId } = await createBlankProtocol({
                name,
                locales: [...locales],
                defaultLocale,
              });
              created(lineageId);
            }}
          />
        )}
      </ProtocolEditorProviders>
    </Suspense>
  );
}
