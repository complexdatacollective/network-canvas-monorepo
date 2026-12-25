'use client';

import { Eye, Settings2 } from 'lucide-react';
import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  previewControlMessages,
  PreviewSettings,
  usePreviewStartsEmptyReason,
} from '@codaco/protocol-builder/preview/PreviewControls';
import { usePreviewLauncher } from '@codaco/protocol-builder/preview/usePreviewLauncher';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';

import { usePreviewSourceSlot } from './PageSlots';
import { useProtocol } from './ProtocolContext';
import ReasonButton from './ReasonButton';

const messages = defineMessages({
  olderSchema: {
    id: 'fresco.PreviewButton.olderSchema',
    defaultMessage:
      'This version uses schema {schema, number}. A preview is only available for schema {current, number}.',
    description:
      'Reason why the Preview button is unavailable for a version of a protocol that is stored in an older protocol format.',
  },
  noStages: {
    id: 'fresco.PreviewButton.noStages',
    defaultMessage: 'Add a stage to the protocol before you preview it.',
    description:
      'Reason why the Preview button is unavailable for a protocol that has no stages.',
  },
  opening: {
    id: 'fresco.PreviewButton.opening',
    defaultMessage: 'The preview is being opened.',
    description:
      'Reason why the Preview button is unavailable for a moment after it was pressed.',
  },
});

/** Opens the protocol as an interview, from the open stage when there is one. */
export default function PreviewButton() {
  const intl = useAppIntl();
  const { preview } = useEditorHost();
  const { protocol, version } = useProtocol();
  const pageSource = usePreviewSourceSlot();
  const { isOpening, preview: openPreview } = usePreviewLauncher(
    () =>
      pageSource?.read() ??
      (protocol === null ? undefined : { protocol, startStage: 0 }),
  );
  const start = useMemo(() => {
    if (pageSource !== null) return pageSource.start;
    return protocol === null ? undefined : { protocol, stageIndex: 0 };
  }, [pageSource, protocol]);
  const startsEmptyReason = usePreviewStartsEmptyReason(preview, start);

  const unavailable = () => {
    if (protocol === null) {
      return intl.formatMessage(messages.olderSchema, {
        schema: version?.schemaVersion ?? 0,
        current: CURRENT_SCHEMA_VERSION,
      });
    }
    if (pageSource === null && protocol.stages.length === 0) {
      return intl.formatMessage(messages.noStages);
    }
    if (isOpening) return intl.formatMessage(messages.opening);
    return startsEmptyReason ?? null;
  };

  return (
    <div
      role="group"
      aria-label={intl.formatMessage(previewControlMessages.preview)}
      className="flex"
    >
      <ReasonButton
        size="sm"
        icon={<Eye />}
        // The walkthrough of a stage points at this button.
        data-walkthrough-control="preview"
        aria-label={pageSource?.label}
        unavailable={unavailable()}
        onClick={() => void openPreview()}
        className="h-10 min-w-0 flex-1 rounded-e-none [@media(max-height:800px)]:h-9"
      >
        {intl.formatMessage(previewControlMessages.preview)}
      </ReasonButton>
      <Popover>
        <PopoverTrigger
          render={
            <IconButton
              size="sm"
              icon={<Settings2 />}
              aria-label={intl.formatMessage(
                previewControlMessages.previewSettings,
              )}
              className="border-surface size-10 shrink-0 rounded-s-none border-s-2 [@media(max-height:800px)]:size-9"
            />
          }
        />
        <PopoverContent
          aria-label={intl.formatMessage(
            previewControlMessages.previewSettings,
          )}
          align="end"
          className="max-w-sm"
        >
          <PreviewSettings preview={preview} start={start} switchesAtEnd />
        </PopoverContent>
      </Popover>
    </div>
  );
}
