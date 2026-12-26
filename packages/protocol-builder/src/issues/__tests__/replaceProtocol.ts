import { expect } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { ProtocolEditorHost } from '../../host/editorHost.ts';

/** Replaces the whole protocol, as an import or a collaborator does. */
export const replaceProtocol = async (
  host: ProtocolEditorHost,
  protocol: CurrentProtocol,
) => {
  const outcome = await host.edit({
    type: 'replaceProtocol',
    base: host.protocol.getSnapshot().revision,
    protocol,
  });
  expect(outcome.status).toBe('saved');
};
