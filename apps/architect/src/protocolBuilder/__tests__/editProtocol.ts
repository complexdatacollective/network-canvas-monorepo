import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';

import type { ArchitectStore } from '../architectStore.ts';
import { createProtocolEditing } from '../protocolEditing.ts';

/** Changes the open protocol of a test store as the editor's pages do. */
export const editProtocol = (
  store: ArchitectStore,
  operation: ProtocolOperation,
) => createProtocolEditing(store).apply(operation, { inPreviousStep: false });
