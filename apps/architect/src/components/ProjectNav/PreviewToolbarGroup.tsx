import { Eye, Loader2, Settings } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import {
  defineToolbarChild,
  ToolbarButton,
  ToolbarGroup,
  ToolbarIconButton,
  ToolbarPopover,
  type ToolbarButtonProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { useAppDispatch } from '~/ducks/hooks';
import {
  getPreviewRespectSkipLogic,
  getPreviewUseSyntheticData,
  setPreviewRespectSkipLogic,
  setPreviewUseSyntheticData,
} from '~/ducks/modules/app';

const messages = defineMessages({
  preview: {
    id: 'architect.projectNav.stageEditorNav.preview',
    defaultMessage: 'Preview',
    description:
      'Label of the toolbar button that opens a preview of the interview in a new window. In the stage editor the preview starts at the stage being edited, and on the Stages page it starts at the first stage. Preview is the action here.',
  },
  openingPreview: {
    id: 'architect.chrome.stageEditor.stageEditor.openingPreview',
    defaultMessage: 'Opening preview…',
    description:
      'Label of the Preview button in the toolbar while the preview window is being opened. Replaces the label Preview for a moment.',
  },
  previewSettings: {
    id: 'architect.projectNav.stageEditorNav.previewSettings',
    defaultMessage: 'Preview settings',
    description:
      'Accessible name of the icon button next to the Preview button that opens the preview settings; read only by screen readers.',
  },
  startPreviewWithExampleData: {
    id: 'architect.stageEditor.stageEditor.startPreviewWithExampleData',
    defaultMessage: 'Start preview with example data',
    description:
      'Label of a toggle in the preview settings of the toolbar. When on, the preview begins with generated example data (nodes and edges) instead of an empty network.',
  },
  respectSkipLogic: {
    id: 'architect.stageEditor.stageEditor.respectSkipLogic',
    defaultMessage: 'Respect skip logic',
    description:
      "Label of a toggle in the preview settings of the toolbar. When on, the preview applies the protocol's skip logic and so may skip stages, as a real interview would.",
  },
});

const previewButtonClassName =
  'bg-slate-blue! text-white! ui-enabled:hover:bg-slate-blue! ui-enabled:hover:text-white!';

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
  onPreview,
  ref,
}: PreviewControlProps) {
  const reasonId = useId();
  const button = (
    <ToolbarButton
      ref={ref}
      className={`${previewButtonClassName} relative rounded-e-none! focus-visible:z-10`}
      // The walkthrough's Preview step points at this button.
      data-walkthrough-control="preview"
      disabled={isOpening || unavailableReason !== undefined}
      aria-describedby={unavailableReason === undefined ? undefined : reasonId}
      icon={isOpening ? <Loader2 className="animate-spin" /> : <Eye />}
      onClick={onPreview}
    >
      {label}
      {/* The description only: a hidden element is left out of the name. */}
      {unavailableReason !== undefined && (
        <span hidden id={reasonId}>
          {unavailableReason}
        </span>
      )}
    </ToolbarButton>
  );
  if (unavailableReason === undefined) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{unavailableReason}</TooltipContent>
    </Tooltip>
  );
});

function PreviewOptions() {
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const useSyntheticData = useSelector(getPreviewUseSyntheticData);
  const respectSkipLogic = useSelector(getPreviewRespectSkipLogic);

  // A `<label>` cannot name either of these: `ToggleField` renders a bare
  // `<button role="switch">`, and a button's accessible name never comes from
  // an associated label the way an `<input>`'s does. Each is pointed at its own
  // text explicitly instead.
  return (
    <div className="flex flex-col gap-3">
      <ToggleOption
        label={intl.formatMessage(messages.startPreviewWithExampleData)}
        value={useSyntheticData}
        onChange={(next) => dispatch(setPreviewUseSyntheticData(next))}
      />
      <ToggleOption
        label={intl.formatMessage(messages.respectSkipLogic)}
        value={respectSkipLogic}
        onChange={(next) => dispatch(setPreviewRespectSkipLogic(next))}
      />
    </div>
  );
}

function ToggleOption({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}>) {
  const labelId = useId();

  return (
    <div className="flex items-center gap-3">
      <ToggleField
        aria-labelledby={labelId}
        value={value}
        onChange={(checked) => onChange(!!checked)}
      />
      <span id={labelId} className="text-sm">
        {label}
      </span>
    </div>
  );
}

type PreviewToolbarGroupOptions = {
  isOpening: boolean;
  /** Why the interview cannot be previewed now, or undefined while it can. */
  unavailableReason: string | undefined;
  onPreview: () => void;
};

/**
 * The toolbar group that previews the interview: the Preview button, and the
 * button beside it that opens the preview settings.
 */
export function usePreviewToolbarGroup({
  isOpening,
  unavailableReason,
  onPreview,
}: PreviewToolbarGroupOptions) {
  const intl = useAppIntl();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return useMemo(
    () => (
      <ToolbarGroup
        key="preview"
        aria-label={'Preview actions'}
        className="gap-[0.16em]"
      >
        <PreviewControl
          key="preview"
          isOpening={isOpening}
          label={intl.formatMessage(
            isOpening ? messages.openingPreview : messages.preview,
          )}
          unavailableReason={isOpening ? undefined : unavailableReason}
          onPreview={onPreview}
        />
        <ToolbarPopover
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          contentProps={{ side: 'top', align: 'end' }}
          trigger={
            <ToolbarIconButton
              aria-label={intl.formatMessage(messages.previewSettings)}
              className={`${previewButtonClassName} relative rounded-s-none! focus-visible:z-10 [&>.lucide]:-translate-x-0.5 rtl:[&>.lucide]:translate-x-0.5`}
              icon={<Settings />}
            />
          }
        >
          <PreviewOptions />
        </ToolbarPopover>
      </ToolbarGroup>
    ),
    [intl, isOpening, onPreview, settingsOpen, unavailableReason],
  );
}
