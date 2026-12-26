import { useId, useMemo, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import { cx } from '@codaco/fresco-ui/utils/cva';

import type { EditorPreview } from '../host/editorHost.ts';
import { startsWithNothingToShow, type PreviewStart } from './previewStart.ts';

export const previewControlMessages = defineMessages({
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

const messages = defineMessages({
  startPreviewWithExampleData: {
    id: 'protocolBuilder.preview.controls.startPreviewWithExampleData',
    defaultMessage: 'Generate example attributes for all entities',
    description:
      'Label of a toggle in the preview settings. When on, the preview begins with generated example nodes and edges (entities), with example values for all of their attributes, including those of the stage being previewed, instead of an empty network.',
  },
  fillInEarlierStages: {
    id: 'protocolBuilder.preview.controls.fillInEarlierStages',
    defaultMessage: 'Generate example entities',
    description:
      'Label of a toggle in the preview settings of the stage editor. When on, the preview of a stage begins with example nodes and edges (entities) that the stages before it would add, and the stage itself starts with nothing filled in. While "Generate example attributes for all entities" is on, this toggle is on and cannot be changed.',
  },
  previewStartsEmpty: {
    id: 'protocolBuilder.preview.controls.previewStartsEmpty',
    defaultMessage:
      'The stage that the preview starts at would be skipped, because there would be no nodes or edges for it to show. To preview it, turn on example entities or example attributes in the preview settings.',
    description:
      'Tooltip of the unavailable Preview button. The preview settings are opened by the button next to Preview.',
  },
  respectSkipLogic: {
    id: 'protocolBuilder.preview.controls.respectSkipLogic',
    defaultMessage: 'Respect skip logic',
    description:
      "Label of a toggle in the preview settings. When on, the preview applies the protocol's skip logic and so may skip stages, as a real interview would.",
  },
});

const usePreviewOptions = ({ options }: EditorPreview) =>
  useSyncExternalStore(
    options.subscribe,
    options.getSnapshot,
    options.getSnapshot,
  );

const isAtLaterStage = (start: PreviewStart | undefined) =>
  start === undefined || start.stageIndex > 0;

/**
 * Why the preview would have nothing to show at the stage that it starts at,
 * or undefined when it has something. `start` is undefined while it is not
 * known what the preview would launch.
 */
export function usePreviewStartsEmptyReason(
  preview: EditorPreview,
  start: PreviewStart | undefined,
): string | undefined {
  const intl = useAppIntl();
  const { useSyntheticData, earlierStageData } = usePreviewOptions(preview);
  // Example data for the earlier stages may or may not add what the stage
  // shows, so only a preview that would certainly start with no nodes or edges
  // is refused.
  const startsEmpty = useMemo(
    () =>
      start !== undefined &&
      !useSyntheticData &&
      !(earlierStageData && isAtLaterStage(start)) &&
      startsWithNothingToShow(start),
    [earlierStageData, start, useSyntheticData],
  );
  return startsEmpty
    ? intl.formatMessage(messages.previewStartsEmpty)
    : undefined;
}

/**
 * The preview settings, for a popover beside a Preview button. Takes the
 * host's preview as a prop, because a toolbar may show its popover outside the
 * `EditorHostProvider`.
 */
export function PreviewSettings({
  preview,
  start,
  switchesAtEnd = false,
}: Readonly<{
  preview: EditorPreview;
  /** What the preview would launch, or undefined while that is not known. */
  start: PreviewStart | undefined;
  /** Puts each switch after its label, at the end of the line. */
  switchesAtEnd?: boolean;
}>) {
  const intl = useAppIntl();
  const { useSyntheticData, earlierStageData, respectSkipLogic } =
    usePreviewOptions(preview);

  return (
    <div className={cx('flex flex-col', switchesAtEnd ? 'gap-4' : 'gap-3')}>
      <ToggleOption
        label={intl.formatMessage(messages.startPreviewWithExampleData)}
        value={useSyntheticData}
        switchAtEnd={switchesAtEnd}
        onChange={(next) => preview.setOptions({ useSyntheticData: next })}
      />
      {isAtLaterStage(start) && (
        <ToggleOption
          label={intl.formatMessage(messages.fillInEarlierStages)}
          // Example data for the whole interview fills in the earlier stages
          // too.
          value={useSyntheticData || earlierStageData}
          disabled={useSyntheticData}
          switchAtEnd={switchesAtEnd}
          onChange={(next) => preview.setOptions({ earlierStageData: next })}
        />
      )}
      <ToggleOption
        label={intl.formatMessage(messages.respectSkipLogic)}
        value={respectSkipLogic}
        switchAtEnd={switchesAtEnd}
        onChange={(next) => preview.setOptions({ respectSkipLogic: next })}
      />
    </div>
  );
}

function ToggleOption({
  label,
  value,
  disabled,
  switchAtEnd,
  onChange,
}: Readonly<{
  label: string;
  value: boolean;
  disabled?: boolean;
  switchAtEnd: boolean;
  onChange: (next: boolean) => void;
}>) {
  const labelId = useId();

  // A `<label>` cannot name this: `ToggleField` renders a bare
  // `<button role="switch">`, and a button's accessible name never comes from
  // an associated label the way an `<input>`'s does. It is pointed at its text
  // explicitly instead.
  return (
    <div
      className={cx(
        'flex items-center',
        switchAtEnd ? 'flex-row-reverse justify-between gap-4' : 'gap-3',
      )}
    >
      <ToggleField
        aria-labelledby={labelId}
        value={value}
        disabled={disabled}
        onChange={(checked) => onChange(!!checked)}
      />
      <span id={labelId} className="text-sm">
        {label}
      </span>
    </div>
  );
}
