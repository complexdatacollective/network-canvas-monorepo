import { createValue } from '@codaco/protocol-builder/host/createValue';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';

import type { connectProtocolClient } from '../connectProtocolClient';

/** What `connectProtocolClient` gives, with a client that needs no server. */
export const fakeConnection = (
  options: Parameters<typeof createFakeClient>[0],
): ReturnType<typeof connectProtocolClient> & {
  client: ReturnType<typeof createFakeClient>;
} => ({
  client: createFakeClient(options),
  loaded: Promise.resolve(),
  signedOut: createValue(false).readable,
  lost: { ...createValue(false).readable, dismiss: () => undefined },
  moved: () => undefined,
  setIntl: () => undefined,
  hasEnded: () => false,
  connect: () => () => undefined,
});
