import { Eye, Loader2, Settings } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  defineToolbarChild,
  ToolbarButton,
  ToolbarGroup,
  ToolbarIconButton,
  ToolbarPopover,
  type ToolbarButtonProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  previewControlMessages,
  PreviewSettings,
  usePreviewStartsEmptyReason,
} from '@codaco/protocol-builder/preview/PreviewControls';
import type { PreviewStart } from '@codaco/protocol-builder/preview/previewStart';

type PreviewControlProps = {
  label: string;
  isOpening: boolean;
  /**
   * Why the interview cannot be previewed now, or undefined while it can.
   * Shown as the button's tooltip, and read as its description, so that a
   * keyboard or screen-reader user who reaches the unavailable button hears it
   * too.
   */
  unavailableReason: string | undefined;
  isChecking: boolean;
  onPreview: () => void;
  ref?: ToolbarButtonProps['ref'];
};

/**
 * The Preview button. While the interview cannot be previewed it stays in the
 * toolbar's focus order (`aria-disabled`), and says why.
 */
const PreviewControl = defineToolbarChild(function PreviewControl({
  label,
  isOpening,
  unavailableReason,
  isChecking,
  onPreview,
  ref,
}: PreviewControlProps) {
  return (
    <ToolbarButton
      ref={ref}
      variant="default"
      color="secondary"
      collapsible
      // The walkthrough's Preview step points at this button.
      data-walkthrough-control="preview"
      disabled={isOpening || unavailableReason !== undefined}
      tooltip={unavailableReason}
      // The button is unavailable during the check, and looks it only when the
      // check takes long enough to notice: it would blink otherwise, each time
      // that a stage is opened.
      className={isChecking ? 'delay-500' : undefined}
      icon={isOpening ? <Loader2 className="animate-spin" /> : <Eye />}
      onClick={onPreview}
    >
      {label}
    </ToolbarButton>
  );
});

type PreviewToolbarGroupOptions = {
  isOpening: boolean;
  /** Why the interview cannot be previewed now, or undefined while it can. */
  unavailableReason: string | undefined;
  /** Whether that is only that the first check has not finished yet. */
  isChecking?: boolean;
  /** What the preview would launch, or undefined while that is not known. */
  start: PreviewStart | undefined;
  onPreview: () => void;
};

/**
 * The toolbar group that previews the interview: the Preview button, and the
 * button beside it that opens the preview settings.
 */
export function usePreviewToolbarGroup({
  isOpening,
  unavailableReason,
  isChecking = false,
  start,
  onPreview,
}: PreviewToolbarGroupOptions) {
  const intl = useAppIntl();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { preview } = useEditorHost();
  const startsEmptyReason = usePreviewStartsEmptyReason(preview, start);
  const reason = unavailableReason ?? startsEmptyReason;

  return useMemo(
    () => (
      <ToolbarGroup key="preview" aria-label="Preview actions" joined>
        <PreviewControl
          key="preview"
          isOpening={isOpening}
          label={intl.formatMessage(
            isOpening
              ? previewControlMessages.openingPreview
              : previewControlMessages.preview,
          )}
          unavailableReason={isOpening ? undefined : reason}
          isChecking={isChecking}
          onPreview={onPreview}
        />
        <ToolbarPopover
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          contentProps={{ side: 'top', align: 'start' }}
          trigger={
            <ToolbarIconButton
              aria-label={intl.formatMessage(
                previewControlMessages.previewSettings,
              )}
              variant="default"
              color="secondary"
              icon={<Settings />}
            />
          }
        >
          <PreviewSettings preview={preview} start={start} />
        </ToolbarPopover>
      </ToolbarGroup>
    ),
    [
      intl,
      isChecking,
      isOpening,
      onPreview,
      preview,
      reason,
      settingsOpen,
      start,
    ],
  );
}
