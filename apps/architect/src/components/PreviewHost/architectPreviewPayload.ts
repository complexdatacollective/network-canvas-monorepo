import {
  isPreviewMessage,
  type PreviewPayload,
} from '@codaco/protocol-builder/preview/messages';

// An editor in-memory fallback asset carried to the preview's browsing context.
// `data` is always a Blob (string-only rows are filtered out at the launcher).
type PreviewMemoryAsset = {
  assetId: string;
  name: string;
  data: Blob;
};

export type ArchitectPreviewPayload = PreviewPayload & {
  protocolId: string;
  // Safari-private fallback assets the editor holds in memory only (IndexedDB
  // unavailable). The preview window is a separate browsing context with its own
  // empty in-memory map, so the bytes must travel with the payload; assets that
  // are already durable in IndexedDB are shared across tabs and omitted here.
  memoryAssets: PreviewMemoryAsset[];
};

export const isArchitectPreviewPayload = (
  value: unknown,
): value is ArchitectPreviewPayload =>
  isPreviewMessage(value) &&
  value.type === 'preview:payload' &&
  'protocolId' in value &&
  typeof value.protocolId === 'string' &&
  'memoryAssets' in value &&
  Array.isArray(value.memoryAssets);
