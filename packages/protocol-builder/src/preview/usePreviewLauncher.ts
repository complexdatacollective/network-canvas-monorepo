import { createElement, useCallback, useState } from 'react';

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

import type { PreviewLaunch } from '../host/editorHost.ts';
import { useEditorHost } from '../host/EditorHostProvider.tsx';
import { useSingleFlight } from '../stagePage/useSingleFlight.ts';

const messages = defineMessages({
  previewRefused: {
    id: 'protocolBuilder.preview.launcher.previewRefused',
    defaultMessage: 'The preview could not be opened',
    description:
      'Title of the dialog shown when a preview of the interview cannot start yet. The body of the dialog says why, for example that the open stage has problems.',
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

export type PreviewTarget =
  | Readonly<{ protocol: CurrentProtocol; startStage: number }>
  /** Why there is nothing to preview, for the researcher. */
  | Readonly<{ blocked: string }>
  | undefined;

/**
 * Opens the interview preview with the researcher's preview options, and
 * explains a window the browser blocked or that failed to open.
 *
 * `getTarget` decides what is previewed at the moment of the click, and
 * may refuse, with a reason or with `undefined`. The host is asked to open the
 * window in the click itself, because a browser allows it only then, and is
 * given a promise when the target is not known yet. Guarded by a latch of its
 * own rather than by the button's `disabled`: two clicks in one tick would open
 * two windows.
 */
export function usePreviewLauncher<TArgs extends unknown[]>(
  getTarget: (...args: TArgs) => PreviewTarget | Promise<PreviewTarget>,
) {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { preview, recordEvent, reportError } = useEditorHost();
  const [isOpening, setIsOpening] = useState(false);

  const run = useCallback(
    async (...args: TArgs) => {
      const options = preview.options.getSnapshot();
      let refusal: string | null = null;
      const launchOf = (target: PreviewTarget): PreviewLaunch | null => {
        if (target === undefined) return null;
        if ('blocked' in target) {
          refusal = target.blocked;
          return null;
        }
        return { ...target, ...options };
      };

      setIsOpening(true);
      try {
        const target = getTarget(...args);
        const launch =
          target instanceof Promise ? target.then(launchOf) : launchOf(target);
        const { kind } =
          launch === null
            ? { kind: 'withdrawn' as const }
            : await preview.open(launch);
        if (refusal !== null) {
          void openDialog({
            type: 'acknowledge',
            intent: 'info',
            title: createElement(AppMessage, {
              message: messages.previewRefused,
            }),
            description: refusal,
          });
          return;
        }
        if (kind === 'withdrawn') return;
        if (kind === 'popup-blocked') {
          void openDialog({
            type: 'acknowledge',
            intent: 'info',
            title: createElement(AppMessage, {
              message: messages.previewPopupBlocked,
            }),
            description: createElement(AppMessage, {
              message: messages.yourBrowserBlockedThePreviewPopup,
            }),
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
        });
      } finally {
        setIsOpening(false);
      }
    },
    [getTarget, intl, openDialog, preview, recordEvent, reportError],
  );

  return { preview: useSingleFlight(run), isOpening };
}
