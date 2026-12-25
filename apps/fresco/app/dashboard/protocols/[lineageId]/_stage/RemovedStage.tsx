'use client';

import { Download } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { saveBlob } from '@codaco/fresco-ui/utils/saveBlob';
import CopyButton from '@codaco/protocol-builder/display/CopyButton';
import { useStageDraftStore } from '@codaco/protocol-builder/form/stageDraftStore';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';

const messages = defineMessages({
  title: {
    id: 'fresco.RemovedStage.title',
    defaultMessage: 'Another person removed this stage',
    description:
      'Title of the notice above an open stage that another person removed from the protocol while it had changes that were not saved.',
  },
  description: {
    id: 'fresco.RemovedStage.description',
    defaultMessage:
      'Your changes cannot be saved, because the protocol no longer contains this stage. To keep them, copy or download the stage before you leave this page.',
    description:
      'Body of the notice above an open stage that another person removed from the protocol while it had changes that were not saved.',
  },
  copy: {
    id: 'fresco.RemovedStage.copy',
    defaultMessage: 'Copy the stage',
    description:
      'Button that copies the content of a removed stage, with the changes that were not saved, to the clipboard as JSON.',
  },
  download: {
    id: 'fresco.RemovedStage.download',
    defaultMessage: 'Download the stage',
    description:
      'Button that downloads the content of a removed stage, with the changes that were not saved, as a JSON file.',
  },
  fileName: {
    id: 'fresco.RemovedStage.fileName',
    defaultMessage: 'Stage',
    description:
      'Name of the downloaded JSON file that contains a removed stage, used when the stage has no name.',
  },
  fileType: {
    id: 'fresco.RemovedStage.fileType',
    defaultMessage: 'JSON file',
    description:
      'Type of the file that contains a removed stage, shown by the browser in the window where the person chooses a place for the file.',
  },
});

/** Lets a person keep changes that can no longer be saved. */
export default function RemovedStage() {
  const intl = useAppIntl();
  const titleId = useId();
  const notice = useRef<HTMLDivElement>(null);
  const { reportError } = useEditorHost();
  const draft = useStageDraftStore();
  // A new value each time that the form changes, for the text to be copied.
  useFormStore((state) => state);
  // The person can be anywhere in a long form when the stage is removed.
  useEffect(() => {
    notice.current?.scrollIntoView({ block: 'center' });
  }, []);
  if (draft === undefined) return null;

  const { stage, codebook, interfaceText } = draft.getSnapshot();
  const content = JSON.stringify({ stage, codebook, interfaceText }, null, 2);
  const label = typeof stage.label === 'string' ? stage.label.trim() : '';
  const fileName = label.replace(/[\\/:*?"<>|]+/g, ' ').trim();

  return (
    <Alert
      ref={notice}
      variant="warning"
      role="alert"
      aria-labelledby={titleId}
    >
      <AlertTitle id={titleId}>{intl.formatMessage(messages.title)}</AlertTitle>
      <AlertDescription>
        {intl.formatMessage(messages.description)}
      </AlertDescription>
      <div className="mt-4 flex flex-wrap gap-3">
        <CopyButton
          size="sm"
          value={content}
          label={intl.formatMessage(messages.copy)}
          onCopyError={(error) => reportError(error, 'copyRemovedStage')}
        />
        <Button
          size="sm"
          icon={<Download aria-hidden />}
          onClick={() =>
            void saveBlob(
              new Blob([content], { type: 'application/json' }),
              `${fileName || intl.formatMessage(messages.fileName)}.json`,
              {
                description: intl.formatMessage(messages.fileType),
                mimeType: 'application/json',
                extension: '.json',
              },
            )
          }
        >
          {intl.formatMessage(messages.download)}
        </Button>
      </div>
    </Alert>
  );
}
