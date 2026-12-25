'use client';

import { Download } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { saveBlob } from '@codaco/fresco-ui/utils/saveBlob';
import CopyButton from '@codaco/protocol-builder/display/CopyButton';
import { useStageDraftStore } from '@codaco/protocol-builder/form/stageDraftStore';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';

const messages = defineMessages({
  copy: {
    id: 'fresco.StageCopyActions.copy',
    defaultMessage: 'Copy the stage',
    description:
      'Button that copies the content of an open stage, with the changes that were not saved, to the clipboard as JSON.',
  },
  download: {
    id: 'fresco.StageCopyActions.download',
    defaultMessage: 'Download the stage',
    description:
      'Button that downloads the content of an open stage, with the changes that were not saved, as a JSON file.',
  },
  fileName: {
    id: 'fresco.StageCopyActions.fileName',
    defaultMessage: 'Stage',
    description:
      'Name of the downloaded JSON file that contains a stage, used when the stage has no name.',
  },
  fileType: {
    id: 'fresco.StageCopyActions.fileType',
    defaultMessage: 'JSON file',
    description:
      'Type of the file that contains a stage, shown by the browser in the window where the person chooses a place for the file.',
  },
});

/** Lets a person keep an open stage, with changes that cannot be saved now. */
export default function StageCopyActions() {
  const intl = useAppIntl();
  const { reportError } = useEditorHost();
  const draft = useStageDraftStore();
  // A new value each time that the form changes, for the text to be copied.
  useFormStore((state) => state);
  if (draft === undefined) return null;

  const { stage, codebook, interfaceText } = draft.getSnapshot();
  const content = JSON.stringify({ stage, codebook, interfaceText }, null, 2);
  const label = typeof stage.label === 'string' ? stage.label.trim() : '';
  const fileName = label.replace(/[\\/:*?"<>|]+/g, ' ').trim();

  return (
    <>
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
    </>
  );
}
