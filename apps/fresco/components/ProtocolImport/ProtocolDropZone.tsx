'use client';

import { FileInput } from 'lucide-react';
import type { ReactNode } from 'react';
import { useDropzone } from 'react-dropzone';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';
import { PROTOCOL_EXTENSION } from '~/fresco.config';

const messages = defineMessages({
  drop: {
    id: 'fresco.ProtocolDropZone.drop',
    defaultMessage: 'Drop the file here to import it',
    description:
      'Shown over the page while a researcher drags a protocol file from the computer over it.',
  },
  wrongType: {
    id: 'fresco.ProtocolDropZone.wrongType',
    defaultMessage: 'This file was not imported',
    description:
      'Title of the notice shown when a researcher drops a file that is not a protocol file.',
  },
  wrongTypeDescription: {
    id: 'fresco.ProtocolDropZone.wrongTypeDescription',
    defaultMessage:
      'Fresco can import only {extension} files. “{file}” is a different type of file.',
    description:
      'Body of the notice shown when a researcher drops a file that is not a protocol file. extension is the file extension of a protocol file, which is not translated. file is the name of the file.',
  },
});

/**
 * Lets protocol files be dropped anywhere on the page that contains it.
 * `browse` opens the file chooser of the computer, for a button on the page.
 */
export default function ProtocolDropZone({
  onFilesAccepted,
  className,
  children,
}: Readonly<{
  onFilesAccepted: (files: File[]) => void;
  className?: string;
  children: (browse: () => void) => ReactNode;
}>) {
  const intl = useAppIntl();
  const { add } = useToast();
  const { getRootProps, getInputProps, isDragGlobal, open } = useDropzone({
    onDropAccepted: (files) => onFilesAccepted(files),
    onDropRejected: ([rejected]) => {
      if (!rejected) return;
      add({
        variant: 'destructive',
        title: intl.formatMessage(messages.wrongType),
        description: intl.formatMessage(messages.wrongTypeDescription, {
          extension: PROTOCOL_EXTENSION,
          file: rejected.file.name,
        }),
      });
    },
    accept: {
      'application/octet-stream': [PROTOCOL_EXTENSION],
      'application/zip': [PROTOCOL_EXTENSION],
    },
    noClick: true,
    noKeyboard: true,
  });

  return (
    <div className={className}>
      {/* `browse` opens it, from a button that has a name. */}
      <input {...getInputProps({ 'aria-hidden': true })} />
      {children(open)}
      {isDragGlobal && (
        <div
          {...getRootProps({ role: 'presentation' })}
          className="bg-background/90 fixed inset-0 z-50 p-4"
        >
          <div className="border-primary pointer-events-none flex size-full items-center justify-center rounded border-4 border-dashed p-6">
            <p className="font-heading flex items-center gap-3 text-center text-xl font-bold">
              <FileInput aria-hidden className="text-primary size-8 shrink-0" />
              {intl.formatMessage(messages.drop)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
