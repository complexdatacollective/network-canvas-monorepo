import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
const errors = defineMessages({
  missing: {
    id: 'architect.preview.launch.missing',
    defaultMessage:
      'No active protocol to preview. Open or save a protocol first.',
    description: 'Preview launch refusal before opening a window.',
  },
});
import type { EditorPreview } from '@codaco/protocol-builder/host/editorHost';
import { openPreviewWindow } from '@codaco/protocol-builder/preview/openPreviewWindow';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { posthog } from '~/analytics';
import { getActiveProtocolScope } from '~/utils/activeProtocolScope';
import { getMemoryAssetsForScope } from '~/utils/inMemoryAssetStore';

import type { ArchitectPreviewPayload } from './architectPreviewPayload';

// preview-main can spend up to 3 seconds finding the registration, 3 seconds
// discovering an update, 20 seconds waiting for its installation, and another
// 20 seconds activating it before PreviewHost mounts and announces readiness.
// Keep a buffer above that 46-second pre-render handoff so the opener never
// gives up on a healthy preview waiting for its matching controller.
const HANDSHAKE_TIMEOUT_MS = 55_000;

type LaunchOptions = {
  protocol: CurrentProtocol;
  startStage: number;
  useSyntheticData: boolean;
  earlierStageData: boolean;
  respectSkipLogic: boolean;
};

export function launchPreview({
  protocol,
  startStage,
  useSyntheticData,
  earlierStageData,
  respectSkipLogic,
}: LaunchOptions): ReturnType<EditorPreview['open']> {
  const protocolId = getActiveProtocolScope();
  if (!protocolId) {
    return Promise.reject(new Error(createMessageError(errors.missing)));
  }

  // Ferry any Safari-private in-memory fallback assets to the preview window: the
  // durable IndexedDB store is shared across tabs, but the in-memory map is
  // per-realm, so the preview context would otherwise resolve nothing. Blobs
  // survive structured clone over postMessage.
  const memoryAssets = getMemoryAssetsForScope(protocolId)
    .filter(
      (row): row is typeof row & { data: Blob } => row.data instanceof Blob,
    )
    .map((row) => ({ assetId: row.assetId, name: row.name, data: row.data }));
  const payload: ArchitectPreviewPayload = {
    type: 'preview:payload',
    protocol,
    protocolId,
    startStage,
    useSyntheticData,
    earlierStageData,
    respectSkipLogic,
    memoryAssets,
  };

  return openPreviewWindow({
    // Trailing slash is required: a bare '/preview' hits Vite's SPA html fallback
    // (and equivalent static-host fallbacks) and serves the main app's index.html
    // instead of the preview entry, leaving a blank window.
    url: '/preview/',
    payload,
    timeoutMs: HANDSHAKE_TIMEOUT_MS,
    onOpened: () => {
      posthog.capture('protocol_previewed', {
        stage_count: protocol.stages?.length ?? 0,
        start_stage_index: startStage,
        asset_count: Object.keys(protocol.assetManifest ?? {}).length,
        use_synthetic_data: useSyntheticData,
        earlier_stage_data: earlierStageData,
      });
    },
  });
}
