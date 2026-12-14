import { Redacted } from 'effect';

import { STAGE_ORDER_SECTION } from '@codaco/protocol-builder/host/protocolSections';

import type { RedcapEditor } from '../host/client.ts';

// The stage order is locked only for this write, so adding or deleting a stage is never refused.
export async function writeStageOrder(
  { adapter, protocolId }: RedcapEditor,
  stages: readonly string[],
  requestId: string,
): Promise<boolean> {
  const lock = await adapter.rpcCall('AcquireLock', {
    protocolId,
    sectionId: STAGE_ORDER_SECTION,
  });
  try {
    if (lock.lock !== 'held') return false;
    await adapter.rpcCall('Submit', {
      protocolId,
      sectionId: STAGE_ORDER_SECTION,
      requestId,
      document: Redacted.make({ stages: [...stages] }),
      revision: lock.revision,
    });
    return true;
  } catch {
    return false;
  } finally {
    await adapter
      .rpcCall('ReleaseLock', { protocolId, sectionId: STAGE_ORDER_SECTION })
      .catch(() => undefined);
  }
}
