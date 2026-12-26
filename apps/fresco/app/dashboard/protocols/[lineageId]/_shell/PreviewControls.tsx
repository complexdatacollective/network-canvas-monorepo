'use client';

import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  defineToolbarChild,
  type ToolbarGroupProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import PreviewToolbarGroup from '@codaco/protocol-builder/preview/PreviewToolbarGroup';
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
    return undefined;
  };

  return (
    <PreviewToolbarGroup
      ref={ref}
      preview={preview}
      start={start}
      isOpening={isOpening}
      unavailableReason={unavailable()}
      onPreview={() => void openPreview()}
      label={pageSource?.label}
      switchesAtEnd
    />
  );
}

export default defineToolbarChild(PreviewControls);
