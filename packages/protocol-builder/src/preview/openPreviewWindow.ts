import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { ensureError } from '@codaco/shared-consts';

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
 * browser blocks the window. A payload that is not known yet can be a promise:
 * the window is told that the preview is being prepared, and closes again when
 * the promise gives null or fails.
 */
export function openPreviewWindow({
  url,
  payload,
  timeoutMs,
  onOpened,
}: Readonly<{
  url: string;
  payload: PreviewPayload | Promise<PreviewPayload | null>;
  /** How long the page may take to ask for the payload for the first time. */
  timeoutMs: number;
  /** Called when the browser has not blocked the window. */
  onOpened?: () => void;
}>): ReturnType<EditorPreview['open']> {
  // The features string makes browsers open a separate popup window rather than
  // a tab (and an app window when the app runs as an installed PWA); the
  // handshake below needs window.opener, so 'noopener' must never be added.
  const popup = window.open(url, '_blank', 'popup,width=1280,height=800');
  if (!popup) {
    return Promise.resolve(payload).then((found) => ({
      kind: found === null ? 'withdrawn' : 'popup-blocked',
    }));
  }
  onOpened?.();

  const expectedOrigin = window.location.origin;

  return new Promise((resolve, reject) => {
    // The listener stays registered for the popup's lifetime so a reloaded
    // preview window can re-request the payload. Cleanup happens when the popup
    // closes, when the initial handshake times out, or when the payload is
    // withdrawn.
    let known = payload instanceof Promise ? null : payload;
    let isAsked = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(initialTimeoutId);
      clearInterval(closedPollId);
    };

    const answer = () => {
      if (!isAsked) return;
      if (known === null) {
        popup.postMessage({ type: 'preview:preparing' }, expectedOrigin);
        return;
      }
      popup.postMessage(known, expectedOrigin);
      resolve({ kind: 'delivered' });
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== popup) return;
      if (event.origin !== expectedOrigin) return;
      if (!isPreviewMessage(event.data)) return;
      if (event.data.type !== 'preview:ready') return;

      isAsked = true;
      clearTimeout(initialTimeoutId);
      answer();
    };

    const initialTimeoutId = setTimeout(() => {
      cleanup();
      reject(new Error(createMessageError(messages.timeout)));
    }, timeoutMs);

    const closedPollId = setInterval(() => {
      if (!popup.closed) {
        if (known === null) answer();
        return;
      }
      cleanup();
      // Closing the window before the handshake would otherwise leave the promise
      // pending forever, stranding the Preview button in its disabled state.
      resolve({ kind: 'popup-closed' });
    }, POPUP_CLOSED_POLL_MS);

    window.addEventListener('message', onMessage);

    const deliverWhenKnown = async (
      pending: Promise<PreviewPayload | null>,
    ) => {
      try {
        const found = await pending;
        if (found !== null) {
          known = found;
          answer();
          return;
        }
        resolve({ kind: 'withdrawn' });
      } catch (error) {
        reject(ensureError(error));
      }
      cleanup();
      popup.close();
    };
    if (payload instanceof Promise) void deliverWhenKnown(payload);
  });
}
