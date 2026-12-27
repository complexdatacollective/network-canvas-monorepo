import { Eye, Loader2, Settings } from 'lucide-react';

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

import type { EditorPreview } from '../host/editorHost.ts';
import {
  PreviewSettings,
  usePreviewStartsEmptyReason,
} from './PreviewControls.tsx';
import type { PreviewStart } from './previewStart.ts';

const messages = defineMessages({
  preview: {
    id: 'protocolBuilder.preview.controls.preview',
    defaultMessage: 'Preview',
    description:
      'Label of the button that opens a preview of the interview in a new window. In the stage editor the preview starts at the stage being edited, and elsewhere it starts at the first stage. Preview is the action here.',
  },
  openingPreview: {
    id: 'protocolBuilder.preview.controls.openingPreview',
    defaultMessage: 'Opening preview…',
    description:
      'Label of the Preview button while the preview window is being opened. Replaces the label Preview for a moment.',
  },
  previewSettings: {
    id: 'protocolBuilder.preview.controls.previewSettings',
    defaultMessage: 'Preview settings',
    description:
      'Accessible name of the icon button next to the Preview button that opens the preview settings; read only by screen readers.',
  },
});

type PreviewToolbarGroupProps = Readonly<{
  /** A prop, as in `PreviewSettings`. */
  preview: EditorPreview;
  /** What the preview would launch, or undefined while that is not known. */
  start: PreviewStart | undefined;
  isOpening: boolean;
  /**
   * Why the interview cannot be previewed now, or undefined while the host
   * knows of no reason. The button stays in the toolbar's focus order and says
   * why, in its tooltip and its description.
   */
  unavailableReason: string | undefined;
  /** Whether that is only that the first check has not finished yet. */
  isChecking?: boolean;
  onPreview: () => void;
  /** The accessible name of the button, when it says more than “Preview”. */
  label?: string | undefined;
  /** See `PreviewSettings`. */
  switchesAtEnd?: boolean;
  ref?: ToolbarGroupProps['ref'];
}>;

/**
 * The toolbar group that previews the interview: the Preview button, and the
 * button beside it that opens the preview settings.
 */
function PreviewToolbarGroup({
  preview,
  start,
  isOpening,
  unavailableReason,
  isChecking = false,
  onPreview,
  label,
  switchesAtEnd = false,
  ref,
}: PreviewToolbarGroupProps) {
  const intl = useAppIntl();
  const startsEmptyReason = usePreviewStartsEmptyReason(preview, start);
  const reason = unavailableReason ?? startsEmptyReason;

  return (
    <ToolbarGroup ref={ref} aria-label="Preview actions" joined>
      <ToolbarButton
        key="preview"
        variant="default"
        color="secondary"
        collapsible
        // The walkthrough's Preview step points at this button.
        data-walkthrough-control="preview"
        aria-label={isOpening ? undefined : label}
        disabled={isOpening || reason !== undefined}
        tooltip={isOpening ? undefined : reason}
        // The button is unavailable during the check, and looks it only when
        // the check takes long enough to notice: it would blink otherwise, each
        // time that a stage is opened.
        className={isChecking ? 'delay-500' : undefined}
        icon={
          isOpening ? <Loader2 className="motion-safe:animate-spin" /> : <Eye />
        }
        onClick={onPreview}
      >
        {intl.formatMessage(
          isOpening ? messages.openingPreview : messages.preview,
        )}
      </ToolbarButton>
      <ToolbarPopover
        key="settings"
        contentProps={{
          side: 'top',
          align: 'start',
          className: switchesAtEnd ? 'max-w-sm' : undefined,
        }}
        trigger={
          <ToolbarIconButton
            aria-label={intl.formatMessage(messages.previewSettings)}
            variant="default"
            color="secondary"
            icon={<Settings />}
          />
        }
      >
        <PreviewSettings
          preview={preview}
          start={start}
          switchesAtEnd={switchesAtEnd}
        />
      </ToolbarPopover>
    </ToolbarGroup>
  );
}

export default defineToolbarChild(PreviewToolbarGroup);
