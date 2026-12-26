'use client';

import { Eye, Loader2, Settings } from 'lucide-react';
import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  defineToolbarChild,
  ToolbarButton,
  ToolbarGroup,
  type ToolbarGroupProps,
  ToolbarIconButton,
  ToolbarPopover,
} from '@codaco/fresco-ui/SegmentedToolbar';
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

const messages = defineMessages({
  olderSchema: {
    id: 'fresco.PreviewControls.olderSchema',
    defaultMessage:
      'This version uses schema {schema, number}. A preview is only available for schema {current, number}.',
    description:
      'Reason why the Preview button is unavailable for a version of a protocol that is stored in an older protocol format.',
  },
  noStages: {
    id: 'fresco.PreviewControls.noStages',
    defaultMessage: 'Add a stage to the protocol before you preview it.',
    description:
      'Reason why the Preview button is unavailable for a protocol that has no stages.',
  },
});

/** Opens the protocol as an interview, from the open stage when there is one. */
function PreviewControls({ ref }: { ref?: ToolbarGroupProps['ref'] }) {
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
    return startsEmptyReason ?? undefined;
  };
  const settings = intl.formatMessage(previewControlMessages.previewSettings);

  return (
    <ToolbarGroup
      ref={ref}
      aria-label={intl.formatMessage(previewControlMessages.preview)}
      joined
    >
      <ToolbarButton
        key="preview"
        variant="default"
        color="secondary"
        collapsible
        // The walkthrough of a stage points at this button.
        data-walkthrough-control="preview"
        aria-label={isOpening ? undefined : pageSource?.label}
        disabled={isOpening || unavailable() !== undefined}
        tooltip={isOpening ? undefined : unavailable()}
        icon={
          isOpening ? <Loader2 className="motion-safe:animate-spin" /> : <Eye />
        }
        onClick={() => void openPreview()}
      >
        {intl.formatMessage(
          isOpening
            ? previewControlMessages.openingPreview
            : previewControlMessages.preview,
        )}
      </ToolbarButton>
      <ToolbarPopover
        key="settings"
        contentProps={{ side: 'top', align: 'start', className: 'max-w-sm' }}
        trigger={
          <ToolbarIconButton
            aria-label={settings}
            variant="default"
            color="secondary"
            icon={<Settings />}
          />
        }
      >
        <PreviewSettings preview={preview} start={start} switchesAtEnd />
      </ToolbarPopover>
    </ToolbarGroup>
  );
}

export default defineToolbarChild(PreviewControls);
