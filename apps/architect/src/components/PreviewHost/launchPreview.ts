import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
const errors = defineMessages({
  missing: {
    id: 'architect.preview.launch.missing',
    defaultMessage:
      'No active protocol to preview. Open or save a protocol first.',
    description: 'Preview launch refusal before opening a window.',
  },
  timeout: {
    id: 'architect.preview.launch.timeout',
    defaultMessage:
      'Preview window did not load in time. Close it and try again.',
    description: 'Actionable preview handoff timeout.',
  },
});
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { posthog } from '~/analytics';
import { getActiveProtocolScope } from '~/utils/activeProtocolScope';
import { getMemoryAssetsForScope } from '~/utils/inMemoryAssetStore';

import {
  isPreviewMessage,
  type PreviewMemoryAsset,
  type PreviewPayload,
} from './messages';

// preview-main can spend up to 3 seconds finding the registration, 3 seconds
// discovering an update, 20 seconds waiting for its installation, and another
// 20 seconds activating it before PreviewHost mounts and announces readiness.
// Keep a buffer above that 46-second pre-render handoff so the opener never
// gives up on a healthy preview waiting for its matching controller.
const HANDSHAKE_TIMEOUT_MS = 55_000;
const POPUP_CLOSED_POLL_MS = 1_000;

type LaunchOptions = {
  protocol: CurrentProtocol;
  startStage: number;
  useSyntheticData: boolean;
  earlierStageData: boolean;
  respectSkipLogic: boolean;
};

type LaunchPreviewResult =
  | { kind: 'delivered' }
  | { kind: 'popup-blocked' }
  | { kind: 'popup-closed' };

export function launchPreview({
  protocol,
  startStage,
  useSyntheticData,
  earlierStageData,
  respectSkipLogic,
}: LaunchOptions): Promise<LaunchPreviewResult> {
  const protocolId = getActiveProtocolScope();
  if (!protocolId) {
    return Promise.reject(new Error(createMessageError(errors.missing)));
  }

  // Trailing slash is required: a bare '/preview' hits Vite's SPA html fallback
  // (and equivalent static-host fallbacks) and serves the main app's index.html
  // instead of the preview entry, leaving a blank window.
  // The features string makes browsers open a separate popup window rather than
  // a tab (and an app window when Architect runs as an installed PWA); the
  // handshake below needs window.opener, so 'noopener' must never be added.
  const popup = window.open(
    '/preview/',
    '_blank',
    'popup,width=1280,height=800',
  );
  if (!popup) {
    return Promise.resolve({ kind: 'popup-blocked' });
  }

  posthog.capture('protocol_previewed', {
    stage_count: protocol.stages?.length ?? 0,
    start_stage_index: startStage,
    asset_count: Object.keys(protocol.assetManifest ?? {}).length,
    use_synthetic_data: useSyntheticData,
    earlier_stage_data: earlierStageData,
  });

  const expectedOrigin = window.location.origin;
  // Ferry any Safari-private in-memory fallback assets to the preview window: the
  // durable IndexedDB store is shared across tabs, but the in-memory map is
  // per-realm, so the preview context would otherwise resolve nothing. Blobs
  // survive structured clone over postMessage.
  const memoryAssets: PreviewMemoryAsset[] = getMemoryAssetsForScope(protocolId)
    .filter(
      (row): row is typeof row & { data: Blob } => row.data instanceof Blob,
    )
    .map((row) => ({ assetId: row.assetId, name: row.name, data: row.data }));
  const payload: PreviewPayload = {
    type: 'preview:payload',
    protocol,
    protocolId,
    startStage,
    useSyntheticData,
    earlierStageData,
    respectSkipLogic,
    memoryAssets,
  };

  return new Promise<LaunchPreviewResult>((resolve, reject) => {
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
      reject(new Error(createMessageError(errors.timeout)));
    }, HANDSHAKE_TIMEOUT_MS);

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
