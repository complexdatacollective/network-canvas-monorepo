import { createElement, useCallback, useState } from 'react';
import { useSelector } from 'react-redux';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppErrorMessage, AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useSingleFlight } from '@codaco/protocol-builder/stagePage/useSingleFlight';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  getPreviewEarlierStageData,
  getPreviewRespectSkipLogic,
  getPreviewUseSyntheticData,
} from '~/ducks/modules/app';
import { toSubmissionError } from '~/i18n/submissionErrors';
import { reportError } from '~/utils/reportError';

import { launchPreview } from './launchPreview';

const messages = defineMessages({
  oK: {
    id: 'architect.stageEditor.stageEditorChrome.oK',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog shown when the interview preview cannot open, because the browser blocked its window or opening it failed.',
  },
  previewPopupBlocked: {
    id: 'architect.stageEditor.stageEditor.previewPopupBlocked',
    defaultMessage: 'Preview popup blocked',
    description:
      'Title of the dialog shown when the browser blocked the new window that the preview opens in.',
  },
  yourBrowserBlockedThePreviewPopup: {
    id: 'architect.stageEditor.stageEditor.yourBrowserBlockedThePreviewPopup',
    defaultMessage:
      'Your browser blocked the preview popup. Allow popups for this site, then click Preview again.',
    description:
      'Body of the Preview popup blocked dialog. Tells the researcher to allow popups for this site and press the Preview button in the toolbar again.',
  },
  previewFailed: {
    id: 'architect.stageEditor.stageEditor.previewFailed',
    defaultMessage: 'Preview Failed',
    description:
      'Title of the error dialog shown when opening the preview window failed unexpectedly.',
  },
  failedToOpenPreview: {
    id: 'architect.stageEditor.stageEditor.failedToOpenPreview',
    defaultMessage: 'Failed to open preview',
    description:
      'Fallback body of the Preview Failed dialog, used when the error gives no more specific reason that could be shown instead.',
  },
});

type PreviewTarget = {
  protocol: CurrentProtocol;
  startStage: number;
};

/**
 * Opens the interview preview with the researcher's preview options, and
 * explains a window the browser blocked or that failed to open.
 *
 * `resolveTarget` decides what is previewed at the moment of the click, and
 * may refuse with `undefined`. Guarded by a latch of its own rather than by the
 * button's `disabled`: two clicks in one tick would open two windows.
 */
export function usePreviewLauncher(
  resolveTarget: () => Promise<PreviewTarget | undefined>,
) {
  const { openDialog } = useDialog();
  const useSyntheticData = useSelector(getPreviewUseSyntheticData);
  const earlierStageData = useSelector(getPreviewEarlierStageData);
  const respectSkipLogic = useSelector(getPreviewRespectSkipLogic);
  const [isOpening, setIsOpening] = useState(false);

  const run = useCallback(async () => {
    const target = await resolveTarget();
    if (target === undefined) return;

    setIsOpening(true);
    try {
      const launched = await launchPreview({
        protocol: target.protocol,
        startStage: target.startStage,
        useSyntheticData,
        earlierStageData,
        respectSkipLogic,
      });
      if (launched.kind === 'popup-blocked') {
        void openDialog({
          type: 'acknowledge',
          intent: 'info',
          title: createElement(AppMessage, {
            message: messages.previewPopupBlocked,
          }),
          description: createElement(AppMessage, {
            message: messages.yourBrowserBlockedThePreviewPopup,
          }),
          actions: {
            primary: {
              label: createElement(AppMessage, { message: messages.oK }),
              value: true,
            },
          },
        });
      }
    } catch (error) {
      reportError(error);
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: createElement(AppMessage, { message: messages.previewFailed }),
        description: createElement(AppErrorMessage, {
          error: toSubmissionError(error, messages.failedToOpenPreview),
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.oK }),
            value: true,
          },
        },
      });
    } finally {
      setIsOpening(false);
    }
  }, [
    earlierStageData,
    openDialog,
    resolveTarget,
    respectSkipLogic,
    useSyntheticData,
  ]);

  return { preview: useSingleFlight(run), isOpening };
}
