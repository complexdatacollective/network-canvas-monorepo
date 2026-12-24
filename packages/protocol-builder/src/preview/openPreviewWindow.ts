import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';

import type { EditorPreview } from '../host/editorHost.ts';
import { isPreviewMessage, type PreviewPayload } from './messages.ts';

const messages = defineMessages({
  timeout: {
    id: 'protocolBuilder.preview.openPreviewWindow.timeout',
    defaultMessage:
      'Preview window did not load in time. Close it and try again.',
    description: 'Actionable preview handoff timeout.',
  },
});

const POPUP_CLOSED_POLL_MS = 1_000;

/**
 * Opens the page at `url` in a popup window, and sends it `payload` each time
 * that it asks, so that a reloaded preview starts again. The page must be of
 * this origin and render `PreviewSession`.
 *
 * The window opens before this returns. Call it from the click itself, or the
 * browser blocks the window.
 */
export function openPreviewWindow({
  url,
  payload,
  timeoutMs,
  onOpened,
}: Readonly<{
  url: string;
  payload: PreviewPayload;
  /** How long the page may take to ask for the payload for the first time. */
  timeoutMs: number;
  /** Called when the browser has not blocked the window. */
  onOpened?: () => void;
}>): ReturnType<EditorPreview['open']> {
  // The features string makes browsers open a separate popup window rather than
  // a tab (and an app window when the app runs as an installed PWA); the
  // handshake below needs window.opener, so 'noopener' must never be added.
  const popup = window.open(url, '_blank', 'popup,width=1280,height=800');
  if (!popup) return Promise.resolve({ kind: 'popup-blocked' });
  onOpened?.();

  const expectedOrigin = window.location.origin;

  return new Promise((resolve, reject) => {
    // The listener stays registered for the popup's lifetime so a reloaded
    // preview window can re-request the payload. Cleanup happens when the popup
    // closes or when the initial handshake times out.
    let initialDelivered = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(initialTimeoutId);
      clearInterval(closedPollId);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== popup) return;
      if (event.origin !== expectedOrigin) return;
      if (!isPreviewMessage(event.data)) return;
      if (event.data.type !== 'preview:ready') return;

      popup.postMessage(payload, expectedOrigin);
      if (!initialDelivered) {
        initialDelivered = true;
        clearTimeout(initialTimeoutId);
        resolve({ kind: 'delivered' });
      }
    };

    const initialTimeoutId = setTimeout(() => {
      if (initialDelivered) return;
      cleanup();
      reject(new Error(createMessageError(messages.timeout)));
    }, timeoutMs);

    const closedPollId = setInterval(() => {
      if (!popup.closed) return;
      cleanup();
      // Closing the window before the handshake would otherwise leave the promise
      // pending forever, stranding the Preview button in its disabled state.
      if (!initialDelivered) {
        resolve({ kind: 'popup-closed' });
      }
    }, POPUP_CLOSED_POLL_MS);

    window.addEventListener('message', onMessage);
  });
}
