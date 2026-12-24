import {
  createElement,
  useCallback,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  createMessageError,
  defineMessages,
  formatMessageError,
} from '@codaco/app-i18n/messages';
import {
  AppErrorMessage,
  AppMessage,
  useAppIntl,
} from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useSingleFlight } from '../stagePage/useSingleFlight.ts';

const messages = defineMessages({
  oK: {
    id: 'protocolBuilder.preview.launcher.oK',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog shown when the interview preview cannot open, because the browser blocked its window or opening it failed.',
  },
  previewPopupBlocked: {
    id: 'protocolBuilder.preview.launcher.previewPopupBlocked',
    defaultMessage: 'Preview popup blocked',
    description:
      'Title of the dialog shown when the browser blocked the new window that the preview opens in.',
  },
  yourBrowserBlockedThePreviewPopup: {
    id: 'protocolBuilder.preview.launcher.yourBrowserBlockedThePreviewPopup',
    defaultMessage:
      'Your browser blocked the preview popup. Allow popups for this site, then click Preview again.',
    description:
      'Body of the Preview popup blocked dialog. Tells the researcher to allow popups for this site and press the Preview button again.',
  },
  previewFailed: {
    id: 'protocolBuilder.preview.launcher.previewFailed',
    defaultMessage: 'Preview Failed',
    description:
      'Title of the error dialog shown when opening the preview window failed unexpectedly.',
  },
  failedToOpenPreview: {
    id: 'protocolBuilder.preview.launcher.failedToOpenPreview',
    defaultMessage: 'Failed to open preview',
    description:
      'Fallback body of the Preview Failed dialog, used when the error gives no more specific reason that could be shown instead.',
  },
});

export type PreviewTarget = Readonly<{
  protocol: CurrentProtocol;
  startStage: number;
}>;

/**
 * Opens the interview preview with the researcher's preview options, and
 * explains a window the browser blocked or that failed to open.
 *
 * `getTarget` decides what is previewed at the moment of the click, and
 * may refuse with `undefined`. Guarded by a latch of its own rather than by the
 * button's `disabled`: two clicks in one tick would open two windows.
 */
export function usePreviewLauncher(
  getTarget: () => Promise<PreviewTarget | undefined>,
) {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { preview, recordEvent, reportError } = useEditorHost();
  const options = useSyncExternalStore(
    preview.options.subscribe,
    preview.options.getSnapshot,
    preview.options.getSnapshot,
  );
  const [isOpening, setIsOpening] = useState(false);

  const run = useCallback(async () => {
    const target = await getTarget();
    if (target === undefined) return;

    setIsOpening(true);
    try {
      const launched = await preview.open({
        protocol: target.protocol,
        startStage: target.startStage,
        ...options,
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
        return;
      }
      recordEvent({
        name: 'protocol_previewed',
        useSyntheticData: options.useSyntheticData,
      });
    } catch (error) {
      reportError(error, 'openPreview');
      // Only an error that was written for the researcher is shown to them.
      const explained =
        error instanceof Error &&
        formatMessageError(error.message, intl) !== undefined
          ? error.message
          : createMessageError(messages.failedToOpenPreview);
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: createElement(AppMessage, { message: messages.previewFailed }),
        description: createElement(AppErrorMessage, { error: explained }),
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
  }, [getTarget, intl, openDialog, options, preview, recordEvent, reportError]);

  return { preview: useSingleFlight(run), isOpening };
}
