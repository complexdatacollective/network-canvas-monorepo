'use client';

import { Eye, Settings2 } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import type { PreviewOptions } from '@codaco/protocol-builder/host/editorHost';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';

import { usePreviewSourceSlot } from './PageSlots';
import { useProtocol } from './ProtocolContext';
import ReasonButton from './ReasonButton';

const messages = defineMessages({
  preview: {
    id: 'fresco.PreviewButton.preview',
    defaultMessage: 'Preview',
    description:
      'Button that opens a preview of the interview in a new window. Also the name of the group with that button and the button for its settings.',
  },
  settings: {
    id: 'fresco.PreviewButton.settings',
    defaultMessage: 'Preview settings',
    description:
      'Accessible name of the icon button beside Preview, and of the panel with the settings that it opens.',
  },
  attributes: {
    id: 'fresco.PreviewButton.attributes',
    defaultMessage: 'Generate example attributes for all entities',
    description:
      'Label of a switch in the preview settings. When it is on, the preview begins with example nodes and edges (entities) that have example values for all of their attributes.',
  },
  entities: {
    id: 'fresco.PreviewButton.entities',
    defaultMessage: 'Generate example entities',
    description:
      'Label of a switch in the preview settings. When it is on, the preview of a stage begins with the example nodes and edges (entities) that the stages before it would add.',
  },
  skipLogic: {
    id: 'fresco.PreviewButton.skipLogic',
    defaultMessage: 'Respect skip logic',
    description:
      'Label of a switch in the preview settings. When it is on, the preview applies the skip logic of the protocol, and so it can skip stages.',
  },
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
  blockedTitle: {
    id: 'fresco.PreviewButton.blockedTitle',
    defaultMessage: 'The preview window was blocked',
    description:
      'Title of the dialog shown when the browser did not allow the new window of the preview.',
  },
  blockedDescription: {
    id: 'fresco.PreviewButton.blockedDescription',
    defaultMessage:
      'Your browser did not open the window for the preview. Allow pop-up windows for this site, and then choose Preview again.',
    description:
      'Body of the dialog shown when the browser did not allow the new window of the preview.',
  },
  failedTitle: {
    id: 'fresco.PreviewButton.failedTitle',
    defaultMessage: 'The preview could not be opened',
    description:
      'Title of the dialog shown when a preview of the interview cannot start.',
  },
  failedDescription: {
    id: 'fresco.PreviewButton.failedDescription',
    defaultMessage: 'Something went wrong. Please try again.',
    description:
      'Body of the dialog shown when a preview of the interview cannot start and the cause is not known.',
  },
  ok: {
    id: 'fresco.PreviewButton.ok',
    defaultMessage: 'OK',
    description: 'Button that closes a dialog about the preview.',
  },
});

const Setting = ({
  label,
  value,
  disabled,
  onChange,
}: Readonly<{
  label: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}>) => {
  const labelId = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <span id={labelId}>{label}</span>
      <ToggleField
        aria-labelledby={labelId}
        value={value}
        disabled={disabled}
        onChange={(next) => onChange(next ?? false)}
      />
    </div>
  );
};

/** Opens the protocol as an interview, from the open stage when there is one. */
export default function PreviewButton() {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { preview, recordEvent } = useEditorHost();
  const { protocol, version } = useProtocol();
  const pageSource = usePreviewSourceSlot();
  const [isOpening, setIsOpening] = useState(false);
  const { subscribe, getSnapshot } = preview.options;
  const options = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const explain = (title: string, description: string) =>
    openDialog({
      type: 'acknowledge',
      intent: 'info',
      title,
      description,
      actions: {
        primary: { label: intl.formatMessage(messages.ok), value: true },
      },
    });

  const open = async () => {
    const target = pageSource === null ? protocol : await pageSource.read();
    if (target === null) return;
    if ('blocked' in target) {
      await explain(intl.formatMessage(messages.failedTitle), target.blocked);
      return;
    }
    const startStage =
      pageSource === null
        ? 0
        : target.stages.findIndex(({ id }) => id === pageSource.startStageId);
    const { kind } = await preview.open({
      protocol: target,
      startStage,
      ...options,
    });
    if (kind === 'popup-blocked') {
      await explain(
        intl.formatMessage(messages.blockedTitle),
        intl.formatMessage(messages.blockedDescription),
      );
      return;
    }
    recordEvent({
      name: 'protocol_previewed',
      useSyntheticData: options.useSyntheticData,
    });
  };

  const start = async () => {
    setIsOpening(true);
    try {
      await open();
    } catch {
      await explain(
        intl.formatMessage(messages.failedTitle),
        intl.formatMessage(messages.failedDescription),
      );
    } finally {
      setIsOpening(false);
    }
  };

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
    return isOpening ? intl.formatMessage(messages.opening) : null;
  };

  const isFirstStage =
    pageSource === null || protocol?.stages[0]?.id === pageSource.startStageId;
  const setOption = (change: Partial<PreviewOptions>) =>
    preview.setOptions(change);

  return (
    <div
      role="group"
      aria-label={intl.formatMessage(messages.preview)}
      className="flex"
    >
      <ReasonButton
        size="sm"
        icon={<Eye />}
        aria-label={pageSource?.label}
        unavailable={unavailable()}
        onClick={() => void start()}
        className="h-10 min-w-0 flex-1 rounded-e-none [@media(max-height:800px)]:h-9"
      >
        {intl.formatMessage(messages.preview)}
      </ReasonButton>
      <Popover>
        <PopoverTrigger
          render={
            <IconButton
              size="sm"
              icon={<Settings2 />}
              aria-label={intl.formatMessage(messages.settings)}
              className="border-surface size-10 shrink-0 rounded-s-none border-s-2 [@media(max-height:800px)]:size-9"
            />
          }
        />
        <PopoverContent
          aria-label={intl.formatMessage(messages.settings)}
          align="end"
          className="max-w-sm"
        >
          <div className="flex flex-col gap-4 text-sm">
            <Setting
              label={intl.formatMessage(messages.attributes)}
              value={options.useSyntheticData}
              onChange={(useSyntheticData) => setOption({ useSyntheticData })}
            />
            {!isFirstStage && (
              <Setting
                label={intl.formatMessage(messages.entities)}
                value={options.useSyntheticData || options.earlierStageData}
                disabled={options.useSyntheticData}
                onChange={(earlierStageData) => setOption({ earlierStageData })}
              />
            )}
            <Setting
              label={intl.formatMessage(messages.skipLogic)}
              value={options.respectSkipLogic}
              onChange={(respectSkipLogic) => setOption({ respectSkipLogic })}
            />
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
